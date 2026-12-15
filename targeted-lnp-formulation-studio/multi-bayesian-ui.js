/* Multi-objective measured-data research interface. Does not invent outcomes. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const fields=['ionizable','phospholipid','cholesterol','peg','sort','mw_ionizable','mw_phospholipid','mw_cholesterol','mw_peg','mw_sort','ionizableHeadgroup','ionizableDegradability','pegAnchor','sterolClass','sortClass','totalLipidNmol','groupsPerLipid','rnaUg','ntMW','frr','tfr','ligandPercent','target','receptor','ligandClass','payloadClass','offTarget','internalization','pdi','encapsulation','diameter'];
const controlIds=['mbo-weight-encap','mbo-weight-expression','mbo-pdi-max','mbo-size-min','mbo-size-max','mbo-viability-min'];
const output=$('mbo-output'),status=$('mbo-status'),exportButton=$('mbo-export');
let result=null,fingerprint=null;
const snapshot=()=>Object.fromEntries(fields.map(k=>[k,$(k).value]));
const config=()=>({weights:{encapsulation:$('mbo-weight-encap').value,expression:$('mbo-weight-expression').value},
 bounds:{pdiMax:$('mbo-pdi-max').value,sizeMin:$('mbo-size-min').value,
 sizeMax:$('mbo-size-max').value,viabilityMin:$('mbo-viability-min').value}});
const currentKey=()=>JSON.stringify({fields:snapshot(),controls:config(),data:$('mbo-data').value});
const fmt=n=>Number(n).toLocaleString(undefined,{maximumFractionDigits:3});
function reset(){result=null;fingerprint=null;output.hidden=true;output.replaceChildren();exportButton.disabled=true;}
function appendText(parent,tag,content){
 const el=document.createElement(tag);el.textContent=content;parent.append(el);return el;
}
function table(parent,rows){
 const el=document.createElement('table');el.className='tbl';
 const body=document.createElement('tbody');
 rows.forEach(row=>{
  const tr=document.createElement('tr');
  row.forEach(val=>appendText(tr,'td',String(val)));
  body.append(tr);
 });
 el.append(body);parent.append(el);
}
function render(data){
 appendText(output,'p','Based on '+data.observedRows+' measured experiments. '+data.observedPareto.length+
  ' measured formulations meet the selected constraints and are non-dominated for encapsulation and expression.');
 if(data.observedPareto.length){
  appendText(output,'h3','Measured feasible Pareto trade-offs');
  const wrap=document.createElement('div');wrap.className='mbo-table-wrap';
  const rows=[['Ionizable %','PEG %','N:P','Encapsulation %','Expression','PDI','Size nm','Viability %']]
   .concat(data.observedPareto.slice(0,25).map(x=>[
    fmt(x.ionizable),fmt(x.peg),fmt(x.np),fmt(x.encapsulation),
    fmt(x.expression),fmt(x.pdi),fmt(x.size),fmt(x.viability)]));
  table(wrap,rows);output.append(wrap);
 }else{
  appendText(output,'p','No measured formulation satisfies every selected quality limit. Suggestions are exploratory until their feasibility is measured.');
 }
 appendText(output,'h3','Candidate experiments for testing');
 data.selected.forEach((candidate,i)=>{
  const panel=document.createElement('div');panel.className='bo-candidate';
  appendText(panel,'h3','Candidate '+(i+1));
  const p=candidate.predictions;
  const formatPred=k=>fmt(p[k].mean)+' ± '+fmt(p[k].sd)+' (model SD)';
  table(panel,[
   ['Ionizable lipid mol%',fmt(candidate.design.ionizable)],
   ['PEG-lipid mol%',fmt(candidate.design.peg)],
   ['Phospholipid mol%',fmt(candidate.inputs.phospholipid)],
   ['Sterol mol%',fmt(candidate.inputs.cholesterol)],
   ['Nominal N:P',fmt(candidate.design.np)],
   ['Total lipid (nmol)',fmt(candidate.inputs.totalLipidNmol)],
   ['Predicted encapsulation %',formatPred('encapsulation')],
   ['Predicted PDI',formatPred('pdi')],
   ['Predicted size (nm)',formatPred('size')],
   ['Predicted expression (assay units)',formatPred('expression')],
   ['Predicted viability %',formatPred('viability')],
   ['Probability of meeting all quality limits (model-based)',fmt(candidate.probabilityOfConstraints*100)+'%']
  ]);
  const button=document.createElement('button');button.className='button secondary';button.type='button';
  button.textContent='Apply candidate '+(i+1)+' to formulation';
  button.addEventListener('click',()=>{
   if(!result||fingerprint!==currentKey()){
    reset();status.textContent='Inputs or experimental data changed. Regenerate proposals before applying.';return;
   }
   for(const key of ['ionizable','peg','phospholipid','cholesterol','totalLipidNmol'])
    $(key).value=String(candidate.inputs[key]);
   $('calculate').click();
   const actual=Number($('nominal-np').textContent.replaceAll(',',''));
   const successful=Number.isFinite(actual)&&Math.abs(actual-candidate.design.np)<0.01;
   reset();
   status.textContent=successful?
    'Candidate loaded. Verify the lipid ledger and measure all five endpoints experimentally before the next optimization round.':
    'Candidate was entered, but its recalculation could not be verified. Check the formulation error message.';
   $('formulation').scrollIntoView({behavior:'smooth',block:'start'});
  });
  panel.append(button);output.append(panel);
 });
}
$('mbo-run').addEventListener('click',()=>{
 reset();
 try{
  const measurements=LNPMultiBayes.parseCSV($('mbo-data').value);
  const configData=config();
  const proposed=LNPMultiBayes.propose(measurements,snapshot(),NexusLNP,configData);
  result=proposed;fingerprint=currentKey();render(proposed);
  output.hidden=false;exportButton.disabled=false;
  status.textContent='Model-based candidates are ready to review. Results are not measured or validated.';
 }catch(error){status.textContent='No candidate generated: '+(error?.message||String(error));}
});
$('mbo-export').addEventListener('click',()=>{
 if(!result||fingerprint!==currentKey()){
  reset();status.textContent='Inputs changed; regenerate proposals before exporting.';return;
 }
 const payload={...result,generatedAt:new Date().toISOString(),source:'User-supplied measured experimental data; model-derived suggestions'};
 const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'});
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download='lnp-multiobjective-bayesian-proposals.json';
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
});
$('mbo-data').addEventListener('input',()=>{if(result){reset();status.textContent='Data changed; regenerate candidate suggestions.';}});
controlIds.forEach(id=>$(id).addEventListener('input',()=>{if(result){reset();status.textContent='Optimization targets changed; rerun the analysis.';}}));
$('mbo-file').addEventListener('change',async()=>{
 const selected=$('mbo-file').files?.[0];if(!selected)return;
 const notice=$('mbo-file-status');
 notice.textContent='Reading '+selected.name+' locally…';
 try{
  const csv=await LNPCSVImport.readFile(selected,'multi');
  const parsed=LNPMultiBayes.parseCSV(csv);
  $('mbo-data').value=csv;
  reset();
  notice.textContent='Loaded '+parsed.length+' measured formulations from '+selected.name+'. Nothing was uploaded. Select “Suggest balanced experiments” to analyze.';
 }catch(e){
  notice.textContent='Import rejected: '+(e?.message||String(e))+'. Existing data were preserved.';
 }finally{$('mbo-file').value='';}
});
})();
