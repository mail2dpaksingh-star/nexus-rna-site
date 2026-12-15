/* User-driven Bayesian experiment selection: no data leaves the browser. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const ids=['ionizable','phospholipid','cholesterol','peg','sort','mw_ionizable','mw_phospholipid','mw_cholesterol','mw_peg','mw_sort','ionizableHeadgroup','ionizableDegradability','pegAnchor','sterolClass','sortClass','totalLipidNmol','groupsPerLipid','rnaUg','ntMW','frr','tfr','ligandPercent','target','receptor','ligandClass','payloadClass','offTarget','internalization','pdi','encapsulation','diameter'];
const state={latest:null,fingerprint:null};
const form=()=>Object.fromEntries(ids.map(k=>[k,$(k).value]));
const fmt=n=>Number(n).toLocaleString(undefined,{maximumFractionDigits:4});
const text=(el,str)=>{el.textContent=str};
const results=$('bo-results'),status=$('bo-status'),exportButton=$('bo-download');
function clear(){state.latest=null;state.fingerprint=null;results.replaceChildren();results.hidden=true;exportButton.disabled=true;}
function printSuggestions(out){
 const title=document.createElement('p');
 title.textContent='Reviewed '+out.observations+' measured formulations. Best observed encapsulation: '+fmt(out.bestObserved)+'%. The model suggests experiments, not demonstrated improvements.';
 results.append(title);
 for(let i=0;i<out.selected.length;i++){
  const c=out.selected[i],panel=document.createElement('div');panel.className='bo-candidate';
  const h=document.createElement('h3');h.textContent='Suggested experiment '+(i+1);panel.append(h);
  const values=[
   ['Ionizable lipid',fmt(c.ionizable)+' mol%'],
   ['PEG-lipid',fmt(c.peg)+' mol%'],
   ['Phospholipid',fmt(c.inputs.phospholipid)+' mol%'],
   ['Sterol',fmt(c.inputs.cholesterol)+' mol%'],
   ['SORT',fmt(c.inputs.sort)+' mol%'],
   ['Nominal N:P',fmt(c.np)],
   ['Total lipid amount',fmt(c.inputs.totalLipidNmol)+' nmol'],
   ['Exploratory GP predicted encapsulation',fmt(c.predictedMean)+'%'],
   ['GP uncertainty (1 SD, model-based)',fmt(c.uncertainty)+' percentage points'],
   ['Expected improvement acquisition',fmt(c.acquisitionEI)+' percentage points']
  ];
  const table=document.createElement('table');table.className='tbl';const tb=document.createElement('tbody');
  for(const [k,v] of values){const tr=document.createElement('tr');for(const value of [k,v]){const td=document.createElement('td');td.textContent=value;tr.append(td)}tb.append(tr)}table.append(tb);panel.append(table);
  const b=document.createElement('button');b.className='button secondary';b.type='button';b.textContent='Apply candidate '+(i+1)+' to formulation';
  b.addEventListener('click',()=>{
   const now=JSON.stringify(form())+'\n'+$('bo-observations').value;
   if(now!==state.fingerprint){clear();text(status,'Experimental data or formulation settings changed. Recalculate proposals before applying.');return;}
   for(const k of ['ionizable','peg','phospholipid','cholesterol','totalLipidNmol'])$(k).value=String(c.inputs[k]);
   // The existing calculator owns all mass, flow, and N:P checks.
   $('calculate').click();
   const actual=Number($('nominal-np').textContent.replaceAll(',',''));
   if(!Number.isFinite(actual)||Math.abs(actual-c.np)>0.01){
    text(status,'Candidate inputs were loaded, but recalculation was not confirmed. Check the formulation warnings.');
   }else{
    text(status,'Candidate loaded and recalculated. Record the experiment identifier and measure the response before further optimization.');
   }
   clear();$('formulation').scrollIntoView({behavior:'smooth',block:'start'});
  });
  panel.append(b);results.append(panel);
 }
}
$('bo-run').addEventListener('click',()=>{
 clear();
 try{
  const inputs=form();
  const data=LNPBayes.parseCSV($('bo-observations').value);
  const proposal=LNPBayes.propose(data,inputs,NexusLNP,{maxSuggestions:3});
  state.latest=proposal;
  state.fingerprint=JSON.stringify(inputs)+'\n'+$('bo-observations').value;
  printSuggestions(proposal);results.hidden=false;exportButton.disabled=false;
  text(status,'Three or fewer candidates are ready for experimental review. Predicted results are model estimates, not measurements.');
 }catch(e){text(status,'No proposal generated: '+(e?.message||String(e)));}
});
exportButton.addEventListener('click',()=>{
 if(!state.latest)return;
 const payload={...state.latest,schema:'lnp-bayesian-proposal-v1',generatedAt:new Date().toISOString(),source:'User-supplied experimental measurements'};
 // Exclude confidential input sequences; raw observations are not exported without explicit request.
 const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='lnp-bayesian-next-experiments.json';document.body.append(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),1500);
});
$('bo-file').addEventListener('change',async()=>{
 const selected=$('bo-file').files?.[0];if(!selected)return;
 const notice=$('bo-file-status');
 notice.textContent='Reading '+selected.name+' locally…';
 try{
  const csv=await LNPCSVImport.readFile(selected,'single');
  const parsed=LNPBayes.parseCSV(csv);
  $('bo-observations').value=csv;
  clear();
  notice.textContent='Loaded '+parsed.length+' experimental formulations from '+selected.name+'. Nothing was uploaded. Select “Suggest next experiments” to analyze.';
 }catch(e){
  notice.textContent='Import rejected: '+(e?.message||String(e))+'. Existing data were preserved.';
 }finally{$('bo-file').value='';}
});
})();
