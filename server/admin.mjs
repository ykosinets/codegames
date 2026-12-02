import {createEventManager} from './event.mjs';
import {latestSeries} from './public-series.mjs';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {loadSettings,saveSettings} from './settings.mjs';
import {readReplay} from '../multiplayer/engines.mjs';
import {importReplay} from '../fighting/engine.mjs';
const root=resolve(import.meta.dirname,'..');
const revision=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const replayPattern=/^\/runs\/(\d{8}T\d{4}Z)\/(capture|tanks|snake|fight)\/match-\d+\.json$/;
function playback(loaded,{considerComplexity=true}={}){
 const frames=loaded.frames.map(frame=>{const {decisions,events,errors,...visible}=frame;return {...visible,players:visible.players.map(({analysis,...player})=>player)};});
 return {kind:loaded.kind,frames,rules:{considerComplexity:considerComplexity&&loaded.game.considerComplexity!==false}};
}
export function createAdminServer(config,auth){
 const event=createEventManager(config),token=randomBytes(32).toString('hex');let writing=false,loading=false;const cache=new Map();
 const publicRoot=join(config.stateDirectory,'published');
 async function index(){try{return JSON.parse(await readFile(join(publicRoot,'index.json'),'utf8'));}catch(e){if(e.code==='ENOENT')return {runs:[]};throw e;}}
 async function replay(file){
  if(!replayPattern.test(file))throw new Error('Invalid replay path');
  const path=join(publicRoot,file.slice(1)),info=await stat(path);if(info.size>15*1024*1024)throw new Error('Replay exceeds 15 MB');
  const key=file+':'+info.mtimeMs;if(cache.has(key))return cache.get(key);
  if(loading)throw new Error('A replay is loading. Try again shortly.');loading=true;
  try{const data=JSON.parse(await readFile(path,'utf8')),loaded=data.format==='codegames-fighting-replay'?importReplay(data):readReplay(data);const value={...loaded,kind:file.split('/')[3]};cache.clear();cache.set(key,value);return value;}finally{loading=false;}
 }
 const server=createServer(async(req,res)=>{
  const send=(status,value,type='application/json')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':(req.url.startsWith('/admin/worker-')||req.url.startsWith('/event/worker.js'))?"default-src 'none'; script-src 'unsafe-eval'; connect-src 'none'; worker-src 'none'":(req.url.startsWith('/admin/arcade.html')||req.url.startsWith('/admin/demos/'))?"default-src 'self'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data: blob:; worker-src 'self' blob:; frame-src 'self' about: blob:; object-src 'none'; base-uri 'self'":"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"});res.end(type==='application/json'?JSON.stringify(value):value);};
  try{
   const url=new URL(req.url,'http://localhost');
   const publicAssets={'/event/':['dist/event/index.html','text/html'],'/event/projector.html':['dist/event/projector.html','text/html'],'/event/practice.js':['dist/event/practice.js','text/javascript'],'/event/style.css':['dist/event/style.css','text/css'],'/event/worker.js':['dist/event/worker.js','text/javascript'],'/event/instructions.html':['dist/event/instructions.html','text/html']};
   if(req.method==='GET'&&publicAssets[url.pathname]){const [file,type]=publicAssets[url.pathname];return send(200,await readFile(join(root,file)),type);}
   if(url.pathname==='/viewer/api/event'&&req.method==='GET')return send(200,(await event.state()).summary);
   if(url.pathname==='/viewer/api/event/replay'&&req.method==='GET'){const replay=await event.replay(url.searchParams.get('event'),url.searchParams.get('round'),url.searchParams.get('battle'));const loaded=readReplay(replay);return send(200,playback({...loaded,kind:'tanks'},{considerComplexity:false}));}
   if(url.pathname==='/viewer/api/latest'&&req.method==='GET'){
    if(url.searchParams.has('replay'))return send(403,{error:'Battle history is available in the admin panel'});
    const series=latestSeries(await index());
    if(!series)return send(url.searchParams.has('battle')?404:200,{frames:[],message:'The next battle will appear here after the scheduled run.'});
    if(url.searchParams.has('series')&&url.searchParams.get('series')!==series.id)return send(409,{error:'A new series is available. Reload the battle list.'});
    const selected=url.searchParams.get('battle')??String(series.battles.length-1);
    if(!/^(0|[1-9]\d*)$/.test(selected)||!series.battles[Number(selected)]||url.searchParams.has('battle')&&!url.searchParams.has('series'))return send(400,{error:'Choose a battle from the latest series'});
    const battle=series.battles[Number(selected)];
    return send(200,{...playback(await replay(battle.file),await loadSettings(config)),series:{id:series.id,selectedBattle:selected,showSelector:series.showSelector,battles:series.battles.map(({id,label})=>({id,label}))}});
   }
   if(!url.pathname.startsWith('/admin/')&&!url.pathname.startsWith('/runs/'))return send(404,{error:'Not found'});
   let authorized=false;
   if(req.headers.authorization?.startsWith('Basic ')){
    const raw=Buffer.from(req.headers.authorization.slice(6),'base64').toString(),colon=raw.indexOf(':');
    if(colon>=0&&raw.slice(0,colon)===auth.username&&raw.length<1024){const actual=scryptSync(raw.slice(colon+1),auth.salt,32),expected=Buffer.from(auth.hash,'hex');authorized=expected.length===actual.length&&timingSafeEqual(actual,expected);}
   }
   if(!authorized){res.setHeader('WWW-Authenticate','Basic realm="CodeGames admin", charset="UTF-8"');return send(401,{error:'Administrator sign-in required'});}
   if(url.pathname.startsWith('/runs/')&&req.method==='GET'){
    if(url.pathname==='/runs/index.json')return send(200,await index());
    if(!replayPattern.test(url.pathname))return send(404,{error:'Not found'});
    const path=join(publicRoot,url.pathname.slice(1));if((await stat(path)).size>15*1024*1024)throw new Error('Replay exceeds 15 MB');
    return send(200,JSON.parse(await readFile(path,'utf8')));
   }
   if(url.pathname==='/admin/api/event'&&req.method==='GET')return send(200,{...(await event.state()),csrf:token});
   if(url.pathname.startsWith('/admin/api/event/')&&req.method==='POST'){
    if(req.headers.origin!==auth.origin||req.headers['x-csrf-token']!==token)return send(403,{error:'Reload the event page before saving'});
    let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>2*1024*1024)return send(413,{error:'Event exceeds 2 MB'});}
    const payload=JSON.parse(body),action=url.pathname.slice('/admin/api/event/'.length);
    if(action==='check')return send(200,await event.check(payload.revision));
    if(action==='save')return send(200,await event.save(payload.event,payload.revision));
    if(action==='new')return send(200,await event.fresh(payload.event,payload.revision));
    if(action==='run')return send(202,await event.requestStart(payload.revision));
    if(action==='cancel')return send(200,await event.cancel());
    if(action==='countdown')return send(200,await event.countdown(payload.revision,true));
    if(action==='pause')return send(200,await event.countdown(payload.revision,false));
    return send(404,{error:'Unknown event action'});
   }
   if(url.pathname==='/admin/api/status'&&req.method==='GET'){
    const settings=await loadSettings(config);return send(200,{settings,revision:revision(settings),csrf:token,index:await index()});
   }
   if(url.pathname==='/admin/api/settings'&&req.method==='POST'){
    if(req.headers.origin!==auth.origin||req.headers['x-csrf-token']!==token)return send(403,{error:'Reload the admin page before saving'});
    if(writing)return send(409,{error:'Settings are being updated'});writing=true;
    try{
     let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>4096)return send(413,{error:'Request too large'});}
     const payload=JSON.parse(body),current=await loadSettings(config);
     if(payload.revision!==revision(current))return send(409,{error:'Settings changed. Reload before saving.'});
     const settings=await saveSettings(config,payload.settings);return send(200,{settings,revision:revision(settings)});
    }finally{writing=false;}
   }
   if(url.pathname==='/admin/api/replay'&&req.method==='GET')return send(200,playback(await replay(url.searchParams.get('replay')),await loadSettings(config)));
   if(url.pathname==='/admin/api/log'&&req.method==='GET'){
    const loaded=await replay(url.searchParams.get('replay'));
    return send(200,{kind:loaded.kind,names:loaded.game.names,reason:loaded.game.reason,errors:loaded.game.errors||[],turns:loaded.frames.map(frame=>({tick:frame.tick,events:frame.events||[]}))});
   }
   if(req.method!=='GET')return send(405,{error:'Method not allowed'});
   const assets={'/admin/event.html':['dist/admin/event.html','text/html'],'/admin/event.js':['dist/admin/event.js','text/javascript'],'/admin/watch.html':['dist/index.html','text/html'],'/admin/viewer/app.js':['dist/viewer/app.js','text/javascript'],'/admin/viewer/style.css':['dist/viewer/style.css','text/css'],'/admin/worker-multiplayer.js':['dist/admin/worker-multiplayer.js','text/javascript'],'/admin/worker-fighting.js':['dist/admin/worker-fighting.js','text/javascript'],'/admin/':['admin/index.html','text/html'],'/admin/index.html':['admin/index.html','text/html'],'/admin/admin.js':['dist/admin/admin.js','text/javascript'],'/admin/style.css':['viewer/style.css','text/css'],'/admin/arcade.html':['dist/admin/arcade.html','text/html']};
   let asset=assets[url.pathname];
   if(/^\/admin\/demos\/[a-z-]+-demo\.html$/.test(url.pathname))asset=['dist'+url.pathname,'text/html'];
   if(!asset)return send(404,{error:'Not found'});
   return send(200,await readFile(join(root,asset[0])),asset[1]);
  }catch(error){if(error.code==='ENOENT')return send(404,{error:'No recorded battle yet'});console.error(error.message);send(error.status||400,{error:error.code?'Unable to read battle data':error.message});}
 });
 server.on('close',()=>event.close());return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const config=JSON.parse(await readFile(process.env.CODEGAMES_CONFIG||'/etc/codegames/config.json','utf8'));
 const auth=JSON.parse(await readFile(process.env.CODEGAMES_ADMIN_AUTH||'/etc/codegames/admin-auth.json','utf8'));
 createAdminServer(config,auth).listen(Number(process.env.PORT||4190),'127.0.0.1',()=>console.log('CodeGames admin listening on loopback'));
}
