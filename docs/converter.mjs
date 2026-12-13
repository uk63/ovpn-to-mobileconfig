// Shared conversion engine for browsers and Node.js; no platform-specific I/O.
export const VERSION = '0.5.2';
export const MAX_INPUT_BYTES = 2 * 1024 * 1024;
const set = s => new Set(s.split(' '));
const INLINE = set('ca cert key tls-auth tls-crypt tls-crypt-v2 extra-certs crl-verify');
const FILE_OPTIONS = new Set([...INLINE, ...set('pkcs12 dh secret auth-user-pass http-proxy-user-pass askpass tls-export-cert')]);
const UNSUPPORTED = set('config cd plugin up down route-up route-pre-down ipchange tls-verify auth-user-pass-verify client-connect client-disconnect learn-address script-security management log log-append status writepid chroot daemon');
export class ConversionError extends Error {}
const fail = msg => { throw new ConversionError(msg); };
const tagPattern = /^<(\/?)([A-Za-z][A-Za-z0-9_-]*)>$/;
const escapeVendor = s => s.replaceAll('\\', '\\\\').replaceAll('\n', '\\n');
const xmlValid = s => { for (const c of s) { const n=c.codePointAt(0); if (!(n===9||n===10||n===13||(n>=32&&n<=0xd7ff)||(n>=0xe000&&n<=0xfffd)||(n>=0x10000&&n<=0x10ffff))) fail('unsupported XML character'); } return s; };
function stripComment(s) {
  let quote='', escaped=false;
  for(let i=0;i<s.length;i++) {
    const c=s[i];
    if(escaped) escaped=false;
    else if(c==='\\'&&quote!=="'") escaped=true;
    else if(quote) { if(c===quote) quote=''; }
    else if(c==='"'||c==="'") quote=c;
    else if((c==='#'||c===';')&&(i===0||/\s/u.test(s[i-1]))) return s.slice(0,i).trim();
  }
  return s.trim();
}
// Tokenize quoted arguments for validation; preserve original argument text.
function splitArgs(s) {
  const out=[]; let word='', quote='', active=false;
  for(let i=0;i<s.length;i++) {
    const c=s[i];
    if(c===quote) { quote=''; active=true; }
    else if(c==='\\'&&quote!=="'") {
      if(++i===s.length) throw Error('escape');
      const next=s[i]; word+=(quote&&next!==quote&&next!=='\\'?'\\':'')+next; active=true;
    } else if(quote) word+=c;
    else if(c==='"'||c==="'") { quote=c; active=true; }
    else if(' \t\r\n'.includes(c)) { if(active) out.push(word); word=''; active=false; }
    else { word+=c; active=true; }
  }
  if(quote) throw Error('quote'); if(active) out.push(word); return out;
}
export function parseOvpn(text) {
  if (typeof text !== 'string') fail('configuration must be text');
  if (new TextEncoder().encode(text).length > MAX_INPUT_BYTES) fail('configuration exceeds 2 MiB');
  text=xmlValid(text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n'));
  const pairs=[]; let section=null, body=[];
  for(const [idx,raw] of text.split('\n').entries()) {
    const error=msg=>fail(`line ${idx+1}: ${msg}`);
    let line=raw.trim(), tag=line.match(tagPattern);
    if(section!==null) {
      if(tag&&tag[1]) {
        if(tag[2]!==section) error('mismatched closing tag');
        if(!body.some(p=>p.trim())) error('empty inline section');
        pairs.push([section,escapeVendor(body.join('\n')+'\n')]); section=null; body=[];
      } else { if(tag) error('nested inline section'); body.push(raw); }
      continue;
    }
    const meta=raw.match(/^\s*#\s*OVPN_ACCESS_SERVER_([A-Z][A-Z0-9_]*)\s*=(.*)$/);
    if(meta) { pairs.push([meta[1],escapeVendor(meta[2].trim())]); continue; }
    line=stripComment(raw); if(!line) continue;
    tag=line.match(tagPattern);
    if(tag) { if(tag[1]||!INLINE.has(tag[2])) error('unsupported or unexpected inline tag'); section=tag[2]; continue; }
    const [,key,value='']=line.match(/^(\S+)(?:\s+([\s\S]*))?$/u);
    if(!/^[a-z][a-z0-9_-]*$/.test(key)) error('invalid or unsupported directive name');
    if(key==='vpn-on-demand'||UNSUPPORTED.has(key)) error(`unsupported directive: ${key}`);
    let args; try { args=splitArgs(value); } catch { error('malformed quoting or escape'); }
    if(FILE_OPTIONS.has(key)&&(args.length||!['auth-user-pass','askpass'].includes(key))) error(`${key} requires an inline/self-contained profile; external files are unsupported`);
    if(key==='askpass') error('askpass is unsupported');
    if(key==='dev'&&(!args.length||!args[0].startsWith('tun'))) error('only TUN devices are supported');
    if(key==='dev-type'&&(args.length!==1||args[0]!=='tun')) error('only TUN devices are supported');
    if(key==='remote'&&!args.length) error('remote needs a hostname');
    if(key==='setenv'&&args[0]?.toLowerCase()==='opt'&&(args.length!==2||args[1]!=='block-outside-dns')) error('unsupported setenv opt directive; review manually');
    pairs.push([key,value?escapeVendor(value):'NOARGS']);
  }
  if(section!==null) fail('unclosed inline section');
  if(!pairs.some(([k])=>k==='remote')) fail('at least one remote directive is required');
  return pairs;
}
function vendorConfig(pairs,mode,legacy) {
  const counts=new Map(), seen=new Map(), vendor=Object.create(null);
  for(const [k] of pairs) counts.set(k,(counts.get(k)||0)+1);
  for(const [k,v] of pairs) { const n=(seen.get(k)||0)+1; seen.set(k,n); const name=counts.get(k)>1?`${k}.${n}`:k; if(Object.prototype.hasOwnProperty.call(vendor,name)) fail('conflicting vendor configuration keys'); vendor[name]=v; }
  if(mode==='off'||legacy) vendor['vpn-on-demand']='0'; return vendor;
}
function uuid() {
  const bytes=globalThis.crypto.getRandomValues(new Uint8Array(16)); bytes[6]=(bytes[6]&15)|64; bytes[8]=(bytes[8]&63)|128;
  const h=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
  return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`.toUpperCase();
}
export function buildProfile(pairs,{name,identifier=null,organization=null,mode='wifi',excluded=[],legacy=false}={}) {
  if(!['off','wifi','all'].includes(mode)) fail('invalid on-demand mode');
  if(mode==='off'&&excluded.length) fail('SSID exclusions require on-demand mode');
  if(mode==='off'&&legacy) fail('legacy vendor marker is only needed in on-demand mode');
  if(!name?.trim()||excluded.some(s=>!s.trim())) fail('name and SSIDs must not be empty');
  if(identifier!==null&&!/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(identifier)) fail('identifier must be a reverse-DNS-style string');
  [name,...excluded,...(organization?[organization]:[])].forEach(xmlValid);
  const root=uuid(), vpnId=uuid(); identifier=identifier??`org.example.ovpn-to-mobileconfig.${root.toLowerCase()}`;
  const vpn={AuthenticationMethod:'Password',AuthName:'DEFAULT',RemoteAddress:'DEFAULT',IncludeAllNetworks:0,OnDemandEnabled:Number(mode!=='off')};
  if(mode!=='off') {
    const rules=[];
    if(excluded.length) rules.push({Action:'Disconnect',InterfaceTypeMatch:'WiFi',SSIDMatch:[...new Set(excluded)]});
    if(mode==='wifi') rules.push({Action:'Connect',InterfaceTypeMatch:'WiFi'},{Action:'Disconnect'}); else rules.push({Action:'Connect'});
    vpn.OnDemandRules=rules;
  }
  const payload={PayloadDisplayName:name,PayloadIdentifier:identifier+'.vpn',PayloadUUID:vpnId,PayloadType:'com.apple.vpn.managed',PayloadVersion:1,UserDefinedName:name,VPNType:'VPN',VPNSubType:'net.openvpn.connect.app',VPN:vpn,VendorConfig:vendorConfig(pairs,mode,legacy)};
  const profile={PayloadDisplayName:name,PayloadIdentifier:identifier,PayloadUUID:root,PayloadType:'Configuration',PayloadVersion:1,PayloadRemovalDisallowed:false,PayloadContent:[payload]};
  if(organization) profile.PayloadOrganization=payload.PayloadOrganization=organization;
  return profile;
}
const xmlEscape=s=>xmlValid(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('\r','&#13;');
export function toPlist(profile) {
  function serialize(v,depth) {
    const p='  '.repeat(depth);
    if(typeof v==='string') return `${p}<string>${xmlEscape(v)}</string>`;
    if(typeof v==='boolean') return `${p}<${v}/>`;
    if(Number.isSafeInteger(v)) return `${p}<integer>${v}</integer>`;
    if(Array.isArray(v)) return `${p}<array>\n${v.map(x=>serialize(x,depth+1)).join('\n')}\n${p}</array>`;
    if(v&&typeof v==='object') return `${p}<dict>\n${Object.entries(v).map(([k,x])=>`${p}  <key>${xmlEscape(k)}</key>\n${serialize(x,depth+1)}`).join('\n')}\n${p}</dict>`;
    fail('unsupported plist value');
  }
  return '<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n<plist version="1.0">\n'+serialize(profile,0)+'\n</plist>\n';
}
export function convert(text,options={}) {
  const pairs=parseOvpn(text), profile=buildProfile(pairs,options), warnings=[];
  if((options.mode??'wifi')!=='off'&&(pairs.some(([k,v])=>k==='auth-user-pass'||(k==='key'&&v.includes('ENCRYPTED')))||!['cert','key'].every(k=>pairs.some(([key])=>key===k)))) warnings.push('Unattended connection requires suitable autologin credentials; verify on device.');
  if(options.legacy) warnings.push('Legacy vendor marker with On Demand is not verified on current iOS.');
  const vpn = profile.PayloadContent[0];
  // Safe UI summary: no raw vendor values, credentials or endpoint addresses.
  const summary = {
    name: profile.PayloadDisplayName,
    mode: options.mode ?? 'wifi',
    excluded: vpn.VPN.OnDemandRules?.find(rule => rule.SSIDMatch)?.SSIDMatch ?? [],
    remoteCount: pairs.filter(([key]) => key === 'remote').length,
    embeddedKey: pairs.some(([key]) => key === 'key'),
  };
  return {xml:toPlist(profile),warnings,summary};
}
