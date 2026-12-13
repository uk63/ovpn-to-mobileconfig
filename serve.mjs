#!/usr/bin/env node
// Optional static preview. No conversion endpoint, uploads or directory listing.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import { networkInterfaces } from 'node:os';
import { parseArgs } from 'node:util';

const assets = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/app.mjs', ['app.mjs', 'text/javascript; charset=utf-8']],
  ['/converter.mjs', ['converter.mjs', 'text/javascript; charset=utf-8']],
]);
const csp = "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; img-src 'self' data:; frame-ancestors 'none'";
const help = `Usage: node serve.mjs [--host IP] [--port PORT] [--allowed-host HOST[:PORT]]...

  --host IP           Bind address (default: 127.0.0.1).
                      Use 0.0.0.0 for all IPv4 or :: for all IPv6 interfaces.
  --port PORT         HTTP port (default: 8000; 0 selects a free port).
  --allowed-host HOST Additional HTTP Host value; repeat for more aliases.
                      A bare name allows that name with no port or the listening port.
                      Use brackets for IPv6 literals (e.g. [::1]:8000).
  -h, --help          Show this help.

Only local interface IPs (for wildcard binds), the bound IP, and explicitly
allowed aliases are accepted. No wildcard Host values. HTTP only; use trusted
HTTPS static hosting or a reverse proxy for remote access.`;

function canonicalIP(ip) {
  if (isIP(ip) === 4) return ip;
  if (isIP(ip) === 6 && !ip.includes('%')) return new URL(`http://[${ip}]/`).hostname;
  throw new Error('Expected an IPv4 or IPv6 address (without a zone identifier).');
}

// Strict authority syntax, not a URL. Reject wildcard, userinfo, path, whitespace,
// and ambiguous port syntax. IPv6 in HTTP Host must be bracketed.
function parseAuthority(value) {
  if (typeof value !== 'string' || value.length > 300) throw new Error('Invalid Host value.');
  const match = /^(\[[0-9a-fA-F:.]+\]|[a-zA-Z0-9.-]+)(?::(\d{1,5}))?$/.exec(value);
  if (!match || match[0] !== value) throw new Error('Invalid Host value.');
  let [, host, port] = match;
  if (host.startsWith('[')) {
    if (isIP(host.slice(1, -1)) !== 6) throw new Error('Invalid IPv6 Host value.');
    host = canonicalIP(host.slice(1, -1));
  } else if (isIP(host) !== 4) {
    if (host.length > 253 || !host.split('.').every(label => /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$/.test(label))) {
      throw new Error('Invalid Host name.');
    }
    host = host.toLowerCase();
  }
  if (port !== undefined && (Number(port) < 1 || Number(port) > 65535 || String(Number(port)) !== port)) {
    throw new Error('Invalid Host port.');
  }
  return {host, port};
}

let port, bind, aliases;
try {
  const {values} = parseArgs({options: {
    host: {type: 'string', default: '127.0.0.1'},
    port: {type: 'string', default: '8000'},
    'allowed-host': {type: 'string', multiple: true, default: []},
    help: {type: 'boolean', short: 'h'},
  }});
  if (values.help) { console.log(help); process.exit(0); }
  bind = values.host;
  canonicalIP(bind);
  if (!/^\d+$/.test(values.port) || Number(values.port) > 65535) throw new Error('Invalid listening port.');
  port = Number(values.port);
  aliases = values['allowed-host'].map(parseAuthority);
} catch (error) {
  console.error(`Invalid arguments: ${error.message}. See --help.`);
  process.exit(2);
}

const bindAuthority = canonicalIP(bind);
const wildcard = bindAuthority === '0.0.0.0' || bindAuthority === '[::]';
const allowed = new Set();
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', csp);
  try {
    if (req.headersDistinct.host?.length !== 1) throw new Error();
    const {host, port} = parseAuthority(req.headersDistinct.host[0]);
    if (!allowed.has(port === undefined ? host : `${host}:${port}`)) throw new Error();
  } catch { res.writeHead(403).end(); return; }
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, {Allow: 'GET, HEAD'}).end(); return; }
  const asset = assets.get(req.url);
  if (!asset) { res.writeHead(404).end(); return; }
  try {
    const data = await readFile(new URL(`./docs/${asset[0]}`, import.meta.url));
    res.writeHead(200, {'Content-Type': asset[1], 'Content-Length': data.length});
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch { res.writeHead(500).end(); }
});
server.on('error', error => { console.error(`Unable to start preview (${error.code ?? 'error'}). Check the bind address and port.`); process.exitCode = 1; });
server.listen({port, host: bind, ipv6Only: isIP(bind) === 6}, () => {
  const actualPort = server.address().port;
  const addresses = new Set();
  if (wildcard) {
    // Snapshot the bound address family at startup. Restart after network changes.
    for (const entry of Object.values(networkInterfaces()).flat()) {
      if (isIP(entry.address) === isIP(bind) && !entry.address.includes('%') && !/^fe[89ab][0-9a-f]:/i.test(entry.address)) {
        addresses.add(canonicalIP(entry.address));
      }
    }
    addresses.add(isIP(bind) === 4 ? '127.0.0.1' : '[::1]');
  } else addresses.add(bindAuthority);
  for (const address of addresses) {
    allowed.add(`${address}:${actualPort}`);
    if (actualPort === 80) allowed.add(address);
  }
  for (const {host, port} of aliases) {
    if (port === undefined) { allowed.add(host); allowed.add(`${host}:${actualPort}`); }
    else allowed.add(`${host}:${port}`);
  }
  for (const address of addresses) console.log(`Web UI: http://${address}:${actualPort}/`);
  if (aliases.length) console.log(`Additional allowed Host values: ${aliases.map(({host, port}) => port === undefined ? host : `${host}:${port}`).join(', ')}`);
  if (bindAuthority !== '127.0.0.1' && bindAuthority !== '[::1]') {
    console.warn('Warning: external HTTP access enabled. Use only a trusted network; HTTPS is recommended.');
  }
});
