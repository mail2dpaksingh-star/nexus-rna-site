/* Multi-objective Bayesian experimental design (five independent GPs and
   constrained expected improvement). All inputs MUST be actual measurements.
   Research planning only: no synthetic assay results or clinical claims. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 root.LNPMultiBayes=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const FACTORS=['ionizable','peg','np'];
 const METRICS=['encapsulation','pdi','size','expression','viability'];
 const SPEC={
   encapsulation:{min:0,max:100,label:'Encapsulation efficiency (%)'},
   pdi:{min:0,max:1,label:'PDI'},
   size:{min:1,max:2000,label:'Particle diameter (nm)'},
   expression:{min:0,max:1e12,label:'Cellular expression (normalized assay units)'},
   viability:{min:0,max:100,label:'Viability (%)'}
 };
 function num(x,label,lo=-Infinity,hi=Infinity){
   if(x===''||x===undefined||x===null||!Number.isFinite(Number(x)))
     throw Error(label+' must contain a finite measured number.');
   const v=Number(x);
   if(v<lo||v>hi)throw Error(label+' must be between '+lo+' and '+hi+'.');
   return v;
 }
 function parseCSV(raw){
   if(!raw||!raw.trim())throw Error('Supply actual experimental measurements. No example data are automatically used.');
   const lines=raw.trim().split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
   if(lines.length<9||lines.length>101)throw Error('Supply 8–100 measured formulation rows plus the header.');
   const expected=FACTORS.concat(METRICS);
   const actual=lines.shift().toLowerCase().replace(/\s/g,'').split(',');
   if(actual.join(',')!==expected.join(','))throw Error('CSV header must be: '+expected.join(','));
   const data=[],seen=new Set();
   lines.forEach((line,i)=>{
     const values=line.split(',');
     if(values.length!==expected.length)throw Error('CSV row '+(i+2)+' must contain exactly eight values.');
     const row={};
     for(let k=0;k<expected.length;k++){
       const name=expected[k];
       const spec=SPEC[name];
       row[name]=num(values[k].trim(),name, spec?spec.min:name==='np'?0.01:0, spec?spec.max:100);
     }
     if(row.ionizable+row.peg>=100)throw Error('Lipid molar fractions exceed 100% in row '+(i+2)+'.');
     const key=FACTORS.map(k=>row[k]).join('|');
     if(seen.has(key))throw Error('Duplicate design at row '+(i+2)+'. Average true replicates with documented methods before analysis.');
     seen.add(key);data.push(row);
   });
   for(const k of FACTORS){
     const min=Math.min(...data.map(r=>r[k])),max=Math.max(...data.map(r=>r[k]));
     if(max-min<0.0001)throw Error('The measured experimental designs must vary '+k+'.');
   }
   return data;
 }
 function chol(a){
   const n=a.length,L=Array.from({length:n},()=>new Float64Array(n));
   for(let i=0;i<n;i++)for(let j=0;j<=i;j++){
     let value=a[i][j];for(let k=0;k<j;k++)value-=L[i][k]*L[j][k];
     if(i===j){if(value<=1e-12)throw Error('GP covariance matrix is unstable; verify independent experimental designs.');L[i][j]=Math.sqrt(value);}
     else L[i][j]=value/L[j][j];
   }
   return L;
 }
 function solve(L,b){
   const n=b.length,y=new Float64Array(n),x=new Float64Array(n);
   for(let i=0;i<n;i++){let z=b[i];for(let j=0;j<i;j++)z-=L[i][j]*y[j];y[i]=z/L[i][i]}
   for(let i=n-1;i>=0;i--){let z=y[i];for(let j=i+1;j<n;j++)z-=L[j][i]*x[j];x[i]=z/L[i][i]}
   return x;
 }
 function dot(a,b){let z=0;for(let i=0;i<a.length;i++)z+=a[i]*b[i];return z}
 function kernel(a,b){
   let sum=0;for(let i=0;i<3;i++)sum+=Math.pow((a[i]-b[i])/0.4,2);
   return Math.exp(-0.5*sum);
 }
 function phi(z){return Math.exp(-z*z/2)/Math.sqrt(2*Math.PI)}
 function cdf(z){
   const x=Math.abs(z)/Math.sqrt(2),t=1/(1+0.3275911*x);
   const erf=1-(((((1.061405429*t-1.453152027)*t)+1.421413741)*t-0.284496736)*t+0.254829592)*t*Math.exp(-x*x);
   return 0.5*(1+(z>=0?erf:-erf));
 }
 function fit(rows){
   const ranges=FACTORS.map(k=>({min:Math.min(...rows.map(r=>r[k])),max:Math.max(...rows.map(r=>r[k]))}));
   const normalize=p=>FACTORS.map((k,i)=>(p[k]-ranges[i].min)/(ranges[i].max-ranges[i].min));
   const X=rows.map(normalize);
   const K=X.map((x,i)=>X.map((y,j)=>kernel(x,y)+(i===j?0.05:0)));
   const L=chol(K);
   const models={};
   for(const metric of METRICS){
     const values=rows.map(r=>r[metric]),mean=values.reduce((a,b)=>a+b,0)/values.length;
     const sd=Math.max(metric==='pdi'?0.02:metric==='size'?5:metric==='expression'?1e-6:2,
       Math.sqrt(values.reduce((a,b)=>a+(b-mean)**2,0)/values.length));
     models[metric]={mean,sd,alpha:solve(L,values.map(v=>(v-mean)/sd))};
   }
   function predict(p){
     const x=normalize(p),kv=X.map(v=>kernel(v,x)),v=solve(L,kv);
     const uncertainty=Math.sqrt(Math.max(1e-8,1-dot(kv,v)));
     const out={};
     for(const key of METRICS){
       const m=models[key];
       out[key]={mean:m.mean+m.sd*dot(kv,m.alpha),sd:m.sd*uncertainty};
     }
     return out;
   }
   return {predict,normalize,X,ranges};
 }
 function settings(input){
   const weights={
     encapsulation:num(input.weights?.encapsulation??1,'Encapsulation weight',0,100),
     expression:num(input.weights?.expression??1,'Expression weight',0,100)
   };
   if(weights.encapsulation+weights.expression<=0)throw Error('Choose a positive weight for encapsulation and/or expression.');
   const bounds={
     pdiMax:num(input.bounds?.pdiMax??0.3,'PDI upper bound',0.01,1),
     sizeMin:num(input.bounds?.sizeMin??50,'Particle-size minimum',1,2000),
     sizeMax:num(input.bounds?.sizeMax??200,'Particle-size maximum',1,2000),
     viabilityMin:num(input.bounds?.viabilityMin??80,'Minimum viability',0,100)
   };
   if(bounds.sizeMin>=bounds.sizeMax)throw Error('Minimum particle size must be lower than maximum particle size.');
   return {weights,bounds};
 }
 function pareto(rows,bounds){
   const filtered=rows.filter(r=>r.pdi<=bounds.pdiMax&&r.size>=bounds.sizeMin&&r.size<=bounds.sizeMax&&r.viability>=bounds.viabilityMin);
   return filtered.filter((a,i)=>!filtered.some((b,j)=>j!==i&&b.encapsulation>=a.encapsulation&&b.expression>=a.expression&&(b.encapsulation>a.encapsulation||b.expression>a.expression)));
 }
 function propose(rows,base,engine,userSettings={}){
   if(!Array.isArray(rows)||rows.length<8||rows.length>100)throw Error('The model requires 8–100 measured formulations.');
   const {weights,bounds}=settings(userSettings);
   const gp=fit(rows);
   const observed=pareto(rows,bounds);
   // Both objectives are normalized by OBSERVED experimental ranges, not synthetic labels.
   const capRange=Math.max(5,Math.max(...rows.map(r=>r.encapsulation))-Math.min(...rows.map(r=>r.encapsulation)));
   const exprRange=Math.max(1e-6,Math.max(...rows.map(r=>r.expression))-Math.min(...rows.map(r=>r.expression)));
   const wsum=weights.encapsulation+weights.expression;
   const effective={encapsulation:weights.encapsulation/wsum,expression:weights.expression/wsum};
   const utility=r=>effective.encapsulation*(r.encapsulation/capRange)+effective.expression*(r.expression/exprRange);
   const bestUtility=(observed.length?Math.max(...observed.map(utility)):-Infinity);
   const phos=num(base.phospholipid,'Phospholipid fraction',0,100),sterol=num(base.cholesterol,'Sterol fraction',0,100);
   const sort=base.sortClass==='none'?0:num(base.sort,'SORT mol%',0,100);
   const groups=num(base.groupsPerLipid,'Ionizable groups per lipid',0,10);
   const rna=num(base.rnaUg,'RNA mass',0.000001,1e12);
   const ntMW=num(base.ntMW,'RNA nucleotide mass',200,500);
   const ligand=num(base.ligandPercent||0,'Ligand lipid fraction',0,100);
   if(groups<=0||phos+sterol<=0)throw Error('Enter positive ionizable groups and phospholipid/sterol quantities before optimization.');
   const candidates=[];
   // Restrict search to observed design ranges rather than making unsupported
   // extrapolations. The grid is deterministic for reproducibility on iPhone.
   for(let i=0;i<=12;i++)for(let j=0;j<=8;j++)for(let k=0;k<=8;k++){
     const p={
       ionizable:gp.ranges[0].min+(gp.ranges[0].max-gp.ranges[0].min)*i/12,
       peg:gp.ranges[1].min+(gp.ranges[1].max-gp.ranges[1].min)*j/8,
       np:gp.ranges[2].min+(gp.ranges[2].max-gp.ranges[2].min)*k/8
     };
     if(p.ionizable<=0||p.peg<ligand||p.ionizable+p.peg+sort>=100)continue;
     const n=gp.normalize(p);
     const distance=Math.min(...gp.X.map(z=>Math.sqrt(z.reduce((acc,t,u)=>acc+(t-n[u])**2,0))));
     if(distance<0.07)continue;
     const rest=100-p.ionizable-p.peg-sort,phospholipid=rest*phos/(phos+sterol);
     const totalLipidNmol=100*p.np*(rna*1000/ntMW)/(p.ionizable*groups);
     if(!Number.isFinite(totalLipidNmol)||totalLipidNmol<=0||totalLipidNmol>1e12)continue;
     const inputs={...base,ionizable:p.ionizable,peg:p.peg,phospholipid,cholesterol:rest-phospholipid,totalLipidNmol};
     let validated;try{validated=engine.calculate(inputs)}catch{continue}
     if(Math.abs(validated.nominalNP-p.np)>0.002)continue;
     const pred=gp.predict(p);
     const f=pred;
     // Explicit probability of satisfying constraints, assuming independent GPs.
     const probability=
       cdf((bounds.pdiMax-f.pdi.mean)/f.pdi.sd)*
       (cdf((bounds.sizeMax-f.size.mean)/f.size.sd)-cdf((bounds.sizeMin-f.size.mean)/f.size.sd))*
       cdf((f.viability.mean-bounds.viabilityMin)/f.viability.sd);
     const utilityMean=effective.encapsulation*(f.encapsulation.mean/capRange)+effective.expression*(f.expression.mean/exprRange);
     const utilitySD=Math.sqrt(Math.pow(effective.encapsulation*f.encapsulation.sd/capRange,2)+Math.pow(effective.expression*f.expression.sd/exprRange,2));
     const benchmark=Number.isFinite(bestUtility)?bestUtility:Math.max(...rows.map(utility));
     const improvement=utilityMean-benchmark-0.01;
     const z=improvement/Math.max(utilitySD,1e-8);
     const ei=Math.max(0,improvement*cdf(z)+utilitySD*phi(z));
     const acquisition=ei*probability;
     if(!Number.isFinite(acquisition)||acquisition<0)continue;
     candidates.push({inputs,design:p,output:validated,predictions:pred,
       probabilityOfConstraints:probability,expectedImprovement:ei,acquisition,
       nearestNormalizedDistance:distance});
   }
   if(!candidates.length)throw Error('No feasible untested candidates in the measured design ranges.');
   candidates.sort((a,b)=>b.acquisition-a.acquisition);
   const selected=[];
   for(const c of candidates){
     const n=gp.normalize(c.design);
     if(selected.some(q=>Math.sqrt(gp.normalize(q.design).reduce((acc,v,i)=>acc+(v-n[i])**2,0))<0.16))continue;
     selected.push(c);if(selected.length===3)break;
   }
   return {schema:'lnp-multiobjective-bayesian-proposal-v1',model:'Five independent RBF Gaussian processes (fixed lengthscale, fixed noise), constrained expected improvement on weighted encapsulation/expression utility',
     observedRows:rows.length,objectives:{maximize:['encapsulation','expression'],constraints:bounds,weights:effective},
     observedPareto:observed.map(r=>({ionizable:r.ionizable,peg:r.peg,np:r.np,encapsulation:r.encapsulation,expression:r.expression,pdi:r.pdi,size:r.size,viability:r.viability})),
     selected,
     ranges:Object.fromEntries(FACTORS.map((x,i)=>[x,gp.ranges[i]])),
     limitations:'Independent GP assumption, fixed hyperparameters, user-selected constraints and small sample sizes limit reliability. A high acquisition score is not proof of optimality, biological targeting or assay reproducibility. Experimental validation is required.'};
 }
 return {parseCSV,settings,pareto,propose};
});
