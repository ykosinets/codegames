import {loadTeamStrategy,discoverTeams} from './team-repository.mjs';
import {readFile,writeFile,mkdir,rename,rm,stat,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {assess} from '../multiplayer/engines.mjs';
import {playMatch} from './matches.mjs';
import {DEFAULT_SETTINGS,loadSettings,saveSettings,validateSettings} from './settings.mjs';
import {ROUND_PLAN} from './event-plan.mjs';
export {ROUND_PLAN};
const error=(message,status=400)=>Object.assign(new Error(message),{status});
export function validateEvent(value){
 if(!value||Object.keys(value).some(key=>!['activeGame','considerComplexity'].includes(key)))throw error('The event uses the fixed three-round plan');
 if(value.activeGame!==undefined&&value.activeGame!=='tanks')throw error('Battle Code is the only active game');
 try{return {...validateSettings({considerComplexity:value.considerComplexity??false}),activeGame:'tanks'};}catch(e){throw error(e.message);}
}
export function eventSummary(data,running=null){
 const roster=[...new Map([...data.rounds.flatMap(r=>r.teams||[]),...data.teams].map(t=>[t.id,t])).values()];
 const teams=roster.map(({id,name})=>({id,name,wins:0,draws:0,losses:0}));
 for(const round of data.rounds)for(const match of round.matches)for(const id of match.teamIds){
  const team=teams.find(t=>t.id===id);if(!team)continue;const outcome=match.outcomes?.[id]||(match.winnerId===id?'w':match.winnerId===null?'d':'l');team[outcome==='w'?'wins':outcome==='d'?'draws':'losses']++;
 }
 const top=Math.max(0,...teams.map(t=>t.wins));
 return {id:data.id,status:data.status,plan:ROUND_PLAN,completedRounds:data.rounds.length,nextRoundAt:data.nextRoundAt,remainingMs:data.remainingMs,pauseAfterRound:!!data.pauseAfterRound,teams,rules:{considerComplexity:data.settings.considerComplexity},rounds:data.rounds.map(round=>({id:round.id,number:round.number,finishedAt:round.finishedAt,matches:round.matches.map(({file,...match})=>match)})),winners:data.status==='complete'&&top>0?teams.filter(t=>t.wins===top).map(t=>t.id):[],running,lastError:data.lastError||null};
}
export function createEventManager(config,{play=playMatch,fetchTeam=loadTeamStrategy,discover=discoverTeams,now=Date.now}={}){
 // A new state file leaves old manual events archived, without carrying over demo teams or paused timers.
 const directory=join(config.stateDirectory,'events'),pointer=join(directory,'live.json');
 let running=null,currentTask=null,controller,closed=false,timer,ticking=false,lastDiscovery=0,lastHeartbeat=0;
 const defaults=()=>({version:4,id:'live',settings:{...DEFAULT_SETTINGS},status:'idle',nextRoundAt:null,remainingMs:null,roundIndex:0,pauseAfterRound:false,resetRequested:false,teams:[],rounds:[],lastError:null,roundInProgress:false});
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
 const revision=data=>createHash('sha256').update(JSON.stringify({id:data.id,settings:data.settings,status:data.status,nextRoundAt:data.nextRoundAt,remainingMs:data.remainingMs,roundIndex:data.roundIndex,pauseAfterRound:data.pauseAfterRound,resetRequested:data.resetRequested})).digest('hex');
 async function state(){
  const data=await load();let runnerOnline=false,progress=running;
  try{const heartbeat=JSON.parse(await readFile(join(directory,'heartbeat.json'),'utf8'));runnerOnline=now()-heartbeat.updatedAt<15000&&now()>=heartbeat.updatedAt-5000;}catch{}
  if(!progress&&data.roundInProgress)try{progress=JSON.parse(await readFile(join(directory,'progress.json'),'utf8'));}catch{progress={completed:0,total:0,phase:'Starting battles'};}
  return {...data,revision:revision(data),running:progress,summary:{...eventSummary(data,progress),serverNow:now(),runnerOnline}};
 }
 async function save(value,expected){return locked(async()=>{
  const data=await load();if(expected!==revision(data))throw error('Settings changed. Reload before saving.',409);
  const settings=validateEvent(value);await saveSettings(config,settings);data.settings=settings;
  if(data.version<4)Object.assign(data,await migrate(data));await atomic(pointer,data);return state();
 });}
 async function migrate(data){for(const round of data.rounds||[])await atomic(join(directory,'session-'+round.id+'.json'),round);return resetState(data);}
 function resetState(data){return {...defaults(),id:randomUUID(),settings:data.settings,teams:data.teams};}
 async function control(action,expected){return locked(async()=>{
  let data=await load();if(expected!==revision(data))throw error('Event changed. Reload before changing controls.',409);
  if(data.version<4)data=await migrate(data);
  if(action==='start'){
   if(data.status!=='idle')throw error('Reset the event before starting again',409);
   data.status='countdown';data.nextRoundAt=now()+ROUND_PLAN[0].delayMinutes*60000;data.remainingMs=null;data.lastError=null;
  }else if(action==='pause'){
   if(data.roundInProgress){data.pauseAfterRound=!data.pauseAfterRound;}
   else if(data.status==='countdown'){data.remainingMs=Math.max(0,data.nextRoundAt-now());data.nextRoundAt=null;data.status='paused';}
   else if(data.status==='paused'){data.nextRoundAt=now()+(data.remainingMs??0);data.remainingMs=null;data.status='countdown';data.lastError=null;}
   else throw error('Start the event before pausing',409);
  }else if(action==='reset'){
   if(data.roundInProgress){data.resetRequested=true;data.status='resetting';data.nextRoundAt=null;controller?.abort();}
   else data=resetState(data);
  }else throw error('Unknown event control',404);
  await atomic(pointer,data);return state();
 });}
 async function refreshTeams(){
  const found=await discover({signal:controller?.signal});
  await locked(async()=>{const data=await load(),previous=new Map(data.teams.map(t=>[t.id,t]));data.teams=found.map(t=>({...previous.get(t.id),...t}));if(data.lastError?.startsWith('GitHub discovery:'))data.lastError=null;await atomic(pointer,data);});lastDiscovery=now();
 }
 async function start(){
  let frozen;
  await locked(async()=>{
   const data=await load();if(data.roundInProgress||data.status!=='countdown'||now()<data.nextRoundAt)return;
   // Claim this round before fetching; an interrupted round requires an explicit retry.
   frozen=structuredClone(data);frozen.startedAt=now();data.nextRoundAt=null;data.status='running';data.roundInProgress=true;data.lastError=null;await atomic(pointer,data);
  });
  if(!frozen)return;
  controller=new AbortController();const signal=controller.signal,roundId=randomUUID(),number=frozen.roundIndex+1;
  running={round:number,completed:0,total:ROUND_PLAN[frozen.roundIndex].battles,phase:'Fetching and compiling TypeScript strategies'};await atomic(join(directory,'progress.json'),running);
  currentTask=(async()=>{
   try{
    await refreshTeams();const discovered=(await load()).teams;
    if(discovered.length<2)throw error('At least two public forks are required. Resume to retry after teams have forked the starter.');
    const teams=await Promise.all(discovered.map(async team=>{
     let fetched;
     try{fetched=await fetchTeam(config,team,{signal});}
     catch(e){if(signal.aborted)throw e;fetched={...team,commit:null,source:'function strategy(){throw new Error("Unable to fetch main")}',strategyError:e.message};}
     try{assess(fetched.source);}catch(e){fetched.strategyError=e.message;}
     return fetched;
    }));
    // Publish the fetched code to the admin, tied to the GitHub repository identity.
    await locked(async()=>{const data=await load();data.teams=teams;await atomic(pointer,data);});
    const matches=[],folder=join(directory,'live',roundId),seed=randomBytes(4).readUInt32LE(),plan=ROUND_PLAN[frozen.roundIndex];
    await mkdir(folder,{recursive:true});running.phase='Running battles';
    for(let i=0;i<plan.battles;i++){
     if(signal.aborted)throw error('Round interrupted. No partial results published.');
     const offset=(frozen.rounds.reduce((sum,r)=>sum+r.matches.length,0)+i)%teams.length,ordered=teams.slice(offset).concat(teams.slice(0,offset));
     const played=await play('tanks',ordered,(seed+Math.imul(i,7919))>>>0,{bot:config.bot,considerComplexity:frozen.settings.considerComplexity,signal});
     if(signal.aborted)throw error('Round interrupted. No partial results published.');
     const id=String(i),file='match-'+id+'.json',winner=played.game.winner;
     const outcomes=Object.fromEntries(ordered.map((t,index)=>[t.id,winner===index?'w':winner===null&&played.game.players[index].alive?'d':'l']));
     await writeFile(join(folder,file),JSON.stringify(played.replay),{mode:0o600});
     matches.push({id,file,label:String(i+1),round:number,teamIds:ordered.map(t=>t.id),names:ordered.map(t=>t.name),winnerId:winner===null?null:ordered[winner].id,winner:winner===null?null:ordered[winner].name,outcomes,turns:played.game.tick,reason:played.game.reason});
     running.completed=matches.length;await atomic(join(directory,'progress.json'),running);
    }
    const round={id:roundId,eventId:frozen.id,number,startedAt:frozen.startedAt,finishedAt:new Date(now()).toISOString(),settings:frozen.settings,teams,matches};
    await locked(async()=>{
     const data=await load();if(data.resetRequested||signal.aborted)throw error('Event reset');
     await atomic(join(directory,'session-'+roundId+'.json'),round);data.rounds.push(round);data.roundIndex=number;data.roundInProgress=false;data.lastError=null;
     const next=ROUND_PLAN[number];
     if(!next){data.status='complete';data.nextRoundAt=null;data.remainingMs=null;}
     else if(data.pauseAfterRound){data.status='paused';data.remainingMs=next.delayMinutes*60000;data.nextRoundAt=null;}
     else {data.status='countdown';data.nextRoundAt=round.startedAt+next.delayMinutes*60000;data.remainingMs=null;}
     data.pauseAfterRound=false;await atomic(pointer,data);
    });
   }catch(e){controller?.abort();await locked(async()=>{let data=await load();if(data.resetRequested)data=resetState(data);else{data.roundInProgress=false;data.status='paused';data.remainingMs=0;data.nextRoundAt=null;data.pauseAfterRound=false;data.lastError=e.message;}await atomic(pointer,data);});}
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
  const data=await load();if(!historical&&data.id!==eventId)throw error('This session is no longer available',409);
  const round=historical?await archivedSession(roundId):data.rounds.find(r=>r.id===roundId);if(!round)throw error('A newer session is available',409);
  const match=round.matches.find(m=>m.id===battle);if(!match)throw error('Battle not found',404);
  return JSON.parse(await readFile(join(directory,'live',round.id,match.file),'utf8'));
 }
 async function recover(){await locked(async()=>{
  let data=await load();
  if(data.version<4){data=await migrate(data);await saveSettings(config,data.settings);}
  if(data.resetRequested)data=resetState(data);
  else if(data.roundInProgress){data.roundInProgress=false;data.status='paused';data.remainingMs=0;data.nextRoundAt=null;data.lastError='Server restarted during a round. Partial results were discarded. Resume to retry.';}
  await atomic(pointer,data);
 });}
 async function tick(){
  if(closed||ticking)return;ticking=true;
  try{
   if(now()-lastHeartbeat>=5000){await atomic(join(directory,'heartbeat.json'),{updatedAt:now()});lastHeartbeat=now();}
   if(running){const data=await load();if(data.resetRequested)controller?.abort();return;}
   const data=await load();
   if(data.status==='countdown'&&now()>=data.nextRoundAt)await start();
   else if((!data.nextRoundAt||data.nextRoundAt-now()>15000)&&(!lastDiscovery||now()-lastDiscovery>=5*60*1000)){
    // Public GitHub permits 60 unauthenticated requests/hour: avoid polling its API every second.
    lastDiscovery=now();try{await refreshTeams();}catch(e){await locked(async()=>{const current=await load();current.lastError='GitHub discovery: '+e.message;await atomic(pointer,current);});}
   }
  }finally{ticking=false;}
 }
 async function startClock(){await recover();if(closed)return;await tick();timer=setInterval(()=>{void tick().catch(e=>console.error('Battle scheduler:',e.message));},1000);if(!config.eventDaemon)timer.unref();}
 return {state,save,control,replay,history,tick,startClock,close:()=>{closed=true;clearInterval(timer);controller?.abort();},wait:()=>currentTask};
}
