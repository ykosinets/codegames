import {build} from 'esbuild';
import {readFile,writeFile,mkdir,rm,copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),dist=resolve(root,'dist');
await rm(dist,{recursive:true,force:true});await mkdir(dist+'/admin/demos',{recursive:true});
const profiles=[['doom','Capture Arena','codegames-demo.html','classic'],['tanks','Battle Code','battle-code-demo.html','classic'],['snake','Snake Bomb','snake-bomb-demo.html','classic'],['snake','Snake Circuit','snake-circuit-demo.html','future'],['snake','Watercolor Tails','watercolor-tails-demo.html','watercolor']];
const pages={};
for(const folder of ['multiplayer','fighting']){
 const base=root+'/'+folder,workerFile=folder==='fighting'?'strategy-worker.mjs':'worker.mjs';
 const worker=await readFile(base+'/'+workerFile,'utf8');
 let code=await readFile(base+'/app.mjs','utf8');
 await writeFile(dist+'/admin/worker-'+folder+'.js',worker);
 code='const workerURL="/admin/worker-'+folder+'.js";\n'+code.replace("new Worker('./"+workerFile+"',{type:'module'})",'new Worker(workerURL)');
 const result=await build({stdin:{contents:code,resolveDir:base,sourcefile:'app.mjs'},bundle:true,format:'iife',platform:'browser',target:'es2022',minify:true,write:false,legalComments:'inline'});
 const css=await readFile(base+'/style.css','utf8');
 let html=await readFile(base+'/index.html','utf8');
 html=html.replace("script-src 'self' 'unsafe-eval'","script-src 'self' 'unsafe-inline' 'unsafe-eval'").replace('<link rel="stylesheet" href="style.css">',()=>'<style>'+css+'</style>');
 const js=result.outputFiles[0].text.replaceAll('</script','<\\/script');
 if(folder==='fighting')pages['fight']={title:'CodeFight',filename:'codefight-demo.html',html:html.replace('<script type="module" src="app.mjs"></script>',()=>'<script>'+js+'</script>')};
 else for(const [kind,title,filename,style]of profiles){
  const key=kind==='snake'?(style==='classic'?'snake-bomb':style==='future'?'snake-circuit':'watercolor-tails'):kind;
  pages[key]={title,filename,html:html.replace('<script type="module" src="app.mjs"></script>',()=>`<script>globalThis.CODEGAMES_INITIAL_GAME=${JSON.stringify(kind)};globalThis.CODEGAMES_SNAKE_STYLE=${JSON.stringify(style)};\n`+js+'</script>')};
 }
}
const embedded={};
for(const [key,page]of Object.entries(pages)){
 await writeFile(dist+'/admin/demos/'+page.filename,page.html.replace('href="./"','href="/"'));
 embedded[key]={title:page.title,html:page.html.replace('href="./"','href="/"').replace('</head>','<style>body>header,#helpButton{display:none!important}</style></head>')};
}
const data=JSON.stringify(embedded).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
await writeFile(dist+'/admin/arcade.html',(await readFile(root+'/hub/template.html','utf8')).replace('__GAME_DATA__',()=>data));
await mkdir(dist+'/league',{recursive:true});
await writeFile(dist+'/league/index.html','<!doctype html><meta http-equiv="refresh" content="0;url=/"><a href="/">Battle viewer</a>');
await mkdir(dist+'/viewer',{recursive:true});
for(const file of ['index.html','style.css'])await copyFile(root+'/viewer/'+file,dist+(file==='index.html'?'/index.html':'/viewer/'+file));
await build({entryPoints:[root+'/viewer/app.mjs'],bundle:true,format:'iife',platform:'browser',target:'es2022',minify:true,outfile:dist+'/viewer/app.js'});
await build({entryPoints:[root+'/admin/admin.js'],bundle:true,format:'iife',platform:'browser',target:'es2022',minify:true,outfile:dist+'/admin/admin.js'});
console.log('Built arcade, 6 standalone demos, admin and league viewer');

await mkdir(dist+'/event',{recursive:true});
for(const file of ['index.html','style.css','instructions.html'])await copyFile(root+'/event/'+file,dist+'/event/'+file);
await copyFile(root+'/event/admin.html',dist+'/admin/event.html');
await copyFile(root+'/multiplayer/worker.mjs',dist+'/event/worker.js');
await build({entryPoints:[root+'/event/admin.mjs'],bundle:true,format:'iife',platform:'browser',target:'es2022',minify:true,outfile:dist+'/admin/event.js'});
await build({entryPoints:[root+'/event/practice.mjs'],bundle:true,format:'iife',platform:'browser',target:'es2022',minify:true,outfile:dist+'/event/practice.js'});
const panel='<aside id="eventPanel" class="event-panel" hidden><h1 id="eventTitle">Battle Code Live</h1><div id="eventCountdown" class="event-countdown" role="timer">Timer paused</div><p id="eventMessage" role="status"></p><label>Round<select id="eventRound" aria-label="Select event round"></select></label><h2>Standings</h2><div id="eventStandings"></div><label class="auto-play"><input id="eventAutoPlay" type="checkbox" checked>Auto-play new rounds</label><button id="fullscreen">Fullscreen</button></aside>';
const projector=(await readFile(root+'/viewer/index.html','utf8')).replace('</main>',panel+'</main>').replace('CodeGames · Battle viewer','Battle Code · Projector').replace('href="./viewer/style.css"','href="/viewer/style.css"').replace('src="./viewer/app.js"','src="/viewer/app.js"');
await writeFile(dist+'/event/projector.html',projector);
console.log('Built live event host, team practice, projector and instructions');
