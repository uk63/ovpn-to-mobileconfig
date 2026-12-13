#!/usr/bin/env node
import { open, unlink, stat } from 'node:fs/promises';
import { dirname, basename, extname, join } from 'node:path';
import { parseArgs } from 'node:util';
import { convert, ConversionError, VERSION, MAX_INPUT_BYTES } from './docs/converter.mjs';

const HELP = `Usage: ovpn-to-mobileconfig [options] INPUT
Convert a self-contained OpenVPN configuration to an Apple VPN profile.

  -o, --output PATH       Output path (default: INPUT stem + -ovpn.mobileconfig)
  --name NAME             Profile/VPN display name (default: input stem)
  --organization NAME     Optional organization name
  --identifier ID         Stable reverse-DNS-style profile identifier
  --on-demand MODE        wifi (default), all, or off
  --exclude-ssid SSID     Exclude a Wi-Fi network; repeatable
  --legacy-vendor-marker Experimental compatibility marker
  -h, --help             Show help
  -v, --version          Show version

Input must be a regular UTF-8 file, maximum 2 MiB.
Existing output files are never overwritten. Use -- before a filename
starting with a hyphen. Output may contain private keys.`;

async function writeProfile(path, xml) {
  const handle = await open(path, 'wx', 0o600);
  try {
    await handle.writeFile(xml, 'utf8');
    await handle.close();
  } catch (error) {
    await handle.close().catch(() => {});
    await unlink(path).catch(() => {});
    throw error;
  }
}

async function main() {
  let parsed;
  try {
    parsed = parseArgs({allowPositionals:true, strict:true, options:{
      output:{type:'string',short:'o'}, name:{type:'string'}, organization:{type:'string'},
      identifier:{type:'string'}, 'on-demand':{type:'string',default:'wifi'},
      'exclude-ssid':{type:'string',multiple:true,default:[]}, 'legacy-vendor-marker':{type:'boolean',default:false},
      help:{type:'boolean',short:'h'}, version:{type:'boolean',short:'v'},
    }});
  } catch {
    console.error('Error: invalid command arguments. See --help.'); return 2;
  }
  const {values:v,positionals}=parsed;
  if(v.help){console.log(HELP);return 0;}
  if(v.version){console.log(VERSION);return 0;}
  if(positionals.length!==1){console.error('Error: exactly one input file is required. See --help.');return 2;}
  const input=positionals[0], stem=basename(input,extname(input));
  const output=v.output??join(dirname(input),`${stem}-ovpn.mobileconfig`);
  try {
    const info = await stat(input);
    if (!info.isFile()) throw new ConversionError('input must be a regular file');
    if (info.size > MAX_INPUT_BYTES) throw new ConversionError('configuration exceeds 2 MiB');
    const handle = await open(input, 'r');
    let bytes;
    try {
      const current = await handle.stat();
      if (!current.isFile()) throw new ConversionError('input must be a regular file');
      // Read at most the limit plus one byte, even if the file grows.
      const buffer = Buffer.alloc(MAX_INPUT_BYTES + 1);
      let offset = 0;
      while (offset < buffer.length) {
        const {bytesRead} = await handle.read(buffer, offset, buffer.length - offset, null);
        if (!bytesRead) break;
        offset += bytesRead;
      }
      if (offset > MAX_INPUT_BYTES) throw new ConversionError('configuration exceeds 2 MiB');
      bytes = buffer.subarray(0, offset);
    } finally { await handle.close(); }
    let text;
    try {text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
    catch {throw new ConversionError('input must be valid UTF-8');}
    const {xml,warnings}=convert(text,{name:v.name??stem,organization:v.organization??null,
      identifier:v.identifier??null,mode:v['on-demand'],excluded:v['exclude-ssid'],legacy:v['legacy-vendor-marker']});
    for(const warning of warnings) console.error(`Warning: ${warning}`);
    await writeProfile(output,xml);
    console.log(`Created ${output}`);return 0;
  } catch(error) {
    const message=error instanceof ConversionError?error.message:error.code==='EEXIST'?'output already exists; choose a new output path.':error.code==='ENOENT'?'input file or output directory not found.':error.code==='EACCES'||error.code==='EPERM'?'permission denied.':'could not read, convert or write profile.';
    console.error(`Error: ${message}`);return 1;
  }
}
process.exitCode=await main();
