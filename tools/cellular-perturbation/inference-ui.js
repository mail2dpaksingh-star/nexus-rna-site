/* Authenticated optional CellGemma inference; no predictions or secrets are fabricated. */
(function(){
 'use strict';
 const el=id=>document.getElementById(id);
 const run=el('infer-run'), download=el('infer-export'), status=el('infer-status');
 let verifiedPrediction=null,available=false;
 function message(s){status.textContent=s;}
 function mode(){
   const drug=el('infer-task').value==='drug';
   el('infer-drug-fields').hidden=!drug;
   el('infer-knockdown-fields').hidden=drug;
   verifiedPrediction=null;download.disabled=true;el('infer-output').hidden=true;
 }
 el('infer-task').addEventListener('change',mode);mode();
 async function check(){
  try{
   const response=await fetch('/api/cellgemma-infer',{headers:{Accept:'application/json'},cache:'no-store'});
   const result=await response.json();
   available=!!(response.ok&&result.available);
   run.disabled=!available;
   message(available?'GPU gateway configured. Sign in to run a prediction.':'GPU model inference is not yet deployed. Research evidence import below remains available.');
  }catch{message('Unable to check GPU availability. You may still import evidence below.');}
 }
 check();
 run.addEventListener('click',async()=>{
  if(!available)return;
  const task=el('infer-task').value,cell_index=Number(el('infer-cell').value);
  if(!Number.isInteger(cell_index)||cell_index<0||cell_index>100){message('Choose a valid sample index.');return;}
  const body={task,dataset:task==='drug'?'tahoe':'k562',cell_index};
  if(task==='drug'){
   body.drug_name=el('infer-drug').value.trim();
   body.smiles=el('infer-smiles').value.trim();
   body.concentration_um=Number(el('infer-concentration').value);
   if(!body.drug_name||!body.smiles||!Number.isFinite(body.concentration_um)||body.concentration_um<=0){message('Enter a drug name, SMILES, and positive concentration in µM.');return;}
  }else{
   body.target_gene=el('infer-gene').value.trim().toUpperCase();
   if(!/^[A-Z0-9-]{1,30}$/.test(body.target_gene)){message('Enter a valid gene target symbol.');return;}
  }
  if(!window.NexusAccounts?.configured()){message('Account access is not configured.');return;}
  run.disabled=true;verifiedPrediction=null;download.disabled=true;el('infer-output').hidden=true;
  message('Submitting to the GPU model; prediction is not yet confirmed…');
  try{
   const client=NexusAccounts.getClient();
   const {data:{session},error}=await client.auth.getSession();
   if(error||!session?.access_token)throw Error('Please sign in to your research account first.');
   const response=await fetch('/api/cellgemma-infer',{
    method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+session.access_token},
    credentials:'same-origin',body:JSON.stringify(body),signal:AbortSignal.timeout(120000)
   });
   let data;try{data=await response.json()}catch{throw Error('Model service returned an invalid response.');}
   if(!response.ok||!data.ok||data.prediction?.status!=='model_generated')
    throw Error(data.message||'Model inference did not complete.');
   verifiedPrediction=data.prediction;
   download.disabled=false;
   const genes=verifiedPrediction.ranked_residual_genes||[];
   el('infer-output').textContent=[
    'CellGemma model-generated result (not experimental data)',
    'Model: '+verifiedPrediction.model,
    'Dataset decoder: '+verifiedPrediction.decoder,
    'Generated residual gene tokens: '+genes.length,
    'Top residual ranking: '+genes.slice(0,25).join(' '),
    'Numeric output: '+verifiedPrediction.numeric_value_type,
    'Full records available in JSON export. Experimental verification required.'
   ].join('\n');
   el('infer-output').hidden=false;
   message('Model prediction completed. Review output and export provenance before interpreting any gene changes.');
  }catch(e){
   message(e?.name==='TimeoutError'?'Inference timed out; no result is confirmed.':e.message||'Inference was not completed.');
  }finally{run.disabled=!available;}
 });
 download.addEventListener('click',()=>{
  if(!verifiedPrediction)return;
  const blob=new Blob([JSON.stringify(verifiedPrediction,null,2)],{type:'application/json'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='CellGemma-model-prediction.json';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
 });
})();
