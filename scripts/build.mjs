import {build} from 'esbuild';
import {mkdir,rm,copyFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),dist=resolve(root,'dist');
await rm(dist,{recursive:true,force:true});await mkdir(dist+'/viewer',{recursive:true});await mkdir(dist+'/admin',{recursive:true});
for(const [source,target]of [['viewer/index.html','index.html'],['instructions.html','instructions.html'],['viewer/style.css','viewer/style.css'],['viewer/site.css','viewer/site.css'],['admin/index.html','admin/index.html']])await copyFile(root+'/'+source,dist+'/'+target);
for(const [source,target]of [['viewer/app.mjs','viewer/app.js'],['admin/admin.js','admin/admin.js']])await build({entryPoints:[root+'/'+source],bundle:true,format:'iife',platform:'browser',target:'es2022',minify:true,outfile:dist+'/'+target});
console.log('Built Battle Code viewer, instructions and administration');

// Production uses this private compiler bundle; no npm install or fork build scripts run on the server.
await mkdir(dist+'/server',{recursive:true});
await build({entryPoints:[root+'/server/compile-strategy.mjs'],bundle:true,format:'cjs',platform:'node',target:'node20',minify:true,outfile:dist+'/server/compile-strategy.cjs'});
for(const file of await readdir(root+'/node_modules/typescript/lib'))if(file.endsWith('.d.ts'))await copyFile(root+'/node_modules/typescript/lib/'+file,dist+'/server/'+file);

for(const file of ['LICENSE.txt','ThirdPartyNoticeText.txt'])await copyFile(root+'/node_modules/typescript/'+file,dist+'/server/'+file);
