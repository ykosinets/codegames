import {readFile,readdir} from 'node:fs/promises';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
for(const file of ['dist/index.html',...(await readdir('dist/demos')).map(name=>'dist/demos/'+name)]){
 const html=await readFile(file,'utf8');
 const scripts=[...html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)];
 assert.ok(scripts.length>0,file+' has no inline scripts');
 for(const [,attributes,source]of scripts){
  if(attributes.includes('application/json'))JSON.parse(source);
  else new Script(source,{filename:file});
 }
 assert.ok(!html.includes('<script type="module" src="app.mjs">'),file+' contains an unresolved source entry');
}
console.log('Validated every standalone script and embedded arcade script');
