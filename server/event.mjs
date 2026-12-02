import {loadTeamStrategy,normalizeRepository} from './team-repository.mjs';
import {readFile,writeFile,mkdir,rename,rm,stat} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {assess} from '../multiplayer/engines.mjs';
import {examples} from '../tanks-three/examples.mjs';
import {playMatch} from './matches.mjs';
const clone=value=>structuredClone(value);
const error=(message,status=400)=>Object.assign(new Error(message),{status});
export function validateEvent(value,previous){
 if(!value||typeof value.title!=='string'||!value.title.trim()||value.title.length>80)throw error('Use an event title of 1–80 characters');
 if(!Number.isInteger(value.mapsPerRound)||value.mapsPerRound<1||value.mapsPerRound>4)throw error('Choose 1–4 maps per round');
 if(!Number.isInteger(value.roundLimit)||value.roundLimit<1||value.roundLimit>20)throw error('Choose 1–20 rounds');
 if(!Number.isInteger(value.intervalMinutes)||value.intervalMinutes<1||value.intervalMinutes>240)throw error('Choose 1–240 minutes between rounds');
 if(!Array.isArray(value.teams)||value.teams.length<2)throw error('Add at least two teams');
 const ids=new Set(),names=new Set();
 const teams=value.teams.map(team=>{
  if(typeof team.id!=='string'||!/^[a-zA-Z0-9-]{1,60}$/.test(team.id)||ids.has(team.id))throw error('Team identifiers must be unique');ids.add(team.id);
  const name=team.name?.trim();if(!name||name.length>39||names.has(name.toLowerCase()))throw error('Use distinct team names of 1–39 characters');names.add(name.toLowerCase());
  if(typeof team.source!=='string'||Buffer.byteLength(team.source)>60000)throw error(name+': strategy exceeds 60 KB');
  let repository;try{repository=normalizeRepository(team.repository);}catch(e){throw error(name+': '+e.message);}
  return {id:team.id,name,source:team.source,repository};
 });
 if(previous?.rounds.length&&(teams.length!==previous.teams.length||teams.some(t=>!previous.teams.some(p=>p.id===t.id))))throw error('Team roster is frozen after the first round. Start a new event to change the roster.');
 if(previous&&value.roundLimit<previous.rounds.length)throw error('Round limit cannot be below the rounds already played');
 return {title:value.title.trim(),teams,mapsPerRound:value.mapsPerRound,roundLimit:value.roundLimit,intervalMinutes:value.intervalMinutes};
}
export function eventSummary(event,running=null,lastError=null){
 const teams=event.teams.map(({id,name})=>({id,name,points:0,wins:0,matches:0}));
 for(const round of event.rounds)for(const match of round.matches){for(const id of match.teamIds){const team=teams.find(t=>t.id===id);if(team)team.matches++;}const winner=teams.find(t=>t.id===match.winnerId);if(winner){winner.wins++;winner.points++;}}
 teams.sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name));
 return {id:event.id,title:event.title,roundLimit:event.roundLimit,serverNow:Date.now(),nextRoundAt:event.nextRoundAt||null,clockEnabled:!!event.clockEnabled,teams,rounds:event.rounds.map(round=>({id:round.id,number:round.number,finishedAt:round.finishedAt,matches:round.matches.map(({file,teamIds,...match})=>match)})),running,lastError,complete:event.rounds.length>=event.roundLimit};
}
export function createEventManager(config,{play=playMatch,fetchTeam=loadTeamStrategy,now=Date.now}={}){
 const directory=join(config.stateDirectory,'events'),pointer=join(directory,'current.json');let editing=false,closed=false,running=null,currentTask=null,controller,lastError=null,lastHeartbeat=0;
 const defaults=()=>({version:1,id:'draft',title:'Battle Code Live',mapsPerRound:1,roundLimit:5,intervalMinutes:15,clockEnabled:false,nextRoundAt:null,teams:Array.from({length:5},(_,i)=>({id:'example-'+i,name:'Team '+['Amber','Robin','Cobalt','Jade','Nova'][i],source:examples[i%examples.length],repository:'https://github.com/ykosinets/battle-code-strategy'})),rounds:[]});
 async function atomic(path,data){await mkdir(directory,{recursive:true});const temp=path+'.'+randomUUID()+'.tmp';await writeFile(temp,JSON.stringify(data),{mode:0o600});await rename(temp,path);}
 async function load(){try{return JSON.parse(await readFile(pointer,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;return defaults();}}
 async function acquire(){
  await mkdir(directory,{recursive:true});const lock=join(directory,'.write-lock');
  try{await mkdir(lock);}catch(e){if(e.code!=='EEXIST')throw e;let stale=false;try{const pid=Number(await readFile(join(lock,'pid'),'utf8'));try{process.kill(pid,0);}catch(k){if(k.code==='ESRCH')stale=true;}}catch{stale=(Date.now()-(await stat(lock)).mtimeMs)>30000;}if(!stale)throw error('Event is being updated. Retry shortly.',409);await rm(lock,{recursive:true,force:true});try{await mkdir(lock);}catch{throw error('Event is being updated. Retry shortly.',409);}}
  await writeFile(join(lock,'pid'),String(process.pid));return ()=>rm(lock,{recursive:true,force:true});
 }

 const revision=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
 async function persist(data){await atomic(join(directory,data.id+'.json'),data);await atomic(pointer,data);}
 async function locked(task){let release;for(let i=0;i<100&&!release;i++){try{release=await acquire();}catch(e){if(e.status!==409)throw e;await new Promise(resolve=>setTimeout(resolve,10));}}if(!release)throw error('Event is busy. Retry shortly.',409);try{return await task();}finally{await release();}}
 async function state(){const data=await load();let runnerOnline=false;try{const heartbeat=JSON.parse(await readFile(join(directory,'heartbeat.json'),'utf8'));runnerOnline=now()-heartbeat.updatedAt<15000&&now()>=heartbeat.updatedAt-5000;}catch{}let progress=running;if(!progress&&data.roundInProgress){try{progress=JSON.parse(await readFile(join(directory,'progress.json'),'utf8'));}catch{progress={round:data.rounds.length+1,completed:0,total:0,phase:'Starting round'};}}if(!progress&&data.roundRequested)progress={round:data.rounds.length+1,completed:0,total:0,phase:'Queued for runner'};return {...data,revision:revision(data),running:progress,lastError:lastError||data.lastError,summary:{...eventSummary(data,progress,lastError||data.lastError),serverNow:now(),runnerOnline}};}
 async function exclusive(task,{allowRunning=false,allowQueued=false}={}){if(editing||running&&!allowRunning)throw error('A round is running or the event is being saved',409);editing=true;let release;try{release=await acquire();const data=await load();if(data.roundInProgress&&!allowRunning||data.roundRequested&&!allowQueued)throw error('A round is running or queued',409);return await task();}finally{await release?.();editing=false;}}

 async function save(value,expected){return exclusive(async()=>{const data=await load();if(expected!==revision(data))throw error('Event changed. Reload before saving.',409);const settings=validateEvent(value,data);await persist({...data,...settings,lastError:null});lastError=null;return state();});}
 async function fresh(value,expected){return exclusive(async()=>{const previous=await load();if(expected!==revision(previous))throw error('Event changed. Reload before starting a new event.',409);const settings=validateEvent(value),data={version:1,id:randomUUID(),...settings,clockEnabled:false,nextRoundAt:null,rounds:[]};await persist(data);lastError=null;return state();});}
 async function start(expected){return exclusive(async()=>{
  const data=await load();if(expected!==revision(data))throw error('Event changed. Save and reload before running.',409);
  if(data.rounds.length>=data.roundLimit)throw error('Event complete. Increase the round limit or start a new event.');
  validateEvent(data);const frozen=clone(data);frozen.nextRoundAt=null;frozen.roundRequested=false;frozen.roundInProgress=true;await persist(frozen);const number=data.rounds.length+1,roundId=randomUUID(),seed=randomBytes(4).readUInt32LE();
  let randomSeed=seed;const random=()=>((randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0)/4294967296);
  const shuffled=[...frozen.teams];for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
  const groups=[shuffled],total=shuffled.length*frozen.mapsPerRound;
  running={round:number,completed:0,total,phase:'Fetching team repositories'};await atomic(join(directory,'progress.json'),running);controller=new AbortController();lastError=null;
  currentTask=(async()=>{
   const matches=[],folder=join(directory,frozen.id,roundId);
   try{
    await mkdir(folder,{recursive:true});
    const fetched=await Promise.all(frozen.teams.map(team=>fetchTeam(config,team,{signal:controller.signal})));
    for(const team of fetched){try{assess(team.source);}catch(e){team.strategyError=e.message;}}
    frozen.teams=fetched;const byId=new Map(fetched.map(t=>[t.id,t]));for(let i=0;i<groups[0].length;i++)groups[0][i]=byId.get(groups[0][i].id);
    running.phase='Running battles';await atomic(join(directory,'progress.json'),running);
    for(let map=0;map<frozen.mapsPerRound;map++)for(let group=0;group<groups.length;group++)for(let seat=0;seat<groups[group].length;seat++){
     if(controller.signal.aborted)throw error('Round cancelled. No points were awarded.');
     // Rotate actual source order as well as starting positions, including initiative IDs.
     const ordered=groups[group].slice(seat).concat(groups[group].slice(0,seat));
     const played=await play('tanks',ordered,(seed+Math.imul(map,7919))>>>0,{bot:config.bot,considerComplexity:false,signal:controller.signal});
     if(controller.signal.aborted)throw error('Round cancelled. No points were awarded.');
     const id=String(matches.length),file='match-'+id+'.json';await writeFile(join(folder,file),JSON.stringify(played.replay),{mode:0o600});
     matches.push({id,file,label:'Group '+(group+1)+' · Map '+(map+1)+' · Battle '+(seat+1),teamIds:ordered.map(t=>t.id),names:ordered.map(t=>t.name),winnerId:played.game.winner===null?null:ordered[played.game.winner].id,winner:played.game.winner===null?null:ordered[played.game.winner].name,turns:played.game.tick,reason:played.game.reason});running.completed=matches.length;await atomic(join(directory,'progress.json'),running);
    }
    if(controller.signal.aborted)throw error('Round cancelled. No points were awarded.');
    frozen.roundInProgress=false;frozen.cancelRequested=false;frozen.lastError=null;frozen.nextRoundAt=frozen.clockEnabled&&number<frozen.roundLimit?now()+frozen.intervalMinutes*60000:null;
    frozen.rounds.push({id:roundId,number,seed,finishedAt:new Date().toISOString(),teams:clone(frozen.teams),matches});await locked(async()=>{const current=await load();if(current.cancelRequested||controller.signal.aborted)throw error('Round cancelled. No points were awarded.');await persist(frozen);});
   }catch(e){const cancelled=controller?.signal.aborted;controller?.abort();lastError=cancelled?'Round cancelled. No points were awarded.':e.message;await locked(async()=>{const failed=await load();failed.roundInProgress=false;failed.roundRequested=false;failed.cancelRequested=false;failed.clockEnabled=false;failed.nextRoundAt=null;failed.lastError=lastError;await persist(failed);});}finally{running=null;controller=null;}
  })();
  // Errors outside the match loop are also contained; partial rounds never enter the manifest.
  currentTask=currentTask.catch(e=>{lastError=e.message;running=null;controller=null;});return state();
 },{allowQueued:true});}
 async function cancel(){if(controller){controller.abort();return {ok:true};}return exclusive(async()=>{const data=await load();if(!data.roundInProgress&&!data.roundRequested)throw error('No round is running',409);if(data.roundRequested){data.roundRequested=false;data.clockEnabled=false;data.nextRoundAt=null;}else data.cancelRequested=true;await persist(data);return {ok:true};},{allowRunning:true,allowQueued:true});}
 async function requestStart(expected){return exclusive(async()=>{const data=await load();if(expected!==revision(data))throw error('Event changed. Reload before running.',409);if(data.rounds.length>=data.roundLimit)throw error('Event complete');validateEvent(data);data.roundRequested=true;data.lastError=null;await persist(data);return state();});}

 async function replay(eventId,roundId,battle){const data=await load();if(data.id!==eventId)throw error('This event is no longer on the projector',409);const round=data.rounds.find(r=>r.id===roundId),match=round?.matches.find(m=>m.id===battle);if(!match)throw error('Battle not found',404);return JSON.parse(await readFile(join(directory,data.id,round.id,match.file),'utf8'));}
 async function check(expected){return exclusive(async()=>{const data=await load();if(expected!==revision(data))throw error('Event changed. Reload before checking repositories.',409);if(data.clockEnabled)throw error('Pause the timer before checking repositories');const teams=await Promise.all(data.teams.map(team=>fetchTeam(config,team)));for(const team of teams){try{assess(team.source);}catch(e){team.strategyError=e.message;}}await persist({...data,teams});return state();});}
 async function countdown(expected,enabled){return exclusive(async()=>{const data=await load();if(expected!==revision(data))throw error('Event changed. Reload before changing the timer.',409);if(enabled&&data.rounds.length>=data.roundLimit)throw error('Event complete');data.clockEnabled=enabled;data.nextRoundAt=enabled?now()+data.intervalMinutes*60000:null;data.lastError=null;lastError=null;await persist(data);return state();});}
 let ticking=false,timer;
 async function tick(){if(ticking||editing)return;ticking=true;try{if(now()-lastHeartbeat>=5000){await atomic(join(directory,'heartbeat.json'),{updatedAt:now()});lastHeartbeat=now();}const data=await load();if(running){if(data.cancelRequested)controller?.abort();return;}if(data.roundRequested||data.clockEnabled&&data.nextRoundAt&&now()>=data.nextRoundAt)await start(revision(data));}catch(e){if(e.status!==409)lastError=e.message;}finally{ticking=false;}}
 async function recover(){return locked(async()=>{const data=await load();if(data.roundInProgress){data.roundInProgress=false;data.roundRequested=false;data.cancelRequested=false;data.clockEnabled=false;data.nextRoundAt=null;data.lastError='Server restarted during a round. No points awarded. Run the round again.';await persist(data);}});}
 async function startClock(){try{await recover();if(closed)return;timer=setInterval(()=>{void tick();},1000);if(!config.eventDaemon)timer.unref();}catch(e){lastError=e.message;throw e;}}
 return {state,save,fresh,start,requestStart,cancel,replay,check,countdown,tick,startClock,close:()=>{closed=true;clearInterval(timer);controller?.abort();},wait:()=>currentTask};
}
