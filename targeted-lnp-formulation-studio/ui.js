(function(){'use strict';let last=null;const $=s=>document.querySelector(s),f=id=>$('#'+id).value,fmt=(n,k=3)=>Number(n).toLocaleString(undefined,{maximumFractionDigits:k});const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function run(){try{const x={};for(const k of ['ionizable','phospholipid','cholesterol','peg','sort','mw_ionizable','mw_phospholipid','mw_cholesterol','mw_peg','mw_sort','ionizableHeadgroup','ionizableDegradability','pegAnchor','sterolClass','sortClass','totalLipidNmol','groupsPerLipid','rnaUg','ntMW','frr','tfr','ligandPercent','target','receptor','ligandClass','payloadClass','offTarget','internalization','pdi','encapsulation','diameter'])x[k]=f(k);last=NexusLNP.calculate(x);
const reverseReceipt=window.LNPReverseLastApplied;
if(reverseReceipt&&reverseReceipt.matchedInputs&&Object.entries(reverseReceipt.matchedInputs).every(([key,value])=>String(x[key])===String(value))){
 const {matchedInputs,...metadata}=reverseReceipt;
 last.reverseNP=metadata;
}else if(reverseReceipt){window.LNPReverseLastApplied=null;}last.componentLabels=Object.fromEntries(['ionizable','phospholipid','cholesterol','peg','sort'].map(k=>[k,document.getElementById('label_'+k)?.value.trim()||k]));last.fieldLabels=Object.fromEntries(['ionizable','mw_ionizable','phospholipid','mw_phospholipid','cholesterol','mw_cholesterol','peg','mw_peg'].map(k=>[k,document.getElementById('label_'+k)?.value.trim()||k]));$('#problem').classList.remove('visible');$('#result').hidden=false;$('#nominal-np').textContent=fmt(last.nominalNP,4);$('#totalmg').textContent=fmt(last.massTotalMg,5)+' mg';$('#aqueous').textContent=fmt(last.aqueousFlow)+' µL/min';$('#organic').textContent=fmt(last.organicFlow)+' µL/min';$('#organicfraction').textContent=fmt(last.initialOrganicVolumePercent)+'%';$('#ligand').textContent=fmt(last.ligandLipidNmol,4)+' nmol';$('#mass-body').innerHTML=Object.entries(last.mass).map(([k,v])=>'<tr><td>'+esc(last.componentLabels[k]||k)+'</td><td>'+fmt(last.ratios[k])+'%</td><td>'+fmt(v.nmol,4)+'</td><td>'+fmt(v.mg,5)+'</td></tr>').join('');$('#flags').innerHTML=last.flags.map(s=>'<li>'+esc(s)+'</li>').join('');}catch(e){last=null;$('#problem').textContent=e.message;$('#problem').classList.add('visible');$('#result').hidden=true;}}
$('#calculate').addEventListener('click',run);$('#download').addEventListener('click',()=>{if(!last)return;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(last,null,2)],{type:'application/json'}));a.download='targeted-lnp-formulation-calculation.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);});
const fields=['reverse-target-np','reverse-mode','label_ionizable','label_mw_ionizable','label_phospholipid','label_mw_phospholipid','label_cholesterol','label_mw_cholesterol','label_peg','label_mw_peg','ionizable','phospholipid','cholesterol','peg','sort','mw_ionizable','mw_phospholipid','mw_cholesterol','mw_peg','mw_sort','ionizableHeadgroup','ionizableDegradability','pegAnchor','sterolClass','sortClass','totalLipidNmol','groupsPerLipid','rnaUg','ntMW','frr','tfr','ligandPercent','target','receptor','ligandClass','payloadClass','offTarget','internalization','pdi','encapsulation','diameter'];
function status(message){$('#storage-status').textContent=message;}
$('#save').addEventListener('click',()=>{try{
  if(!last)throw Error('Calculate a valid formulation before saving.');
  const inputs={};fields.forEach(id=>inputs[id]=f(id));
  localStorage.setItem('targeted-lnp-studio:formulation:v1',JSON.stringify({schema:'targeted-lnp-formulation-v1',inputs,savedAt:new Date().toISOString()}));
  status('Formulation saved in this browser. Export a JSON copy for backup.');
 }catch(error){status('Could not save locally: '+error.message)}});
$('#load').addEventListener('click',()=>{try{
 const raw=localStorage.getItem('targeted-lnp-studio:formulation:v1');if(!raw)throw Error('No saved formulation found on this device.');
 const data=JSON.parse(raw);if(data.schema!=='targeted-lnp-formulation-v1'||!data.inputs||typeof data.inputs!=='object')throw Error('Stored formulation has an unsupported format.');
 fields.forEach(id=>{if(Object.prototype.hasOwnProperty.call(data.inputs,id))$('#'+id).value=String(data.inputs[id]);});
 run();status(last?'Saved formulation restored and recalculated.':'Saved inputs restored, but calculation needs correction.');
 }catch(error){status('Unable to restore: '+error.message)}});
$('#print').addEventListener('click',()=>{if(!last){status('Calculate a valid formulation first.');return;}window.print();});
run();
})();
