/* ESM-1v live-model bridge: never invents scores and never exposes a worker secret. */
(function(){
 "use strict";
 const $=id=>document.getElementById(id);
 const run=$("esm-run"),status=$("esm-status"), provenance=$("esm-provenance");
 let available=false;
 const message=text=>{status.textContent=text;};
 const sequence=()=>{
  const raw=$("sequence").value;
  return raw.split(/\r?\n/).filter(line=>!line.startsWith(">")).join("").replace(/\s/g,"").toUpperCase();
 };
 function variants(){
  return $("variants").value.split(/\r?\n/).map(x=>x.trim().toUpperCase()).filter(Boolean);
 }
 async function check(){
  try{
   const response=await fetch("/api/esm-variant",{headers:{Accept:"application/json"},cache:"no-store"});
   const data=await response.json();
   available=Boolean(response.ok&&data.available);
   run.disabled=!available;
   message(available?"ESM model gateway is enabled for limited research testing. Sign in to request scoring.":"ESM model inference is not activated. You can still review genuine externally generated scores below.");
  }catch{
   message("Inference service cannot be reached. Imported score review remains available.");
  }
 }
 $("model").addEventListener("change",()=>{
  const protein=$("model").value==="esm";
  $("esm-inference").hidden=!protein;
  run.disabled=!available||!protein;
  provenance.hidden=true;
 });
 $("model").dispatchEvent(new Event("change"));
 check();
 run.addEventListener("click",async()=>{
  if(!available||$("model").value!=="esm")return;
  const seq=sequence(), mut=variants();
  if(!/^[ACDEFGHIKLMNPQRSTVWY]{1,1022}$/.test(seq)||mut.length<1||mut.length>64){
   message("Use 1–1022 standard protein residues and 1–64 substitutions for ESM inference.");return;
  }
  for(const variant of mut){
   const match=/^([ACDEFGHIKLMNPQRSTVWY])([1-9][0-9]{0,3})([ACDEFGHIKLMNPQRSTVWY])$/.exec(variant);
   if(!match||Number(match[2])>seq.length||seq[Number(match[2])-1]!==match[1]||match[1]===match[3]){
    message("Reference mismatch or unsupported substitution: "+variant);return;
   }
  }
  if(!window.NexusAccounts?.configured()){message("Account authentication is not configured.");return;}
  run.disabled=true;provenance.hidden=true;message("Sending to the authenticated ESM model gateway…");
  try{
   const client=NexusAccounts.getClient();
   const auth=await client.auth.getSession();
   if(auth.error||!auth.data.session?.access_token)throw Error("Please sign in before requesting inference.");
   const result=await fetch("/api/esm-variant",{
    method:"POST",headers:{"content-type":"application/json",Authorization:"Bearer "+auth.data.session.access_token},
    credentials:"same-origin",body:JSON.stringify({model:"esm1v",sequence:seq,variants:mut}),
    signal:AbortSignal.timeout(115000)
   });
   const data=await result.json();
   if(!result.ok||!data.ok||data.prediction?.status!=="model_generated"||
     data.prediction?.model!=="ESM-1v"||!Array.isArray(data.prediction.variants))
     throw Error(data.message||"The model did not return a confirmed result.");
   const output=data.prediction;
   if(output.variants.length!==mut.length||output.variants.some(x=>!mut.includes(x.variant)||!Number.isFinite(x.score)))
     throw Error("Model response is incomplete. No scores were imported.");
   $("scores").value="variant,score\n"+output.variants.map(x=>x.variant+","+x.score).join("\n");
   window.RNAVariantScoreReceipt={
    modelFamily:"esm",sequence:seq,
    variants:output.variants.map(x=>({variant:x.variant,score:x.score})),
    metadata:{model:output.model,checkpoint:output.checkpoint,
      scoringMethod:output.scoring_method||output.scoring_method===undefined?"not reported":output.scoring_method,
      acknowledgedAt:new Date().toISOString(),gateway:"authenticated-supabase"}
   };
   
   $("model-revision").value=output.checkpoint;
   $("data-provenance").value="Actual ESM-1v masked-marginal model inference via authenticated RNA BioSolutions worker";
   provenance.textContent="Model-generated prediction confirmed. Checkpoint: "+output.checkpoint+
     ". Scoring: "+output.score_convention+". Returned "+output.variants.length+
     " variants. Review the imported scores below; these are not empirical fitness measurements.";
   provenance.hidden=false;
   message("ESM model scores imported to the evidence form. Select ‘Review imported scores’ to inspect them.");
  }catch(e){
   message(e?.name==="TimeoutError"?"Inference timed out; no output was accepted.":String(e?.message||"Inference failed."));
  }finally{run.disabled=!available||$("model").value!=="esm";}
 });
})();
