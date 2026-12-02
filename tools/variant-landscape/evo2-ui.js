/* Restricted optional Evo 2 DNA inference. Raw scores never presented as regulatory measurements. */
(function(){
"use strict";
const $=id=>document.getElementById(id);
const run=$("evo2-run"),status=$("evo2-status"),provenance=$("evo2-provenance");
let available=false;
const message=text=>status.textContent=text;
function dna(){return $("sequence").value.split(/\r?\n/).filter(x=>!x.startsWith(">")).join("").replace(/\s/g,"").toUpperCase()}
function variants(){return $("variants").value.split(/\r?\n/).map(x=>x.trim().toUpperCase()).filter(Boolean)}
function setModel(){
 const isDNA=$("model").value==="evo";
 $("evo2-inference").hidden=!isDNA;
 run.disabled=!available||!isDNA;provenance.hidden=true;
}
$("model").addEventListener("change",setModel);setModel();
async function check(){
 try{
  const result=await fetch("/api/evo2-variant",{headers:{Accept:"application/json"},cache:"no-store"});
  const data=await result.json();
  available=Boolean(result.ok&&data.available);
  setModel();
  message(available?"Evo 2 gateway enabled for limited research testing. Sign in before scoring.":"Evo 2 GPU inference is not activated. External-score review below remains available.");
 }catch{message("Evo 2 service unavailable. External-score review remains available.");}
}
check();
run.addEventListener("click",async()=>{
 if(!available||$("model").value!=="evo")return;
 const seq=dna(),items=variants();
 if(!/^[ACGT]{16,8192}$/.test(seq)||items.length<1||items.length>16){message("Enter 16–8192 unambiguous DNA bases and 1–16 substitutions.");return;}
 for(const variant of items){
  const m=/^([ACGT])([1-9][0-9]{0,4})([ACGT])$/.exec(variant);
  if(!m||Number(m[2])>seq.length||seq[Number(m[2])-1]!==m[1]||m[1]===m[3]){
   message("DNA reference mismatch or unsupported variant: "+variant);return;
  }
 }
 if(!window.NexusAccounts?.configured()){message("Account access is not configured.");return;}
 run.disabled=true;provenance.hidden=true;message("Requesting Evo 2 DNA likelihood scoring from the authenticated GPU gateway…");
 try{
  const auth=await NexusAccounts.getClient().auth.getSession();
  if(auth.error||!auth.data.session?.access_token)throw Error("Sign in before requesting inference.");
  const response=await fetch("/api/evo2-variant",{
   method:"POST",headers:{"content-type":"application/json",Authorization:"Bearer "+auth.data.session.access_token},
   body:JSON.stringify({model:"evo2",sequence:seq,variants:items}),credentials:"same-origin",signal:AbortSignal.timeout(115000)
  });
  const body=await response.json();
  if(!response.ok||!body.ok||body.prediction?.status!=="model_generated"||body.prediction?.model!=="Evo 2"||!Array.isArray(body.prediction.variants))
   throw Error(body.message||"Evo 2 did not return a confirmed prediction.");
  const prediction=body.prediction;
  if(prediction.variants.length!==items.length||prediction.variants.some(x=>!items.includes(x.variant)||!Number.isFinite(x.score)))
   throw Error("Incomplete Evo 2 response. No scores accepted.");
  $("scores").value="variant,score\n"+prediction.variants.map(x=>x.variant+","+x.score).join("\n");
   window.RNAVariantScoreReceipt={
    modelFamily:"evo",sequence:seq,
    variants:prediction.variants.map(x=>({variant:x.variant,score:x.score})),
    metadata:{model:prediction.model,checkpoint:prediction.checkpoint,
      scoringMethod:prediction.scoring_method||prediction.scoring_method===undefined?"not reported":prediction.scoring_method,
      acknowledgedAt:new Date().toISOString(),gateway:"authenticated-supabase"}
   };
   
  $("model-revision").value=prediction.checkpoint;
  $("data-provenance").value="Evo 2 DNA likelihood contrast via authenticated RNA BioSolutions GPU worker";
  provenance.textContent="Model-generated DNA likelihood contrasts, checkpoint: "+prediction.checkpoint+
    ". Method: "+prediction.scoring_method+". Context length: "+prediction.context_length+
    ". These are not experimental regulatory effects.";
  provenance.hidden=false;message("Evo 2 scores imported. Select ‘Review imported scores’ to view them.");
 }catch(e){message(e?.name==="TimeoutError"?"Inference timed out; no result accepted.":e?.message||"Inference not completed.");}
 finally{run.disabled=!available||$("model").value!=="evo";}
});
})();
