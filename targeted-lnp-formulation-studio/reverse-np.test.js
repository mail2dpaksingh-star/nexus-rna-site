'use strict';
const assert=require('node:assert/strict');
const core=require('./core.js');
const inverse=require('./reverse-np.js');
const input={
 ionizable:50,phospholipid:10,cholesterol:38.5,peg:1.5,sort:0,
 mw_ionizable:700,mw_phospholipid:750,mw_cholesterol:386.65,mw_peg:2000,mw_sort:700,
 ionizableHeadgroup:'unspecified',ionizableDegradability:'unspecified',
 pegAnchor:'unspecified',sterolClass:'cholesterol',sortClass:'none',
 totalLipidNmol:1000,groupsPerLipid:1,rnaUg:100,ntMW:330,frr:3,tfr:1000,
 ligandPercent:0.25,target:'Exploratory targeted LNP',receptor:'',
 ligandClass:'none',payloadClass:'mrna',offTarget:'unknown',internalization:'unknown',
 pdi:'',encapsulation:'',diameter:''
};
assert.equal(core.calculate(input).nominalNP,1.65);
const original=JSON.stringify(input);
const amount=inverse.design(input,6,'lipidAmount',core);
assert.ok(Math.abs(amount.inputs.totalLipidNmol-3636.363636)<0.001);
assert.equal(amount.inputs.ionizable,50);
assert.equal(amount.inputs.rnaUg,100);
assert.ok(Math.abs(amount.output.nominalNP-6)<0.0001);
assert.equal(JSON.stringify(input),original,'Preview must not mutate original input');
assert.throws(()=>inverse.design(input,6,'ionizableFraction',core),/not feasible/i);
const rna=inverse.design(input,6,'rnaAmount',core);
assert.ok(Math.abs(rna.inputs.rnaUg-27.5)<1e-8);
assert.equal(rna.inputs.totalLipidNmol,1000);
assert.equal(rna.output.nominalNP,6);
const mixture=inverse.design(input,2,'ionizableFraction',core);
assert.ok(mixture.inputs.ionizable>50);
assert.equal(mixture.inputs.peg,1.5);
assert.equal(mixture.inputs.sort,0);
assert.ok(Math.abs(mixture.inputs.ionizable+mixture.inputs.phospholipid+mixture.inputs.cholesterol+mixture.inputs.peg-100)<1e-7);
assert.equal(mixture.output.nominalNP,2);
assert.equal(JSON.stringify(input),original);
assert.throws(()=>inverse.design(input,0,'lipidAmount',core),/target N:P/i);
assert.throws(()=>inverse.design({...input,groupsPerLipid:0},6,'lipidAmount',core),/zero/i);
assert.throws(()=>inverse.design({...input,ligandPercent:3},2,'ionizableFraction',core),/ligand/i);
console.log('Inverse nominal N:P regression tests passed: target 6, constrained mixture, RNA adjustment and invalid cases.');
