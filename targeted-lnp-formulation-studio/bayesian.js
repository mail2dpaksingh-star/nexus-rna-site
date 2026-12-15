/* Research-only Bayesian next-experiment proposer (Gaussian process + expected improvement).
   Requires genuine measured data. Never fabricates assay outcomes or therapeutic optimization. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;root.LNPBayes=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const FACTORS=['ionizable','peg','np'];
 const maxRows=100;
 function number(s,name,lo,hi){const v=Number(s);if(s===''||!Number.isFinite(v)||v<lo||v>hi)throw Error(name+' must be between '+lo+' and '+hi);return v;}
 function parseCSV(text){
  const rows=text.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  if(!text.trim())throw Error('Enter measured experimental results first; model predictions are not accepted as observations.');
  if(rows.length<9)throw Error('At least 8 measured experiments are needed (header + data rows).');
  if(rows.length>maxRows+1)throw Error('Limit this browser model to 100 experiments.');
  const header=rows.shift().toLowerCase().replace(/\s/g,'');
  if(header!=='ionizable,peg,np,encapsulation')throw Error('Required CSV header: ionizable,peg,np,encapsulation');
  const seen=new Set(),data=[];
  rows.forEach((line,i)=>{
   const f=line.split(',').map(s=>s.trim());if(f.length!==4)throw Error('Expected four numeric columns at row '+(i+2));
   const ionizable=number(f[0],'Ionizable mol%',0,100);
   const peg=number(f[1],'PEG-lipid mol%',0,100);
   const np=number(f[2],'Nominal N:P',0.01,100);
   const encapsulation=number(f[3],'Measured encapsulation %',0,100);
   if(ionizable+peg>=100)throw Error('Infeasible mixture at row '+(i+2));
   const key=[ionizable,peg,np].join('|');
   if(seen.has(key))throw Error('Duplicate design at row '+(i+2)+'. Average true replicates separately or model replicate noise.');
   seen.add(key);data.push({ionizable,peg,np,encapsulation});
  });
  for(const name of FACTORS){
   const values=data.map(r=>r[name]),range=Math.max(...values)-Math.min(...values);
   if(range<0.0001)throw Error('Experiments do not vary '+name+'; the Bayesian model needs variation in all three factors.');
  }
  return data;
 }
 function chol(a){
  const n=a.length,L=Array.from({length:n},()=>new Float64Array(n));
  for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
   let sum=a[i][j];for(let k=0;k<j;k++)sum-=L[i][k]*L[j][k];
   if(i===j){if(sum<=1e-12)throw Error('The experimental data produced an unstable covariance matrix.');L[i][j]=Math.sqrt(sum);}
   else L[i][j]=sum/L[j][j];
  }return L;
 }
 function solve(L,b){
  const n=b.length,y=new Float64Array(n),x=new Float64Array(n);
  for(let i=0;i<n;i++){let v=b[i];for(let j=0;j<i;j++)v-=L[i][j]*y[j];y[i]=v/L[i][i]}
  for(let i=n-1;i>=0;i--){let v=y[i];for(let j=i+1;j<n;j++)v-=L[j][i]*x[j];x[i]=v/L[i][i]}return x;
 }
 function dot(a,b){let r=0;for(let i=0;i<a.length;i++)r+=a[i]*b[i];return r}
 function kernel(a,b){
  let dist=0;for(let k=0;k<3;k++)dist+=Math.pow((a[k]-b[k])/0.4,2);
  return Math.exp(-0.5*dist);
 }
 function phi(x){return Math.exp(-x*x/2)/Math.sqrt(2*Math.PI)}
 function cdf(x){
  const z=Math.abs(x)/Math.sqrt(2),t=1/(1+0.3275911*z);
  const erf=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-z*z);
  return 0.5*(1+(x>=0?erf:-erf));
 }
 function propose(rows,inputs,engine,{maxSuggestions=3}={}){
  if(!Array.isArray(rows)||rows.length<8||rows.length>maxRows)throw Error('Provide 8–100 genuine experimental measurements.');
  const ranges=FACTORS.map(k=>{
   const values=rows.map(r=>number(r[k],k,0,k==='np'?100:100));
   return {min:Math.min(...values),max:Math.max(...values)};
  });
  if(ranges.some(r=>r.max-r.min<1e-4))throw Error('Every optimization variable must vary among the experiments.');
  const normalize=x=>FACTORS.map((k,i)=>(x[k]-ranges[i].min)/(ranges[i].max-ranges[i].min));
  const X=rows.map(normalize);
  const Y=rows.map(r=>number(r.encapsulation,'Measured encapsulation %',0,100));
  const mean=Y.reduce((a,b)=>a+b,0)/Y.length;
  const spread=Math.max(3,Math.sqrt(Y.reduce((a,b)=>a+(b-mean)**2,0)/Y.length));
  const y=Y.map(v=>(v-mean)/spread);
  const covariance=X.map((row,i)=>X.map((other,j)=>kernel(row,other)+(i===j?0.05:0)));
  const L=chol(covariance),alpha=solve(L,y);
  const best=Math.max(...y);
  const pegConstraint=Number(inputs.ligandPercent||0);
  const baselinePhos=Number(inputs.phospholipid),baselineSterol=Number(inputs.cholesterol);
  const sort=inputs.sortClass==='none'?0:Number(inputs.sort);
  const groups=Number(inputs.groupsPerLipid);
  const ntMW=Number(inputs.ntMW),rnaUg=Number(inputs.rnaUg);
  if(!(groups>0&&ntMW>0&&rnaUg>0))throw Error('Valid RNA mass, nucleotide MW, and ionizable groups are required.');
  if(!(baselinePhos+baselineSterol>0))throw Error('Set positive phospholipid and/or sterol percentage before optimizing.');
  const candidates=[];
  for(let i=0;i<=10;i++)for(let j=0;j<=8;j++)for(let k=0;k<=8;k++){
   const p={ionizable:ranges[0].min+(ranges[0].max-ranges[0].min)*i/10,
     peg:ranges[1].min+(ranges[1].max-ranges[1].min)*j/8,
     np:ranges[2].min+(ranges[2].max-ranges[2].min)*k/8};
   if(p.peg<pegConstraint||p.ionizable+p.peg+sort>=100)continue;
   const z=normalize(p);
   const nearest=Math.min(...X.map(v=>Math.sqrt(v.reduce((t,val,n)=>t+(val-z[n])**2,0))));
   if(nearest<0.075)continue;
   const residual=100-p.ionizable-p.peg-sort;
   const phos=residual*baselinePhos/(baselinePhos+baselineSterol);
   const sterol=residual-phos;
   const totalLipidNmol=100*p.np*(rnaUg*1000/ntMW)/(p.ionizable*groups);
   if(!Number.isFinite(totalLipidNmol)||totalLipidNmol<=0||totalLipidNmol>1e12)continue;
   const proposed={...inputs,ionizable:p.ionizable,peg:p.peg,phospholipid:phos,cholesterol:sterol,totalLipidNmol};
   let output;try{output=engine.calculate(proposed)}catch{continue}
   if(Math.abs(output.nominalNP-p.np)>0.002)continue;
   const kv=X.map(v=>kernel(v,z)),mu=dot(kv,alpha),solved=solve(L,kv);
   const variance=Math.max(0.000001,1-dot(kv,solved));
   const sigma=Math.sqrt(variance);
   const delta=mu-best-0.01;
   const zscore=delta/sigma;
   const ei=Math.max(0,delta*cdf(zscore)+sigma*phi(zscore));
   candidates.push({inputs:proposed,ionizable:p.ionizable,peg:p.peg,np:p.np,
     predictedMean:mean+spread*mu,uncertainty:spread*sigma,acquisitionEI:spread*ei,
     nearestNormalizedDistance:nearest,output});
  }
  if(!candidates.length)throw Error('No feasible untested candidates remain in the observed variable ranges and current formulation constraints.');
  candidates.sort((a,b)=>b.acquisitionEI-a.acquisitionEI);
  const chosen=[];
  for(const c of candidates){
   const z=normalize(c);
   if(chosen.some(d=>Math.sqrt(normalize(d).reduce((sum,v,i)=>sum+(v-z[i])**2,0))<0.15))continue;
   chosen.push(c);
   if(chosen.length>=Math.max(1,Math.min(5,maxSuggestions)))break;
  }
  if(!chosen.length)throw Error('No sufficiently distinct feasible candidates found.');
  return {model:'Gaussian process regression, RBF kernel (lengthscale 0.4) + 0.05 normalized noise, expected improvement',
   observations:rows.length,objective:'Maximize measured encapsulation (%)',
   selected:chosen,bestObserved:Math.max(...Y),
   ranges:Object.fromEntries(FACTORS.map((k,i)=>[k,ranges[i]])),
   limitations:'Exploratory next-experiment proposals trained only on user measurements. No clinical, GMP, targeting, efficacy or global optimum claim. Validate on independent batches and replicate experiments.'};
 }
 return {parseCSV,propose};
});
