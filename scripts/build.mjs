import {build} from 'esbuild';
import {mkdir,rm,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),dist=resolve(root,'dist');
await rm(dist,{recursive:true,force:true});await mkdir(dist+'/viewer',{recursive:true});await mkdir(dist+'/admin',{recursive:true});
for(const [source,target]of [['viewer/index.html','index.html'],['instructions.html','instructions.html'],['viewer/style.css','viewer/style.css'],['viewer/site.css','viewer/site.css'],['admin/index.html','admin/index.html']])await copyFile(root+'/'+source,dist+'/'+target);
for(const [source,target]of [['viewer/app.mjs','viewer/app.js'],['admin/admin.js','admin/admin.js']])await build({entryPoints:[root+'/'+source],bundle:true,format:'iife',platform:'browser',target:'es2022',minify:true,outfile:dist+'/'+target});
console.log('Built Battle Code viewer, instructions and administration');
