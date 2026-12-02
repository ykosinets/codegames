import {createEventManager} from './event.mjs';
import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
import {readReplay} from '../multiplayer/engines.mjs';
import {importReplay} from '../fighting/engine.mjs';
const root=resolve(import.meta.dirname,'..');
const replayPattern=/^\/runs\/(\d{8}T\d{4}Z)\/(capture|tanks|snake|fight)\/match-\d+\.json$/;
function playback(loaded,settings){
 const frames=loaded.frames.map(({decisions,events,errors,...frame})=>({...frame,players:frame.players.map(({analysis,...player})=>player)}));
 return {kind:loaded.kind||'tanks',frames,rules:{considerComplexity:settings.considerComplexity&&loaded.game.considerComplexity!==false}};
}
export function createAdminServer(config,auth){
 const event=createEventManager(config),token=randomBytes(32).toString('hex');let writing=false;
 const published=join(config.stateDirectory,'published');
 async function index(){try{return JSON.parse(await readFile(join(published,'index.json'),'utf8'));}catch(e){if(e.code==='ENOENT')return {runs:[]};throw e;}}
 async function legacyReplay(file){
  if(!replayPattern.test(file))throw Object.assign(new Error('Invalid replay path'),{status:400});
  const path=join(published,file.slice(1));if((await stat(path)).size>15*1024*1024)throw new Error('Replay exceeds 15 MB');
  const replay=JSON.parse(await readFile(path,'utf8')),loaded=replay.format==='codegames-fighting-replay'?importReplay(replay):readReplay(replay);return {...loaded,kind:file.split('/')[3]};
 }
 const server=createServer(async(req,res)=>{
  const send=(status,value,type='application/json')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'self'"});res.end(type==='application/json'?JSON.stringify(value):value);};
  const redirect=target=>{res.writeHead(301,{Location:target});res.end();};
  try{
   const url=new URL(req.url,'http://localhost');
   if(url.pathname==='/admin'||url.pathname==='/admin/index.html')return redirect('/admin/');
   if(url.pathname==='/event/projector.html')return redirect('/');
   if(url.pathname==='/event/instructions.html')return redirect('/instructions.html');
   const retired=['/event/','/event/index.html','/event/practice.js','/event/worker.js','/event/style.css','/admin/event.html','/admin/event.js','/admin/arcade.html','/admin/watch.html'];
   if(retired.includes(url.pathname)||url.pathname.startsWith('/admin/demos/')||url.pathname.startsWith('/admin/worker-')||url.pathname.startsWith('/admin/viewer/'))return send(404,{error:'Not found'});
   const publicAssets={'/':['dist/index.html','text/html'],'/instructions.html':['dist/instructions.html','text/html'],'/viewer/app.js':['dist/viewer/app.js','text/javascript'],'/viewer/style.css':['dist/viewer/style.css','text/css'],'/viewer/site.css':['dist/viewer/site.css','text/css']};
   if(req.method==='GET'&&publicAssets[url.pathname]){const [file,type]=publicAssets[url.pathname];return send(200,await readFile(join(root,file)),type);}
   if(url.pathname==='/viewer/api/event'&&req.method==='GET')return send(200,(await event.state()).summary);
   if(url.pathname==='/viewer/api/event/replay'&&req.method==='GET'){
    const loaded=readReplay(await event.replay(url.searchParams.get('event'),url.searchParams.get('round'),url.searchParams.get('battle')));
    return send(200,playback(loaded,(await event.state()).settings));
   }
   if(!url.pathname.startsWith('/admin/')&&!url.pathname.startsWith('/runs/'))return send(404,{error:'Not found'});
   let authorized=false;
   if(req.headers.authorization?.startsWith('Basic ')){
    const raw=Buffer.from(req.headers.authorization.slice(6),'base64').toString(),colon=raw.indexOf(':');
    if(colon>=0&&raw.slice(0,colon)===auth.username&&raw.length<1024){const actual=scryptSync(raw.slice(colon+1),auth.salt,32),expected=Buffer.from(auth.hash,'hex');authorized=expected.length===actual.length&&timingSafeEqual(actual,expected);}
   }
   if(!authorized){res.setHeader('WWW-Authenticate','Basic realm="Battle Code admin", charset="UTF-8"');return send(401,{error:'Administrator sign-in required'});}
   if(url.pathname==='/admin/api/status'&&req.method==='GET')return send(200,{...(await event.state()),csrf:token,index:await index()});
   if(url.pathname==='/admin/api/settings'&&req.method==='POST'){
    if(req.headers.origin!==auth.origin||req.headers['x-csrf-token']!==token)return send(403,{error:'Reload the admin page before saving'});
    if(writing)return send(409,{error:'Settings are being updated'});writing=true;
    try{let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>4096)return send(413,{error:'Request too large'});}
     const payload=JSON.parse(body);return send(200,{...await event.save(payload.settings,payload.revision),csrf:token});
    }finally{writing=false;}
   }
   if(url.pathname==='/admin/api/control'&&req.method==='POST'){
    if(req.headers.origin!==auth.origin||req.headers['x-csrf-token']!==token)return send(403,{error:'Reload the admin page before changing event controls'});
    let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>4096)return send(413,{error:'Request too large'});}
    const payload=JSON.parse(body);return send(200,{...await event.control(payload.action,payload.revision),csrf:token});
   }
   if(url.pathname==='/admin/api/history'&&req.method==='GET')return send(200,{sessions:await event.history()});
   if(url.pathname==='/admin/api/log'&&req.method==='GET'){
    const loaded=url.searchParams.has('replay')?await legacyReplay(url.searchParams.get('replay')):readReplay(await event.replay('live',url.searchParams.get('session'),url.searchParams.get('battle'),{historical:true}));
    return send(200,{kind:loaded.kind||'tanks',names:loaded.game.names,reason:loaded.game.reason,errors:loaded.game.errors||[],turns:loaded.frames.map(frame=>({tick:frame.tick,events:frame.events||[]}))});
   }
   // Historical raw exports remain authenticated; there is no second viewer page.
   if(url.pathname==='/runs/index.json'&&req.method==='GET')return send(200,await index());
   if(url.pathname.startsWith('/runs/')&&req.method==='GET'){
    if(!replayPattern.test(url.pathname))return send(404,{error:'Not found'});
    const file=join(published,url.pathname.slice(1));if((await stat(file)).size>15*1024*1024)throw new Error('Replay exceeds 15 MB');return send(200,JSON.parse(await readFile(file,'utf8')));
   }
   if(req.method!=='GET')return send(404,{error:'Not found'});
   const assets={'/admin/':['dist/admin/index.html','text/html'],'/admin/admin.js':['dist/admin/admin.js','text/javascript']};
   const asset=assets[url.pathname];if(!asset)return send(404,{error:'Not found'});return send(200,await readFile(join(root,asset[0])),asset[1]);
  }catch(e){if(e.code==='ENOENT')return send(404,{error:'No recorded battle yet'});console.error(e.message);return send(e.status||400,{error:e.code?'Unable to read battle data':e.message});}
 });
 server.on('close',()=>event.close());return server;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const config=JSON.parse(await readFile(process.env.CODEGAMES_CONFIG||'/etc/codegames/config.json','utf8')),auth=JSON.parse(await readFile(process.env.CODEGAMES_ADMIN_AUTH||'/etc/codegames/admin-auth.json','utf8'));
 createAdminServer(config,auth).listen(Number(process.env.PORT||4190),'127.0.0.1',()=>console.log('Battle Code admin ready'));
}
