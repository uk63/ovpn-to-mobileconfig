import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {request} from 'node:http';
const server=fileURLToPath(new URL('../serve.mjs',import.meta.url));
test('local static preview allows only public assets and read-only methods',{timeout:10000},async t=>{
  const child=spawn(process.execPath,[server,'--port','0'],{stdio:['ignore','pipe','pipe']});
  t.after(async()=>{if(child.exitCode===null && child.signalCode===null){const exited=once(child,'exit');child.kill();await exited;}});
  const [chunk]=await once(child.stdout,'data');
  const url=String(chunk).trim().match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  const get=async(path,options)=>{const response=await fetch(new URL(path,url),options);await response.text();return response;};
  for(const path of ['/', 'app.mjs','converter.mjs','style.css']){const r=await get(path);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.match(r.headers.get('content-security-policy'),/connect-src 'none'/);}
  assert.match((await get('converter.mjs')).headers.get('content-type'),/javascript/);
  for(const path of ['cli.mjs','README.md','examples/example.ovpn','%2e%2e%2fcli.mjs'])assert.equal((await get(path)).status,404);
  assert.equal((await get('/',{method:'POST',body:'demo'})).status,405);
  assert.equal((await get('/',{method:'HEAD'})).status,200);
  const status=await new Promise((resolve,reject)=>{const req=request(url,{headers:{Host:'untrusted.example'}},res=>{res.resume();resolve(res.statusCode);});req.on('error',reject);req.end();});
  assert.equal(status,403);
});

import {networkInterfaces} from 'node:os';
import {execFileSync} from 'node:child_process';

async function start(t, args, pattern = /http:\/\/127\.0\.0\.1:\d+\//) {
  const child = spawn(process.execPath, [server, '--port', '0', ...args], {stdio:['ignore','pipe','pipe']});
  t.after(async () => { if (child.exitCode === null && child.signalCode === null) { const exited=once(child,'exit'); child.kill(); await exited; } });
  const url = await new Promise((resolve,reject) => {
    let output='';
    child.stdout.on('data', chunk => { output+=chunk; const match=output.match(pattern); if(match) resolve(match[0]); });
    child.on('error',reject);
    child.on('exit',code=>reject(new Error(`Preview exited: ${code}`)));
  });
  return new URL(url);
}
function status(url, host, path='/') {
  return new Promise((resolve,reject)=>{
    const req=request(url,{path,headers:{Host:host}},res=>{res.resume();resolve(res.statusCode);});
    req.on('error',reject);req.end();
  });
}
test('wildcard IPv4 bind accepts interface addresses, not arbitrary Host values',{timeout:10000},async t=>{
  const url=await start(t,['--host','0.0.0.0']);
  assert.equal(await status(url,url.host),200);
  assert.equal(await status(url,`untrusted.example:${url.port}`),403);
  assert.equal(await status(url,`0.0.0.0:${url.port}`),403);
  assert.equal(await status(url,`127.0.0.1:${Number(url.port)===65535?65534:65535}`),403);
  const lan=Object.values(networkInterfaces()).flat().find(e=>e.family==='IPv4'&&!e.internal);
  if(lan){ const lanURL=new URL(`http://${lan.address}:${url.port}/`); assert.equal(await status(lanURL,lanURL.host),200); }
  else t.diagnostic('No non-loopback IPv4 interface available.');
});
test('explicit bind and repeatable aliases allow only intended authorities',{timeout:10000},async t=>{
  const url=await start(t,['--host','127.0.0.1','--allowed-host','vpn.example.test','--allowed-host','other.example.test:443']);
  for(const host of [url.host,'vpn.example.test',`VPN.EXAMPLE.TEST:${url.port}`,'other.example.test:443']) assert.equal(await status(url,host),200);
  for(const host of ['other.example.test','vpn.example.test:444','vpn.example.test.evil','untrusted.example','vpn.example.test.']) assert.equal(await status(url,host),403);
  assert.equal(await status(url,'vpn.example.test','/cli.mjs'),404);
});
test('explicit non-loopback IPv4 bind',{timeout:10000},async t=>{
  const lan=Object.values(networkInterfaces()).flat().find(e=>e.family==='IPv4'&&!e.internal);
  if(!lan) return t.skip('No non-loopback IPv4 interface available.');
  const url=await start(t,['--host',lan.address],/http:\/\/\d+\.\d+\.\d+\.\d+:\d+\//);
  assert.equal(url.hostname,lan.address);
  assert.equal(await status(url,url.host),200);
  assert.equal(await status(url,`127.0.0.1:${url.port}`),403);
});
test('IPv6 loopback and canonicalized Host',{timeout:10000},async t=>{
  // Some CI/container environments disable IPv6 entirely.
  const {createServer}=await import('node:net');
  const probe=createServer();
  const supported=await new Promise(resolve=>{probe.once('error',()=>resolve(false));probe.listen(0,'::1',()=>probe.close(()=>resolve(true)));});
  if(!supported) return t.skip('IPv6 loopback unavailable.');
  const url=await start(t,['--host','::1'],/http:\/\/\[::1\]:\d+\//);
  assert.equal(await status(url,url.host),200);
  assert.equal(await status(url,`[0:0:0:0:0:0:0:1]:${url.port}`),200);
  assert.equal(await status(url,`[::2]:${url.port}`),403);
});
test('help and invalid options do not start a server',()=>{
  assert.match(execFileSync(process.execPath,[server,'--help'],{encoding:'utf8'}),/--allowed-host/);
  for(const args of [['--host','example.test'],['--port','65536'],['--allowed-host','*'],['--allowed-host','https://example.test'],['--allowed-host','example.test:0'],['--allowed-host','example.test/path'],['--allowed-host','[not-ip]'],['--unknown']]){
    assert.throws(()=>execFileSync(process.execPath,[server,...args],{stdio:'pipe',timeout:3000}),e=>e.status===2);
  }
});
