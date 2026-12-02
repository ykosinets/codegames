import {readFile,readdir} from 'node:fs/promises';
import {Script} from 'node:vm';
import assert from 'node:assert/strict';
for(const file of ['dist/admin/arcade.html',...(await readdir('dist/admin/demos')).map(name=>'dist/admin/demos/'+name)]){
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

new Script(await readFile('dist/viewer/app.js','utf8'),{filename:'viewer/app.js'});
const viewer=await readFile('dist/index.html','utf8');
assert.ok(!viewer.includes('textarea')&&!viewer.includes('Build the roster'));

for(const folder of ['multiplayer','fighting'])new Script(await readFile('dist/admin/worker-'+folder+'.js','utf8'));

new Script(await readFile('dist/admin/admin.js','utf8'),{filename:'admin/admin.js'});

for(const file of ['dist/admin/event.js','dist/event/practice.js','dist/event/worker.js'])new Script(await readFile(file,'utf8'),{filename:file});
