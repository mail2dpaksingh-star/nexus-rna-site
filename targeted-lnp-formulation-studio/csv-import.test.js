'use strict';
const assert=require('node:assert/strict');
const uploader=require('./csv-import.js');
const basic=require('./bayesian.js');
const multi=require('./multi-bayesian.js');
const a='ionizable,peg,np,encapsulation\n'+
 Array.from({length:8},(_,i)=>[38+i*3,1+i*.15,4+i*.5,70+i*2].join(',')).join('\n');
const b='ionizable,peg,np,encapsulation,pdi,size,expression,viability\n'+
 Array.from({length:8},(_,i)=>[38+i*3,1+i*.15,4+i*.5,70+i*2,.25-i*.01,120-i*3,100+i*20,95-i].join(',')).join('\n');
assert.equal(basic.parseCSV(uploader.normalizeCSV('\uFEFF'+a.replaceAll('\n','\r\n'),'single')).length,8);
assert.equal(multi.parseCSV(uploader.normalizeCSV('\uFEFF'+b.replaceAll('\n','\r\n'),'multi')).length,8);
assert.throws(()=>uploader.normalizeCSV(a,'multi'),/header/);
assert.throws(()=>uploader.normalizeCSV(b,'single'),/header/);
assert.throws(()=>uploader.normalizeCSV('', 'single'),/empty/);
assert.throws(()=>uploader.normalizeCSV(a+'\n'+Array.from({length:95},(_,i)=>[50+i/10,1,6,80].join(',')).join('\n'),'single'),/100/);
async function main(){
 const file=(name,raw,size)=>({name,size:size??raw.length,text:async()=>raw});
 const parsed=await uploader.readFile(file('experiment.csv',a),'single');
 assert.equal(basic.parseCSV(parsed).length,8);
 await assert.rejects(uploader.readFile(file('experiment.xlsx',a),'single'),/\.csv/);
 await assert.rejects(uploader.readFile(file('huge.csv',a,uploader.MAX_BYTES+1),'single'),/256 KB/);
 await assert.rejects(uploader.readFile(file('wrong.csv',b),'single'),/header/);
 console.log('Local CSV import tests passed (BOM, CRLF, file type/size, mismatched data).');
}
main().catch(e=>{console.error(e);process.exitCode=1});
