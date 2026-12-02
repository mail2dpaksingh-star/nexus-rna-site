(function(){
'use strict';
const $=id=>document.getElementById(id);
const v=id=>$(id).value.trim();
const PROTEIN='ACDEFGHIKLMNPQRSTVWY';
const DNA='ACGT';
let checked=null,reviewed=null;
function parseReference(){
 const model=v('model'),raw=v('sequence');
 const seq=raw.split(/\r?\n/).filter(line=>!line.startsWith('>')).join('').replace(/\s/g,'').toUpperCase();
 if(!seq)throw Error('Paste a reference sequence first.');
 const alphabet=model==='esm'?PROTEIN:DNA;
 if(seq.length>30000)throw Error('For browser review, use a reference region of at most 30,000 residues/bases.');
 if([...seq].some(c=>!alphabet.includes(c)))throw Error('Reference sequence contains characters unsupported by the selected model: '+alphabet+'.');
 return {model,sequence:seq,alphabet};
}
function parseVariants(ref){
 const list=v('variants').split(/\r?\n/).map(x=>x.trim().toUpperCase()).filter(Boolean);
 if(!list.length)throw Error('Enter at least one substitution.');
 if(list.length>5000)throw Error('Limit the review to 5,000 substitutions.');
 const output=[],seen=new Set();
 for(let i=0;i<list.length;i++){
  const m=/^([A-Z])(\d{1,7})([A-Z])$/.exec(list[i]);
  if(!m)throw Error('Variant at line '+(i+1)+' must be in A12G notation.');
  const position=Number(m[2]),from=m[1],to=m[3];
  if(!ref.alphabet.includes(from)||!ref.alphabet.includes(to)||from===to)throw Error('Variant at line '+(i+1)+' is not a supported substitution.');
  if(position<1||position>ref.sequence.length)throw Error('Variant '+list[i]+' is outside the reference sequence.');
  if(ref.sequence[position-1]!==from)throw Error('Reference mismatch for '+list[i]+': expected '+ref.sequence[position-1]+' at position '+position+'.');
  const variant=from+position+to;
  if(seen.has(variant))throw Error('Duplicate variant: '+variant);
  seen.add(variant);output.push({variant,position,from,to});
 }
 return output;
}
function validate(){
 const ref=parseReference(),variants=parseVariants(ref);
 checked={...ref,variants};
 $('seq-info').textContent=ref.sequence.length+' '+(ref.model==='esm'?'amino acids':'DNA bases')+' validated. Reference positions are sequence-local, 1-based.';
 $('status').textContent=variants.length+' reference-matched substitutions verified. No model inference has been performed.';
 return checked;
}
function csv(raw,label){
 const map=new Map(),lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length>5001)throw Error('Too many '+label+' records.');
 for(let i=0;i<lines.length;i++){
  const line=lines[i];
  if(i===0&&/^variant\s*,\s*(score|value|fitness)$/i.test(line))continue;
  const m=/^([A-Z]\d{1,7}[A-Z])\s*,\s*([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)$/.exec(line.toUpperCase());
  if(!m)throw Error('Invalid '+label+' CSV row '+(i+1)+'.');
  const score=Number(m[2]);if(!Number.isFinite(score)||Math.abs(score)>1e9)throw Error('Out-of-range '+label+' score on row '+(i+1));
  if(map.has(m[1]))throw Error('Duplicate '+label+' variant '+m[1]);
  map.set(m[1],score);
 }
 return map;
}
function pearson(pairs){
 if(pairs.length<3)return null;
 const mx=pairs.reduce((s,x)=>s+x[0],0)/pairs.length,my=pairs.reduce((s,x)=>s+x[1],0)/pairs.length;
 let num=0,dx=0,dy=0;for(const [x,y] of pairs){num+=(x-mx)*(y-my);dx+=(x-mx)**2;dy+=(y-my)**2;}
 return dx>0&&dy>0?num/Math.sqrt(dx*dy):null;
}
function makeDossier(requireScores){
 const ref=validate();
 const allowed=new Map(ref.variants.map(x=>[x.variant,x]));
 const scores=csv(v('scores'),'model score'),measured=csv(v('measured'),'experimental fitness');
 if(requireScores&&!scores.size)throw Error('Paste real, externally generated model scores first.');
 for(const k of [...scores.keys(),...measured.keys()])if(!allowed.has(k))throw Error('Score CSV contains variant not listed and validated: '+k);
 const entries=ref.variants.map(x=>({...x,modelScore:scores.has(x.variant)?scores.get(x.variant):null,measuredFitness:measured.has(x.variant)?measured.get(x.variant):null}));
 const pairs=entries.filter(x=>x.modelScore!==null&&x.measuredFitness!==null).map(x=>[x.modelScore,x.measuredFitness]);
 const receipt=window.RNAVariantScoreReceipt;
 const workerVerified=Boolean(receipt&&receipt.modelFamily===ref.model&&receipt.sequence===ref.sequence&&
   receipt.variants?.length===scores.size&&receipt.variants.every(row=>scores.has(row.variant)&&
   scores.get(row.variant)===row.score));

 return {schema:'rna-biosolutions-variant-landscape-v1',study:v('study'),modelFamily:ref.model,reference:v('reference'),sequence:ref.sequence,scope:v('scope'),modelRevision:v('model-revision'),dataProvenance:v('data-provenance'),hypothesis:v('hypothesis'),validationPlan:v('validation-plan'),entries,summary:{variants:entries.length,withModelScores:scores.size,withExperimentalFitness:measured.size,paired:pairs.length,pearsonR:pearson(pairs)},generatedAt:new Date().toISOString(),scoringSource:workerVerified?'Confirmed model response from authenticated RNA BioSolutions inference gateway':'Scores supplied in the browser; model execution provenance not verified',inferenceReceipt:workerVerified?receipt.metadata:null};
}
function render(d){
 const entries=d.entries.filter(x=>x.modelScore!==null).sort((a,b)=>b.modelScore-a.modelScore);
 const s=d.summary;$('summary').hidden=false;
 $('summary').textContent='Imported model scores: '+s.withModelScores+' | Experimental fitness measurements: '+s.withExperimentalFitness+' | Matched pairs: '+s.paired+' | Pearson r (≥3 pairs): '+(s.pearsonR===null?'Not available':s.pearsonR.toFixed(3))+'. Scores are not fitness measurements.';
 const rows=$('rows');rows.replaceChildren();
 for(const e of entries.slice(0,500)){
  const tr=document.createElement('tr');
  [e.variant,String(e.modelScore),e.measuredFitness===null?'—':String(e.measuredFitness),String(e.position)].forEach(txt=>{const td=document.createElement('td');td.textContent=txt;tr.append(td)});
  rows.append(tr);
 }
 $('table').hidden=!entries.length;
 const landscape=$('landscape');landscape.replaceChildren();
 if(entries.length){
  const top=entries.slice(0,20),values=top.map(x=>x.modelScore),lo=Math.min(...values),hi=Math.max(...values);
  const p=document.createElement('p');p.className='mini';p.textContent='Top 20 imported scores, shown on a relative display scale. Higher score does not automatically indicate higher biological fitness.';landscape.append(p);
  top.forEach(e=>{const row=document.createElement('div');row.className='bar';const label=document.createElement('strong');label.textContent=e.variant;const track=document.createElement('div');track.className='bar-track';const bar=document.createElement('i');bar.style.width=((hi===lo?50:5+95*(e.modelScore-lo)/(hi-lo)))+'%';track.append(bar);const n=document.createElement('span');n.textContent=e.modelScore.toFixed(3);row.append(label,track,n);landscape.append(row)});
 }
}
function download(data){const b=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(b),a=document.createElement('a');a.href=url;a.download='RNA-BioSolutions-variant-review.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);}
function act(fn){try{fn()}catch(e){$('status').textContent=e.message;}}
$('validate').addEventListener('click',()=>act(()=>{validate()}));
$('review').addEventListener('click',()=>act(()=>{reviewed=makeDossier(true);render(reviewed);$('status').textContent='Imported scores reviewed locally. No inference was performed.';}));
$('download').addEventListener('click',()=>act(()=>{download(makeDossier(true));$('status').textContent='Research dossier exported locally.';}));
$('save').addEventListener('click',()=>act(()=>{const data=makeDossier(true);if(!window.NexusBridge?.saveModule)throw Error('Local Project Hub is unavailable.');const id=NexusBridge.activeId();NexusBridge.saveModule('variantLandscape',data,id);$('status').textContent='Saved variant review to active browser-local project '+id+'. Cloud backup remains manual.';}));
$('reset').addEventListener('click',()=>{['study','reference','sequence','variants','model-revision','data-provenance','scores','measured','hypothesis','validation-plan'].forEach(id=>$(id).value='');$('model').value='esm';$('scope').value='variant effect';$('seq-info').textContent='Sequence validation takes place in your browser.';$('summary').hidden=true;$('table').hidden=true;$('landscape').replaceChildren();$('status').textContent='Inputs cleared.';checked=null;reviewed=null;});
$('scores').addEventListener('input',()=>{window.RNAVariantScoreReceipt=null;});
$('model').addEventListener('change',()=>{$('seq-info').textContent='Selected '+(v('model')==='esm'?'protein':'DNA')+' variant model. Validate the reference and variants again.';checked=null;reviewed=null;});
})();
