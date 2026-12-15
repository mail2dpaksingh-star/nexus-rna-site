'use strict';
const assert=require('node:assert/strict');
const bo=require('./multi-bayesian.js');
const core=require('./core.js');
const measurements=[
[38,1.1,4,72,0.28,150,110,94],
[42,1.3,5,80,0.24,138,180,93],
[46,1.6,6,86,0.21,122,260,91],
[50,1.9,7,90,0.19,110,310,88],
[54,1.3,8,88,0.24,135,330,85],
[58,2.0,5,81,0.26,160,220,90],
[62,2.3,7,84,0.22,145,280,83],
[66,2.6,9,76,0.32,190,150,76],
[45,2.4,8,78,0.27,140,260,84],
[60,1.2,6,85,0.23,128,240,87]
];
const csv='ionizable,peg,np,encapsulation,pdi,size,expression,viability\n'+measurements.map(row=>row.join(',')).join('\n');
const observed=bo.parseCSV(csv);
assert.equal(observed.length,10);
assert.throws(()=>bo.parseCSV(''),/actual experimental measurements/i);
assert.throws(()=>bo.parseCSV(csv.replace('72,0.28','101,0.28')),/encapsulation/i);
assert.throws(()=>bo.parseCSV(csv.replace('0.28,150','1.2,150')),/pdi/i);
assert.throws(()=>bo.parseCSV(csv+'\n'+measurements[0].join(',')),/duplicate/i);
const options={weights:{encapsulation:1,expression:2},bounds:{pdiMax:0.3,sizeMin:90,sizeMax:170,viabilityMin:80}};
const pareto=bo.pareto(observed,bo.settings(options).bounds);
assert.ok(pareto.length>0);
assert.ok(pareto.every(x=>x.pdi<=.3&&x.size>=90&&x.size<=170&&x.viability>=80));
const input={ionizable:50,phospholipid:10,cholesterol:38.5,peg:1.5,sort:0,
 mw_ionizable:700,mw_phospholipid:750,mw_cholesterol:386.65,mw_peg:2000,mw_sort:700,
 ionizableHeadgroup:'unspecified',ionizableDegradability:'unspecified',
 pegAnchor:'unspecified',sterolClass:'cholesterol',sortClass:'none',
 totalLipidNmol:1000,groupsPerLipid:1,rnaUg:100,ntMW:330,frr:3,tfr:1000,
 ligandPercent:.25,target:'LNP',receptor:'',ligandClass:'none',payloadClass:'mrna',
 offTarget:'unknown',internalization:'unknown',pdi:'',encapsulation:'',diameter:''};
const baseline=JSON.stringify(input);
const model=bo.propose(observed,input,core,options);
assert.equal(model.observedRows,10);
assert.ok(model.selected.length>=1&&model.selected.length<=3);
assert.equal(model.observedPareto.length,pareto.length);
for(const candidate of model.selected){
 const p=candidate.design;
 assert.ok(p.ionizable>=38&&p.ionizable<=66);
 assert.ok(p.peg>=1.1&&p.peg<=2.6);
 assert.ok(p.np>=4&&p.np<=9);
 assert.ok(candidate.probabilityOfConstraints>=0&&candidate.probabilityOfConstraints<=1);
 assert.ok(candidate.acquisition>=0&&Number.isFinite(candidate.acquisition));
 assert.ok(['encapsulation','pdi','size','expression','viability'].every(m=>Number.isFinite(candidate.predictions[m].mean)&&candidate.predictions[m].sd>0));
 const x=candidate.inputs;
 assert.ok(Math.abs(x.ionizable+x.peg+x.phospholipid+x.cholesterol+x.sort-100)<1e-5);
 assert.ok(Math.abs(core.calculate(x).nominalNP-p.np)<0.002);
}
assert.equal(JSON.stringify(input),baseline,'proposer must not mutate original formulation');
assert.throws(()=>bo.settings({weights:{encapsulation:0,expression:0}}),/positive weight/);
assert.throws(()=>bo.settings({bounds:{sizeMin:250,sizeMax:50}}),/lower than/);
console.log('Multi-objective measured-data GPs, constraints, Pareto, and composition validation passed.');
