import {convert, ConversionError, VERSION, MAX_INPUT_BYTES} from './converter.mjs';
const $=id=>document.getElementById(id);
const form=$('converter'), source=$('source'), text=$('text'), name=$('name'), status=$('status'), share=$('share');
const MAX=MAX_INPUT_BYTES, MIME='application/x-apple-aspen-config';
let output=null, stem='client', revision=0;
$('version').textContent=`v${VERSION}`;
function show(message,error=false){status.textContent=message;status.classList.toggle('error',error);}
function forgetOutput(){output=null;share.hidden=true;$('download').hidden=true;$('preview').hidden=true;$('summary').replaceChildren();$('warnings').textContent='';show('');}
function syncMode(){const off=form.elements.mode.value==='off';$('ssid').disabled=off;$('legacy').disabled=off;}
form.addEventListener('input',()=>{forgetOutput();syncMode();});
source.addEventListener('change',async()=>{
  const token=++revision;forgetOutput();text.value='';name.value='';stem='client';
  $('generate').disabled=false;
  const file=source.files[0];if(!file)return;
  if(file.size>MAX){show('File exceeds 2 MiB.',true);source.value='';return;}
  $('generate').disabled=true;
  try{const decoded=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());if(token!==revision)return;text.value=decoded;stem=file.name.replace(/\.[^.]+$/,'')||'client';name.value=stem;show('File loaded locally.');}
  catch{if(token===revision){source.value='';show('Could not read a UTF-8 configuration.',true);}}
  finally{if(token===revision)$('generate').disabled=false;}
});
text.addEventListener('input',()=>{++revision;source.value='';$('generate').disabled=false;});
function renderSummary(summary){
  const entries=[['Profile',summary.name],['Policy',({wifi:'Wi-Fi only',all:'All networks',off:'Manual'})[summary.mode]],['Excluded SSIDs',summary.excluded.length?summary.excluded.join(' · '):'None'],['Remote entries',String(summary.remoteCount)],['Embedded private key',summary.embeddedKey?'Present — handle with care':'Not detected']];
  for(const [label,value] of entries){const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;$('summary').append(dt,dd);}
  $('preview').hidden=false;
}
function download(file){const url=URL.createObjectURL(file),a=document.createElement('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
form.addEventListener('submit',event=>{
  event.preventDefault();forgetOutput();
  try{
    const mode=form.elements.mode.value;
    const excluded=mode==='off'?[]:$('ssid').value.split(/\r?\n/).filter(s=>s.trim());
    const result=convert(text.value,{name:name.value||stem,organization:$('org').value||null,identifier:$('identifier').value||null,mode,excluded,legacy:mode!=='off'&&$('legacy').checked});
    const filename=(stem.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').slice(0,120)||'client')+'-ovpn.mobileconfig';
    output=new File([result.xml],filename,{type:MIME});
    if(navigator.canShare){try{share.hidden=!navigator.canShare({files:[output]});}catch{share.hidden=true;}}
    $('warnings').textContent=result.warnings.join(' ');
    renderSummary(result.summary);$('download').hidden=false;show('Profile ready. Review the settings, then download or share.');
  }catch(error){forgetOutput();show(error instanceof ConversionError?error.message:'Conversion failed. Check the configuration and browser support.',true);}
});
$('download').addEventListener('click',()=>{if(output){download(output);show('Download requested. Check Downloads or Files.');}});
share.addEventListener('click',async()=>{if(!output)return;try{await navigator.share({files:[output]});}catch(error){if(error.name!=='AbortError')show('Sharing is unavailable. Use the downloaded file.',true);}});
$('clear').addEventListener('click',()=>{++revision;form.reset();stem='client';$('generate').disabled=false;forgetOutput();syncMode();});
// Clear sensitive state when leaving, including pages restored from back/forward cache.
window.addEventListener('pagehide',()=>{++revision;form.reset();stem='client';forgetOutput();$('generate').disabled=false;syncMode();});
syncMode();
