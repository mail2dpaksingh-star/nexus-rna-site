/* Reverse nominal N:P design mathematics, not formulation optimization.
   No biological potency, size, biodistribution or effective charge prediction. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.NexusLNPReverse=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const EPS=1e-8;
 const finite=(v,label,min=0,max=Infinity)=>{
   if(v===''||v===null||v===undefined||!Number.isFinite(Number(v)))throw Error(label+' requires a finite number.');
   const x=Number(v);if(x<min||x>max)throw Error(label+' must be between '+min+' and '+max+'.');
   return x;
 };
 function design(inputs,goal,mode,engine){
   if(!engine||typeof engine.calculate!=='function')throw Error('Formulation calculation engine is not ready.');
   const target=finite(goal,'Target N:P',0.0001,1000);
   if(!['lipidAmount','ionizableFraction','rnaAmount'].includes(mode))throw Error('Choose a supported reverse calculation mode.');
   const baseline=engine.calculate(inputs); // validate all existing constraints first
   const ion=finite(inputs.ionizable,'Ionizable lipid mol%',0,100);
   const groups=finite(inputs.groupsPerLipid,'Ionizable groups per lipid',0,10);
   const lipidNmol=finite(inputs.totalLipidNmol,'Total lipid amount',0.000001,1e12);
   const rnaUg=finite(inputs.rnaUg,'RNA mass',0.000001,1e12);
   const ntMW=finite(inputs.ntMW,'RNA nucleotide MW',200,500);
   const phosphateNmol=rnaUg*1000/ntMW;
   const proposed={...inputs};
   const adjustments=[];
   let explanation='',method='';
   if(mode==='lipidAmount'){
     if(ion<=0||groups<=0)throw Error('Cannot achieve a positive N:P by increasing total lipid while ionizable lipid mol% or protonatable groups per lipid are zero.');
     const needed=target*phosphateNmol*100/(ion*groups);
     finite(needed,'Required total lipid nmol',0.000001,1e12);
     proposed.totalLipidNmol=needed;
     adjustments.push({field:'totalLipidNmol',label:'Total lipid amount (nmol)',before:lipidNmol,after:needed});
     explanation='Preserves all lipid molar percentages and RNA mass, changing only total lipid input and therefore calculated lipid masses. Mixing flow rates remain as entered.';
     method='Preserve composition; solve total lipid nmol';
   }else if(mode==='ionizableFraction'){
     if(groups<=0)throw Error('Ionizable groups per lipid must be positive to adjust N:P through composition.');
     const required=100*target*phosphateNmol/(lipidNmol*groups);
     const peg=finite(inputs.peg,'PEG-lipid mol%',0,100);
     const sort=inputs.sortClass==='none'?0:finite(inputs.sort,'SORT lipid mol%',0,100);
     const residual=100-required-peg-sort;
     if(required>100-peg-sort+EPS||residual< -EPS){
       const ceiling=lipidNmol*(100-peg-sort)/100*groups/phosphateNmol;
       throw Error('N:P '+target+' is not feasible at the fixed lipid amount with PEG ('+peg+'%) and SORT ('+sort+'%) held constant. It requires '+required.toFixed(2)+'% ionizable lipid; maximum nominal N:P is '+ceiling.toFixed(2)+'. Choose “Change total lipid amount” or “Change RNA mass” instead.');
     }
     if(required<0)throw Error('Negative ionizable fraction is not feasible.');
     const phospho=finite(inputs.phospholipid,'Phospholipid mol%',0,100);
     const sterol=finite(inputs.cholesterol,'Sterol mol%',0,100);
     if(phospho+sterol<=EPS&&residual>EPS)throw Error('Cannot proportionally redistribute phospholipid and sterol: both original fractions are zero.');
     // Keep PEG and SORT fixed, redistribute remaining phospholipid and sterol by their original relative share.
     const fraction=(phospho+sterol)>EPS?phospho/(phospho+sterol):0;
     const nextPhospho=Math.max(0,residual)*fraction;
     const nextSterol=Math.max(0,residual)-nextPhospho;
     proposed.ionizable=required;proposed.phospholipid=nextPhospho;proposed.cholesterol=nextSterol;
     for(const [field,label,before,after] of [
       ['ionizable','Ionizable lipid (mol%)',ion,required],
       ['phospholipid','Phospholipid (mol%)',phospho,nextPhospho],
       ['cholesterol','Sterol (mol%)',sterol,nextSterol],
     ])adjustments.push({field,label,before,after});
     explanation='Keeps total lipid nmol, RNA mass, PEG-lipid mol%, and optional SORT mol% fixed. Redistributes phospholipid and sterol proportionally. This is an arithmetic candidate, not a prediction of the best or most stable formulation.';
     method='Preserve total lipid amount; solve composition';
   }else{
     if(ion<=0||groups<=0)throw Error('Cannot achieve positive N:P by changing RNA mass when ionizable lipid fraction or groups per lipid are zero.');
     const needed=lipidNmol*ion/100*groups*ntMW/(target*1000);
     finite(needed,'Required RNA mass in µg',0.000001,1e12);
     proposed.rnaUg=needed;
     adjustments.push({field:'rnaUg',label:'RNA mass (µg)',before:rnaUg,after:needed});
     explanation='Preserves lipid quantities and molar composition, changing only RNA mass. Actual encapsulation efficiency and biological performance must be experimentally measured.';
     method='Preserve lipid quantity and composition; solve RNA mass';
   }
   const calculated=engine.calculate(proposed);
   if(Math.abs(calculated.nominalNP-target)>Math.max(0.0002,target*1e-5))
     throw Error('Reverse calculation did not reproduce the requested N:P within numerical tolerance.');
   return {
     schema:'lnp-reverse-np-v1',targetNP:target,mode,method,
     baselineNP:baseline.nominalNP,predictedNP:calculated.nominalNP,
     phosphateNmol,adjustments,inputs:proposed,output:calculated,
     explanation,scientificBoundary:'Nominal N:P is a stoichiometric input ratio, not effective charge or an optimization of lipid chemistry, delivery, potency, particle size, or safety.'
   };
 }
 return {design};
});
