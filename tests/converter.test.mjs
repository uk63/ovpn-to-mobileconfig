import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseOvpn,buildProfile,convert,ConversionError,VERSION} from '../docs/converter.mjs';
const cases=JSON.parse(readFileSync(new URL('golden.json',import.meta.url),'utf8'));
const uuid4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
for(const [i,c] of cases.entries()) test(`v0.3.0 regression ${i+1}`,()=>{
  if(c.expected===null){assert.throws(()=>convert(c.text,c.options),ConversionError);return;}
  const p=buildProfile(parseOvpn(c.text),c.options),vpn=p.PayloadContent[0];
  assert.match(p.PayloadUUID,uuid4);assert.match(vpn.PayloadUUID,uuid4);assert.notEqual(p.PayloadUUID,vpn.PayloadUUID);
  if(!c.options.identifier){assert.ok(p.PayloadIdentifier.endsWith(p.PayloadUUID.toLowerCase()));p.PayloadIdentifier='normalized';vpn.PayloadIdentifier='normalized.vpn';}
  p.PayloadUUID='root';vpn.PayloadUUID='vpn';
  assert.deepEqual(JSON.parse(JSON.stringify(p)),c.expected);
  const result=convert(c.text,c.options);assert.equal(Boolean(result.warnings.length),c.warning);
  assert.match(result.xml,/^<\?xml/);
});
test('package version matches engine',()=>assert.equal(JSON.parse(readFileSync(new URL('../package.json',import.meta.url))).version,VERSION));

test('safe preview is derived from generated policy without vendor data',()=>{
  const result=convert('remote first.invalid\nremote second.invalid\n<key>\nDEMO-PRIVATE\n</key>',{name:'Preview',mode:'wifi',excluded:['Home','Home']});
  assert.deepEqual(result.summary,{name:'Preview',mode:'wifi',excluded:['Home'],remoteCount:2,embeddedKey:true});
  assert.ok(!JSON.stringify(result.summary).includes('DEMO-PRIVATE'));
  assert.ok(!JSON.stringify(result.summary).includes('first.invalid'));
});
test('shared input size limit counts UTF-8 bytes',()=>{
  assert.throws(()=>parseOvpn('remote example.invalid\n#'+'あ'.repeat(700000)),/2 MiB/);
  assert.throws(()=>parseOvpn(null),/text/);
});
