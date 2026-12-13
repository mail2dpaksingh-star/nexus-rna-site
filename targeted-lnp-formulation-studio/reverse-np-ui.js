/* Formulation reverse calculation UI. Live preview; apply only with explicit user action. */
(function(){
 'use strict';
 const $=id=>document.getElementById(id);
 const required=['ionizable','phospholipid','cholesterol','peg','sort',
   'mw_ionizable','mw_phospholipid','mw_cholesterol','mw_peg','mw_sort',
   'ionizableHeadgroup','ionizableDegradability','pegAnchor','sterolClass','sortClass',
   'totalLipidNmol','groupsPerLipid','rnaUg','ntMW','frr','tfr','ligandPercent',
   'target','receptor','ligandClass','payloadClass','offTarget','internalization',
   'pdi','encapsulation','diameter'];
 const target=$('reverse-target-np'),mode=$('reverse-mode'),preview=$('reverse-preview'),
   message=$('reverse-message'),apply=$('reverse-apply'),overview=$('reverse-overview');
 let proposed=null;
 const fmt=value=>Number(value).toLocaleString(undefined,{maximumFractionDigits:6});
 const snapshot=()=>Object.fromEntries(required.map(id=>[id,$(id).value]));
 const clear=()=>{proposed=null;apply.disabled=true;preview.replaceChildren();overview.hidden=true;};
 function show(){
  clear();
  try{
   const inputs=snapshot();
   const result=NexusLNPReverse.design(inputs,target.value,mode.value,NexusLNP);
   proposed={result,baseline:JSON.stringify(inputs),target:target.value,mode:mode.value};
   const h=document.createElement('p');
   h.textContent='Current nominal N:P: '+fmt(result.baselineNP)+'  →  Proposed: '+fmt(result.predictedNP)+
     ' (target '+fmt(result.targetNP)+')';
   preview.append(h);
   const table=document.createElement('table');table.className='tbl';
   const thead=document.createElement('thead'),tr=document.createElement('tr');
   ['Parameter','Current','Proposed'].forEach(t=>{const th=document.createElement('th');th.textContent=t;tr.append(th)});
   thead.append(tr);table.append(thead);
   const tbody=document.createElement('tbody');
   result.adjustments.forEach(change=>{
    const tr=document.createElement('tr');
    [change.label,fmt(change.before),fmt(change.after)].forEach(val=>{const td=document.createElement('td');td.textContent=val;tr.append(td)});
    tbody.append(tr);
   });table.append(tbody);preview.append(table);
   const explanation=document.createElement('p');explanation.textContent=result.explanation;preview.append(explanation);
   const warnings=document.createElement('p');
   warnings.className='muted';
   warnings.textContent='Recalculated total lipid mass: '+fmt(result.output.massTotalMg)+' mg. This is a stoichiometric candidate—not an optimized lipid formulation. '+result.scientificBoundary;
   preview.append(warnings);
   overview.hidden=false;apply.disabled=false;
   message.textContent='Feasible reverse calculation. Review the proposed values, then select Apply to update your inputs.';
  }catch(error){
   message.textContent=error.message||'No feasible solution under the selected constraints.';
   overview.hidden=true;apply.disabled=true;
  }
 }
 target.addEventListener('input',show);
 mode.addEventListener('change',show);
 for(const id of required){
  const element=$(id);
  element.addEventListener('input',()=>{
   clear();message.textContent='Formulation inputs changed. Enter a target N:P or select a method to refresh the proposal.';
  });
  element.addEventListener('change',()=>{
   if(target.value)show();
  });
 }
 apply.addEventListener('click',()=>{
  if(!proposed)return;
  if(JSON.stringify(snapshot())!==proposed.baseline||target.value!==proposed.target||mode.value!==proposed.mode){
   show();message.textContent='Inputs changed. Review the newly calculated proposal before applying.';return;
  }
  const proposal=proposed.result;
  for(const change of proposal.adjustments)$(change.field).value=String(change.after);
  window.LNPReverseLastApplied={
   schema:'lnp-reverse-np-provenance-v1',
   targetNP:proposal.targetNP,mode:proposal.mode,method:proposal.method,
   baselineNP:proposal.baselineNP,adjustments:proposal.adjustments,
   matchedInputs:Object.fromEntries(required.map(id=>[id,$(id).value])),
   recordedAt:new Date().toISOString()
  };
  $('calculate').click(); // existing engine recalculates results, masses, and warnings
  const actual=Number($('nominal-np').textContent.replaceAll(',',''));
  if(!Number.isFinite(actual)||Math.abs(actual-proposal.targetNP)>0.001){
   message.textContent='Adjusted inputs, but the displayed N:P did not match. Review the formula fields.';
   clear();return;
  }
  message.textContent='Applied successfully. Nominal N:P is now '+fmt(actual)+
    '. New formulation values and mass ledger are displayed above. Save or export the calculation to retain them.';
  clear();
  $('result').scrollIntoView({behavior:'smooth',block:'start'});
 });
 show();
})();
