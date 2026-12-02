import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {scryptSync} from 'node:crypto';
import {createEventManager,validateEvent,ROUND_PLAN} from './event.mjs';
import {DEFAULT_SETTINGS} from './settings.mjs';
import {normalizeRepository,discoverTeams} from './team-repository.mjs';
import {createAdminServer} from './admin.mjs';
import {readReplay} from '../multiplayer/engines.mjs';
const temp=await mkdtemp(join(tmpdir(),'battle-code-event-')),teams=Array.from({length:5},(_,i)=>({id:'github-'+(100+i),name:'owner-'+i,repository:'https://github.com/owner-'+i+'/battle-code-strategy'}));
const source='function strategy(state){if(state.self.id!==0)throw new Error("fixture");return {type:"wait"}}',config={stateDirectory:temp,bot:{command:process.execPath,args:[resolve('server/bot.mjs')],startupMs:5000,decisionMs:1000}};
assert.equal(normalizeRepository('https://github.com/example/repo.git/'),'https://github.com/example/repo');
for(const url of ['http://github.com/a/b','https://github.com.evil.test/a/b','https://user:password@github.com/a/b','https://github.com/a/b/tree/main','git@github.com:a/b','https://localhost/a/b','https://github.com/a/b?x=1'])assert.throws(()=>normalizeRepository(url));
let pages=0;const forks=await discoverTeams({request:async url=>{pages++;assert.ok(url.includes('page='+pages));return {ok:true,json:async()=>pages===1?Array.from({length:100},(_,i)=>({id:i,fork:true,owner:{login:'owner-'+i},html_url:'https://github.com/owner-'+i+'/fork'})):[{id:101,fork:true,owner:{login:'owner-0'},html_url:'https://github.com/owner-0/duplicate'}]};}});assert.equal(forks.length,100);assert.equal(pages,2);
let now=Date.UTC(2026,11,2,10,0),fetches=0;
const fetched=async(_config,team)=>{fetches++;return {...team,source,typescriptSource:'// fixture',commit:'a'.repeat(40)};},dependencies={fetchTeam:fetched,discover:async()=>teams,now:()=>now};
let manager=createEventManager(config,dependencies);
const control=async(action)=>manager.control(action,(await manager.state()).revision);
try{
 assert.deepEqual(ROUND_PLAN.map(r=>[r.delayMinutes,r.battles]),[[5,2],[15,3],[10,3]]);
 for(const settings of [{intervalMinutes:30},{winsToWin:10},{maxPlayersPerSession:0},{considerComplexity:'false'},{activeGame:'snake'}])assert.throws(()=>validateEvent(settings));
 await manager.startClock();let state=await manager.state();assert.equal(state.version,4);assert.equal(state.status,'idle');assert.equal(state.teams.length,5);assert.equal(fetches,0);
 state=await control('start');assert.equal(state.nextRoundAt,now+300000);await assert.rejects(control('start'),/Reset/);await assert.rejects(manager.control('pause','stale'),/Event changed/);
 now+=60000;state=await control('pause');assert.equal(state.remainingMs,240000);assert.equal(state.nextRoundAt,null);
 now+=600000;await manager.tick();assert.equal(fetches,0);state=await control('pause');assert.equal(state.nextRoundAt,now+240000);
 // Restart retains an armed timer, rather than starting another five-minute countdown.
 manager.close();manager=createEventManager(config,dependencies);await manager.startClock();assert.equal((await manager.state()).nextRoundAt,state.nextRoundAt);
 now=state.nextRoundAt-1;await manager.tick();assert.equal(fetches,0);now++;const firstStart=now;await manager.tick();await manager.wait();state=await manager.state();
 const first=state.rounds[0];assert.equal(first.matches.length,2);assert.equal(fetches,5);assert.equal(state.nextRoundAt,firstStart+15*60000);
 assert.equal(state.summary.teams.reduce((n,t)=>n+t.wins,0),2);assert.notDeepEqual(first.matches[0].teamIds,first.matches[1].teamIds);
 for(const match of first.matches){const replay=await manager.replay(state.id,first.id,match.id);assert.equal(replay.considerComplexity,false);assert.equal(readReplay(replay).game.winner,0);}
 assert.ok(!JSON.stringify(state.summary).includes('function strategy'));assert.ok(!JSON.stringify(state.summary).includes('repository'));
 for(const count of [3,3]){now=state.nextRoundAt;await manager.tick();await manager.wait();state=await manager.state();assert.equal(state.rounds.at(-1).matches.length,count);}
 assert.equal(fetches,15);assert.equal(state.status,'complete');assert.equal(state.summary.rounds.length,3);assert.equal(state.rounds.flatMap(r=>r.matches).length,8);assert.ok(state.summary.winners.length);assert.equal(state.nextRoundAt,null);
 now+=3600000;await manager.tick();assert.equal(fetches,15);assert.equal((await manager.history()).length,3);
 const auth={username:'admin',salt:'test',hash:scryptSync('password','test',32).toString('hex'),origin:'https://example.test'},server=createAdminServer(config,auth);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port,headers={Authorization:'Basic '+Buffer.from('admin:password').toString('base64')};
 try{
  for(const path of ['/event/','/admin/event.html','/admin/arcade.html','/admin/watch.html'])assert.equal((await fetch(url+path)).status,404);
  for(const path of ['status','history','control'])assert.equal((await fetch(url+'/admin/api/'+path,{method:path==='control'?'POST':'GET'})).status,401);
  let admin=await(await fetch(url+'/admin/api/status',{headers})).json();assert.equal((await fetch(url+'/admin/api/control',{method:'POST',headers,body:'{}'})).status,403);
  const secure={...headers,Origin:auth.origin,'X-CSRF-Token':admin.csrf};
  assert.equal((await fetch(url+'/admin/api/settings',{method:'POST',headers:secure,body:JSON.stringify({revision:admin.revision,settings:{considerComplexity:true}})})).status,200);
  const summary=await(await fetch(url+'/viewer/api/event')).json();assert.equal(summary.rules.considerComplexity,true);assert.equal(summary.rounds.length,3);
  const recording=await(await fetch(url+'/viewer/api/event/replay?'+new URLSearchParams({event:state.id,round:first.id,battle:'0'}))).json();assert.equal(recording.rules.considerComplexity,false);assert.equal(recording.frames[0].players[0].analysis,undefined);
  const log=await(await fetch(url+'/admin/api/log?'+new URLSearchParams({session:first.id,battle:'0'}),{headers})).json();assert.ok(log.turns.some(t=>t.events.length));assert.equal(log.turns[0].decisions,undefined);
  admin=await(await fetch(url+'/admin/api/status',{headers})).json();assert.equal((await fetch(url+'/admin/api/control',{method:'POST',headers:secure,body:JSON.stringify({action:'reset',revision:admin.revision})})).status,200);
  assert.equal((await manager.state()).status,'idle');await assert.rejects(manager.replay(state.id,first.id,'0'),/no longer/);assert.ok((await manager.replay(state.id,first.id,'0',{historical:true})).turns.length);assert.equal((await manager.history()).length,3);
 }finally{await new Promise(resolve=>server.close(resolve));}
 // Rules freeze per round. Pause during computation defers the next countdown until Resume.
 let release,entered,calls=0;const gate=new Promise(r=>release=r),entry=new Promise(r=>entered=r);
 const frozen=createEventManager({...config,stateDirectory:join(temp,'frozen')},{...dependencies,play:async(_kind,ordered,_seed,options)=>{assert.equal(options.considerComplexity,false);if(!calls++){entered();await gate;}return {game:{winner:0,players:ordered.map(()=>({alive:true})),tick:1,reason:'fixture'},replay:{test:true}};}});
 await frozen.startClock();let f=await frozen.state();f=await frozen.control('start',f.revision);now=f.nextRoundAt;await frozen.tick();await entry;f=await frozen.state();f=await frozen.save({considerComplexity:true},f.revision);await frozen.control('pause',f.revision);release();await frozen.wait();f=await frozen.state();assert.equal(calls,2);assert.equal(f.status,'paused');assert.equal(f.remainingMs,15*60000);assert.equal(f.rounds[0].settings.considerComplexity,false);assert.equal(f.settings.considerComplexity,true);frozen.close();
 // A separate admin instance resets a running worker. No partial score or round leaks.
 let enteredReset;const enteredPromise=new Promise(r=>enteredReset=r),resetConfig={...config,stateDirectory:join(temp,'reset')};
 const worker=createEventManager(resetConfig,{...dependencies,play:async(_kind,_teams,_seed,{signal})=>{enteredReset();await new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(new Error('cancelled')),{once:true}));}}),adminManager=createEventManager(resetConfig,dependencies);
 await worker.startClock();f=await worker.state();f=await worker.control('start',f.revision);now=f.nextRoundAt;await worker.tick();await enteredPromise;f=await adminManager.state();await adminManager.control('reset',f.revision);await worker.tick();await worker.wait();f=await worker.state();assert.equal(f.status,'idle');assert.equal(f.rounds.length,0);assert.equal(f.roundInProgress,false);worker.close();adminManager.close();
 // GitHub outages pause with an explicit retry, without silently dropping a round.
 const failed=createEventManager({...config,stateDirectory:join(temp,'failed')},{...dependencies,discover:async()=>{throw new Error('GitHub unavailable');}});await failed.startClock();f=await failed.state();f=await failed.control('start',f.revision);now=f.nextRoundAt;await failed.tick();await failed.wait();f=await failed.state();assert.equal(f.status,'paused');assert.match(f.lastError,/GitHub/);failed.close();
 // v3 archives remain private history; the new event requires the host to press Start.
 const oldConfig={...config,stateDirectory:join(temp,'migration')};await mkdir(join(oldConfig.stateDirectory,'events'),{recursive:true});await writeFile(join(oldConfig.stateDirectory,'events/live.json'),JSON.stringify({version:3,id:'live',teams,rounds:[first],roundInProgress:true}));
 const beforeWorker=createEventManager(oldConfig,dependencies);let initial=await beforeWorker.state();await beforeWorker.control('start',initial.revision);assert.equal((await beforeWorker.history()).length,1);initial=await beforeWorker.state();await beforeWorker.control('reset',initial.revision);beforeWorker.close();
 const migrated=createEventManager(oldConfig,dependencies);await migrated.startClock();f=await migrated.state();assert.equal(f.version,4);assert.equal(f.status,'idle');assert.equal(f.rounds.length,0);assert.equal((await migrated.history()).length,1);
 await writeFile(join(oldConfig.stateDirectory,'events/live.json'),JSON.stringify({...f,status:'running',roundInProgress:true}));migrated.close();const restarted=createEventManager(oldConfig,dependencies);await restarted.startClock();assert.equal((await restarted.state()).status,'paused');assert.match((await restarted.state()).lastError,/restarted/);restarted.close();
 console.log('PASS: 5-team 2/3/3 battles, Start/Pause/Resume/Reset, timer persistence, fresh code each round, cumulative scores, all event replays, archived history, frozen rules, cross-process reset, failures/restart recovery and authenticated controls');
}finally{manager.close();await manager.wait();await rm(temp,{recursive:true,force:true});}
