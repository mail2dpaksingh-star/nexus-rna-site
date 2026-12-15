'use strict';
const assert=require('node:assert/strict');
const gp=require('./bayesian.js'),calc=require('./core.js');
const rows=[
[38,1.1,4,72],[42,1.3,5,80],[46,1.6,6,86],[50,1.9,7,90],
[54,1.3,8,88],[58,2.0,5,81],[62,2.3,7,84],[66,2.6,9,76],
[45,2.4,8,78],[60,1.2,6,85]
];
const csv='ionizable,peg,np,encapsulation\n'+rows.map(row=>row.join(',')).join('\n');
const obs=gp.parseCSV(csv);
assert.equal(obs.length,10);
const input={ionizable:50,phospholipid:10,cholesterol:38.5,peg:1.5,sort:0,
 mw_ionizable:700,mw_phospholipid:750,mw_cholesterol:386.65,mw_peg:2000,mw_sort:700,
 ionizableHeadgroup:'unspecified',ionizableDegradability:'unspecified',pegAnchor:'unspecified',
 sterolClass:'cholesterol',sortClass:'none',totalLipidNmol:1000,groupsPerLipid:1,
 rnaUg:100,ntMW:330,frr:3,tfr:1000,ligandPercent:.25,target:'LNP',receptor:'',
 ligandClass:'none',payloadClass:'mrna',offTarget:'unknown',internalization:'unknown',
 pdi:'',encapsulation:'',diameter:''};
const orig=JSON.stringify(input);
const out=gp.propose(obs,input,calc);
assert.ok(out.selected.length>=1&&out.selected.length<=3);
for(const c of out.selected){
 assert.ok(Number.isFinite(c.predictedMean)&&Number.isFinite(c.uncertainty)&&Number.isFinite(c.acquisitionEI));
 assert.ok(c.peg>=1.1&&c.peg<=2.6&&c.ionizable>=38&&c.ionizable<=66&&c.np>=4&&c.np<=9);
 assert.ok(c.peg>=.25);
 const sum=c.inputs.ionizable+c.inputs.phospholipid+c.inputs.cholesterol+c.inputs.peg+c.inputs.sort;
 assert.ok(Math.abs(sum-100)<1e-6);
 assert.ok(Math.abs(calc.calculate(c.inputs).nominalNP-c.np)<0.001);
}
assert.equal(JSON.stringify(input),orig);
assert.throws(()=>gp.parseCSV(''),/measured experimental results/);
assert.throws(()=>gp.parseCSV(csv.replace('38,1.1,4,72','38,1.1,4,101')),/Measured encapsulation/);
assert.throws(()=>gp.parseCSV(csv+'\n38,1.1,4,71'),/Duplicate design/);
console.log('Bayesian GP / expected-improvement candidate and feasibility checks passed.');
