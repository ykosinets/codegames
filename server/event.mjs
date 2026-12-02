import {loadTeamStrategy,discoverTeams} from './team-repository.mjs';
import {readFile,writeFile,mkdir,rename,rm,stat,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {assess} from '../multiplayer/engines.mjs';
import {playMatch,playLeague} from './matches.mjs';
import {DEFAULT_SETTINGS,loadSettings,saveSettings,validateSettings} from './settings.mjs';
const error=(message,status=400)=>Object.assign(new Error(message),{status});
export const nextBattleAt=(time,intervalMinutes=30)=>(Math.floor(time/(intervalMinutes*60000))+1)*intervalMinutes*60000;
export function validateEvent(value){
 if(value?.activeGame!==undefined&&value.activeGame!=='tanks')throw error('Battle Code is the only active game');
 try{return {...validateSettings(value),activeGame:'tanks'};}catch(e){throw error(e.message);}
}
export function eventSummary(data,running=null){
 const latest=data.rounds.at(-1);
 const roster=[...new Map([...(latest?.teams||[]),...data.teams].map(t=>[t.id,t])).values()];
 const teams=roster.map(({id,name})=>({id,name,wins:0,draws:0,losses:0}));
 for(const match of latest?.matches||[])for(const id of match.teamIds){
  const team=teams.find(t=>t.id===id);if(!team)continue;
  const outcome=match.outcomes?.[id]||(match.winnerId===id?'w':match.winnerId===null?'d':'l');team[outcome==='w'?'wins':outcome==='d'?'draws':'losses']++;
 }
 return {id:data.id,nextRoundAt:data.nextRoundAt,teams,rules:{considerComplexity:data.settings.considerComplexity},rounds:latest?[{id:latest.id,number:latest.number,finishedAt:latest.finishedAt,matches:latest.matches.map(({file,...match})=>match)}]:[],running,lastError:data.lastError||null};
}
export function createEventManager(config,{play=playMatch,fetchTeam=loadTeamStrategy,discover=discoverTeams,now=Date.now}={}){
 // A new state file leaves old manual events archived, without carrying over demo teams or paused timers.
 const directory=join(config.stateDirectory,'events'),pointer=join(directory,'live.json');
 let running=null,currentTask=null,controller,closed=false,timer,ticking=false,lastDiscovery=0,lastHeartbeat=0;
 const defaults=()=>({version:3,id:'live',settings:{...DEFAULT_SETTINGS},nextRoundAt:nextBattleAt(now()),scheduleInterval:30,teams:[],rounds:[],lastError:null,roundInProgress:false});
 async function atomic(path,data){await mkdir(directory,{recursive:true});const temp=path+'.'+randomUUID()+'.tmp';await writeFile(temp,JSON.stringify(data),{mode:0o600});await rename(temp,path);}
 async function load(){
  let data;try{data=JSON.parse(await readFile(pointer,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;return {...defaults(),version:0};}
  const settings=data.version>=3?{...await loadSettings({stateDirectory:config.stateDirectory}),activeGame:'tanks'}:{...DEFAULT_SETTINGS};
  const {roundLimit,randomMaps,...current}=data;return {...current,settings};
 }
 async function acquire(){
  await mkdir(directory,{recursive:true});const lock=join(directory,'.live-lock');
  try{await mkdir(lock);}catch(e){
   if(e.code!=='EEXIST')throw e;let stale=false;
   try{const pid=Number(await readFile(join(lock,'pid'),'utf8'));try{process.kill(pid,0);}catch(k){if(k.code==='ESRCH')stale=true;}}
   catch{stale=(Date.now()-(await stat(lock)).mtimeMs)>30000;}
   if(!stale)throw error('Settings are being updated. Retry shortly.',409);
   await rm(lock,{recursive:true,force:true});try{await mkdir(lock);}catch{throw error('Settings are being updated. Retry shortly.',409);}
  }
  await writeFile(join(lock,'pid'),String(process.pid));return ()=>rm(lock,{recursive:true,force:true});
 }
 async function locked(task){let release;for(let i=0;i<100&&!release;i++){try{release=await acquire();}catch(e){if(e.status!==409)throw e;await new Promise(resolve=>setTimeout(resolve,10));}}if(!release)throw error('Settings are busy. Retry shortly.',409);try{return await task();}finally{await release();}}
 const revision=data=>createHash('sha256').update(JSON.stringify(data.settings)).digest('hex');
 async function state(){
  const data=await load();let runnerOnline=false,progress=running;
  try{const heartbeat=JSON.parse(await readFile(join(directory,'heartbeat.json'),'utf8'));runnerOnline=now()-heartbeat.updatedAt<15000&&now()>=heartbeat.updatedAt-5000;}catch{}
  if(!progress&&data.roundInProgress)try{progress=JSON.parse(await readFile(join(directory,'progress.json'),'utf8'));}catch{progress={completed:0,total:0,phase:'Starting battles'};}
  return {...data,revision:revision(data),running:progress,summary:{...eventSummary(data,progress),serverNow:now(),runnerOnline}};
 }
 async function save(value,expected){return locked(async()=>{
  const data=await load();if(expected!==revision(data))throw error('Settings changed. Reload before saving.',409);
  const settings=validateEvent(value);await saveSettings(config,settings);
  if(data.version<3||settings.intervalMinutes!==data.settings.intervalMinutes)data.nextRoundAt=nextBattleAt(now(),settings.intervalMinutes);
  data.version=3;data.settings=settings;data.scheduleInterval=settings.intervalMinutes;
  await atomic(pointer,data);return state();
 });}
 async function refreshTeams(){
  const found=await discover({signal:controller?.signal});
  await locked(async()=>{const data=await load(),previous=new Map(data.teams.map(t=>[t.id,t]));data.teams=found.map(t=>({...previous.get(t.id),...t}));if(data.lastError?.startsWith('GitHub discovery:'))data.lastError=null;await atomic(pointer,data);});lastDiscovery=now();
 }
 async function start(){
  let frozen;
  await locked(async()=>{
   const data=await load();if(data.roundInProgress||now()<data.nextRoundAt)return;
   // Claim this wall-clock slot before fetching. Restarts never duplicate a slot or backfill a queue.
   frozen=structuredClone(data);data.nextRoundAt=nextBattleAt(now(),data.settings.intervalMinutes);data.roundInProgress=true;data.lastError=null;await atomic(pointer,data);
  });
  if(!frozen)return;
  controller=new AbortController();const signal=controller.signal,roundId=randomUUID(),number=(frozen.rounds.at(-1)?.number||0)+1;
  running={completed:0,total:0,phase:'Fetching GitHub strategies'};await atomic(join(directory,'progress.json'),running);
  currentTask=(async()=>{
   try{
    await refreshTeams();const discovered=(await load()).teams;
    if(discovered.length<2)throw error('Waiting for at least two public forks. The next scheduled check remains active.');
    const teams=await Promise.all(discovered.map(async team=>{
     let fetched;
     try{fetched=await fetchTeam(config,team,{signal});}
     catch(e){if(signal.aborted)throw e;fetched={...team,commit:null,source:'function strategy(){throw new Error("Unable to fetch main")}',strategyError:e.message};}
     try{assess(fetched.source);}catch(e){fetched.strategyError=e.message;}
     return fetched;
    }));
    // Publish the fetched code to the admin, tied to the GitHub repository identity.
    await locked(async()=>{const data=await load();data.teams=teams;await atomic(pointer,data);});
    const matches=[],folder=join(directory,'live',roundId),seed=randomBytes(4).readUInt32LE();
    await mkdir(folder,{recursive:true});running.phase='Running series';
    const byName=new Map(teams.map(team=>[team.name,team]));
    const competition=await playLeague('tanks',teams,seed,{bot:config.bot,...frozen.settings,signal,rotatePlayerOrder:true},async(_index,played,metadata)=>{
     if(signal.aborted)throw error('Session interrupted. No partial results published.');
     const ordered=metadata.players,id=String(matches.length),file='match-'+id+'.json',winner=played.game.winner;
     const outcomes=Object.fromEntries(ordered.map((t,index)=>[t.id,winner===index?'w':winner===null&&played.game.players[index].alive?'d':'l']));
     await writeFile(join(folder,file),JSON.stringify(played.replay),{mode:0o600});
     matches.push({id,file,label:String(matches.length+1),round:metadata.round,teamIds:played.game.names.map(name=>byName.get(name).id),names:played.game.names,winnerId:winner===null?null:ordered[winner].id,winner:winner===null?null:ordered[winner].name,outcomes,turns:played.game.tick,reason:played.game.reason});
     running.completed=matches.length;await atomic(join(directory,'progress.json'),running);return id;
    },play);
    if(signal.aborted)throw error('Session interrupted. No partial results published.');
    const round={id:roundId,number,finishedAt:new Date(now()).toISOString(),settings:frozen.settings,teams,matches,competition};
    await locked(async()=>{
     const data=await load();await atomic(join(directory,'session-'+roundId+'.json'),round);
     data.rounds=[round];data.roundInProgress=false;data.lastError=null;await atomic(pointer,data);
    });
   }catch(e){controller?.abort();await locked(async()=>{const data=await load();data.roundInProgress=false;data.lastError=e.message;await atomic(pointer,data);});}
   finally{running=null;controller=null;}
  })();
  currentTask=currentTask.catch(async e=>{running=null;controller=null;console.error('Battle session failed:',e.message);});
 }
 async function archivedSession(id){
  if(!/^[a-f0-9-]{36}$/.test(id||''))throw error('Session not found',404);
  try{return JSON.parse(await readFile(join(directory,'session-'+id+'.json'),'utf8'));}catch(e){if(e.code==='ENOENT')throw error('Session not found',404);throw e;}
 }
 async function history(){
  let files;try{files=await readdir(directory);}catch(e){if(e.code==='ENOENT')return [];throw e;}
  const sessions=await Promise.all(files.filter(f=>/^session-[a-f0-9-]{36}\.json$/.test(f)).map(async file=>{
   const round=JSON.parse(await readFile(join(directory,file),'utf8'));return {id:round.id,number:round.number,finishedAt:round.finishedAt,matches:round.matches.map(({file,...match})=>match)};
  }));return sessions.sort((a,b)=>b.finishedAt.localeCompare(a.finishedAt));
 }
 async function replay(eventId,roundId,battle,{historical=false}={}){
  const data=await load();if(data.id!==eventId)throw error('This session is no longer available',409);
  const round=historical?await archivedSession(roundId):data.rounds.find(r=>r.id===roundId);if(!round)throw error('A newer session is available',409);
  const match=round.matches.find(m=>m.id===battle);if(!match)throw error('Battle not found',404);
  return JSON.parse(await readFile(join(directory,'live',round.id,match.file),'utf8'));
 }
 async function recover(){await locked(async()=>{
  const data=await load();if(data.version<3){data.version=3;data.lastError=null;data.settings={...DEFAULT_SETTINGS};data.scheduleInterval=30;data.nextRoundAt=nextBattleAt(now());await saveSettings(config,data.settings);}
  if(data.scheduleInterval!==data.settings.intervalMinutes){data.scheduleInterval=data.settings.intervalMinutes;data.nextRoundAt=nextBattleAt(now(),data.settings.intervalMinutes);}
  if(data.roundInProgress){data.roundInProgress=false;data.lastError='Server restarted during a session. Partial results were discarded; the next scheduled slot remains active.';}
  await atomic(pointer,data);
 });}
 async function tick(){
  if(closed||ticking)return;ticking=true;
  try{
   if(now()-lastHeartbeat>=5000){await atomic(join(directory,'heartbeat.json'),{updatedAt:now()});lastHeartbeat=now();}
   if(running)return;
   const data=await load();
   if(data.scheduleInterval!==data.settings.intervalMinutes){await locked(async()=>{const current=await load();current.scheduleInterval=current.settings.intervalMinutes;current.nextRoundAt=nextBattleAt(now(),current.settings.intervalMinutes);await atomic(pointer,current);});return;}
   if(now()>=data.nextRoundAt)await start();
   else if(data.nextRoundAt-now()>15000&&(!lastDiscovery||now()-lastDiscovery>=5*60*1000)){
    // Public GitHub permits 60 unauthenticated requests/hour: avoid polling its API every second.
    lastDiscovery=now();try{await refreshTeams();}catch(e){await locked(async()=>{const current=await load();current.lastError='GitHub discovery: '+e.message;await atomic(pointer,current);});}
   }
  }finally{ticking=false;}
 }
 async function startClock(){await recover();if(closed)return;await tick();timer=setInterval(()=>{void tick().catch(e=>console.error('Battle scheduler:',e.message));},1000);if(!config.eventDaemon)timer.unref();}
 return {state,save,replay,history,tick,startClock,close:()=>{closed=true;clearInterval(timer);controller?.abort();},wait:()=>currentTask};
}
