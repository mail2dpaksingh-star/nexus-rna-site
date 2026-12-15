/* Local-only CSV file import for the two Bayesian research panels.
   Never sends raw measurements to a server. */
(function(root,factory){
 const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;
 root.LNPCSVImport=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const MAX_BYTES=256*1024;
 const headers={
   single:'ionizable,peg,np,encapsulation',
   multi:'ionizable,peg,np,encapsulation,pdi,size,expression,viability'
 };
 function normalizeCSV(source,kind){
   if(!headers[kind])throw Error('Unsupported experimental dataset type.');
   if(typeof source!=='string')throw Error('CSV content must be text.');
   let text=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
   if(!text)throw Error('The selected CSV file is empty.');
   const lines=text.split('\n').filter(row=>row.trim().length);
   if(lines.length>101)throw Error('This browser tool accepts up to 100 experimental rows.');
   if(lines.length<9)throw Error('At least eight measured experiments are required.');
   const actual=lines[0].toLowerCase().replace(/\s/g,'');
   if(actual!==headers[kind])throw Error('Incorrect CSV header. Expected: '+headers[kind]);
   if(lines.some(row=>row.includes('\0')))throw Error('This appears to be a binary file, not a CSV.');
   return lines.join('\n');
 }
 async function readFile(file,kind){
   if(!file)throw Error('Choose a CSV file from your device.');
   if(typeof file.size!=='number'||file.size>MAX_BYTES)throw Error('Choose a CSV file smaller than 256 KB.');
   if(!/\.csv$/i.test(file.name||''))throw Error('Select a .csv file, not an Excel .xlsx workbook.');
   if(typeof file.text!=='function')throw Error('This browser cannot read the selected file.');
   const raw=await file.text();
   return normalizeCSV(raw,kind);
 }
 return {normalizeCSV,readFile,headers,MAX_BYTES};
});
