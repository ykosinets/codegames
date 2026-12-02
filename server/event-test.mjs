import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {scryptSync} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {createEventManager,validateEvent,nextBattleAt} from './event.mjs';
import {DEFAULT_SETTINGS} from './settings.mjs';
import {normalizeRepository,discoverTeams} from './team-repository.mjs';
import {createAdminServer} from './admin.mjs';
import {readReplay} from '../multiplayer/engines.mjs';
const temp=await mkdtemp(join(tmpdir(),'battle-code-unified-')),teams=Array.from({length:5},(_,i)=>({id:'github-'+(100+i),name:'owner-'+i,repository:'https://github.com/owner-'+i+'/battle-code-strategy'}));
const source='function strategy(state){if(state.self.id!==0)throw new Error("fixture");return {type:"wait"}}',config={stateDirectory:temp,bot:{command:process.execPath,args:[resolve('server/bot.mjs')],startupMs:5000,decisionMs:1000}};
assert.equal(normalizeRepository('https://github.com/example/repo.git/'),'https://github.com/example/repo');
for(const url of ['http://github.com/a/b','https://github.com.evil.test/a/b','https://user:password@github.com/a/b','https://github.com/a/b/tree/main','git@github.com:a/b','https://localhost/a/b','https://github.com/a/b?x=1'])assert.throws(()=>normalizeRepository(url));
let pages=0;const forks=await discoverTeams({request:async url=>{pages++;assert.ok(url.includes('page='+pages));return {ok:true,json:async()=>pages===1?Array.from({length:100},(_,i)=>({id:i,fork:true,owner:{login:'owner-'+i},html_url:'https://github.com/owner-'+i+'/fork'})):[{id:101,fork:true,owner:{login:'owner-0'},html_url:'https://github.com/owner-0/duplicate'}]};}});assert.equal(forks.length,100);assert.equal(pages,2);
await assert.rejects(discoverTeams({request:async()=>({ok:false,status:403})}),/HTTP 403/);
let now=Date.UTC(2026,11,2,10,17),fetches=0;
const fetched=async(_config,team)=>{fetches++;return {...team,source,commit:'a'.repeat(40)};},dependencies={fetchTeam:fetched,discover:async()=>teams,now:()=>now};
let manager=createEventManager(config,dependencies);
try{
 assert.deepEqual(DEFAULT_SETTINGS,{activeGame:'tanks',intervalMinutes:30,maxPlayersPerSession:0,winsToWin:10,considerComplexity:false});
 for(const [minute,next]of [[0,30],[17,30],[30,60],[59,60]])assert.equal(nextBattleAt(Date.UTC(2026,11,2,10,minute)),Date.UTC(2026,11,2,10,next));
 assert.equal(nextBattleAt(Date.UTC(2026,11,2,10,17),15),Date.UTC(2026,11,2,10,30));
 for(const settings of [{intervalMinutes:0},{maxPlayersPerSession:1},{winsToWin:0},{considerComplexity:'false'},{activeGame:'snake'},{roundLimit:5}])assert.throws(()=>validateEvent(settings));
 let state=await manager.state();assert.equal(state.teams.length,0);assert.deepEqual(state.settings,DEFAULT_SETTINGS);
 await manager.startClock();state=await manager.state();assert.equal(state.version,3);assert.equal(state.teams.length,5);assert.equal(fetches,0);
 state=await manager.save({...state.settings,winsToWin:2},state.revision);await assert.rejects(manager.save(state.settings,'stale'),/Settings changed/);
 now=Date.UTC(2026,11,2,10,29,59);await manager.tick();assert.equal(fetches,0);now+=1000;await manager.tick();await manager.wait();state=await manager.state();
 const first=state.rounds[0];assert.equal(first.matches.length,6);assert.equal(fetches,5);assert.equal(first.competition.status,'complete');assert.deepEqual(first.competition.winners,['owner-0']);assert.equal(state.nextRoundAt,Date.UTC(2026,11,2,11));
 assert.equal(state.summary.teams.find(t=>t.name==='owner-0').wins,2);assert.equal(new Set(first.matches.slice(0,5).map(m=>m.teamIds[0])).size,5);
 for(const match of first.matches){const replay=await manager.replay(state.id,first.id,match.id);assert.equal(replay.considerComplexity,false);assert.equal(readReplay(replay).game.winner,0);assert.equal(match.label,String(Number(match.id)+1));}
 assert.ok(!JSON.stringify(state.summary).includes('function strategy'));assert.ok(!JSON.stringify(state.summary).includes('repository'));assert.equal((await manager.history()).length,1);
 // Changing the one interval control realigns the actual worker deadline.
 state=await manager.save({...state.settings,intervalMinutes:15},state.revision);assert.equal(state.nextRoundAt,Date.UTC(2026,11,2,10,45));manager.close();manager=createEventManager(config,dependencies);await manager.startClock();assert.equal(fetches,5);
 now=Date.UTC(2026,11,2,10,45);await manager.tick();await manager.wait();state=await manager.state();assert.equal(fetches,10);assert.equal(state.rounds.length,1);assert.notEqual(state.rounds[0].id,first.id);assert.equal(state.nextRoundAt,Date.UTC(2026,11,2,11));
 await assert.rejects(manager.replay(state.id,first.id,'0'),/newer session/);assert.ok((await manager.replay(state.id,first.id,'0',{historical:true})).turns.length);await assert.rejects(manager.replay(state.id,state.rounds[0].id,'../0'),/not found/);
 const auth={username:'admin',salt:'test',hash:scryptSync('password','test',32).toString('hex'),origin:'https://example.test'},server=createAdminServer(config,auth);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port,headers={Authorization:'Basic '+Buffer.from('admin:password').toString('base64')};
 try{
  for(const path of ['/event/','/event/index.html','/event/practice.js','/event/worker.js','/admin/event.html','/admin/arcade.html','/admin/watch.html','/admin/demos/battle-code-demo.html'])assert.equal((await fetch(url+path)).status,404);
  for(const [path,target]of [['/event/projector.html','/'],['/event/instructions.html','/instructions.html']]){const response=await fetch(url+path,{redirect:'manual'});assert.equal(response.status,301);assert.equal(response.headers.get('location'),target);}
  assert.equal((await fetch(url+'/admin/api/status')).status,401);assert.equal((await fetch(url+'/admin/api/history')).status,401);
  let admin=await(await fetch(url+'/admin/api/status',{headers})).json();assert.equal((await fetch(url+'/admin/api/settings',{method:'POST',headers,body:'{}'})).status,403);
  const secure={...headers,Origin:auth.origin,'X-CSRF-Token':admin.csrf};
  assert.equal((await fetch(url+'/admin/api/settings',{method:'POST',headers:secure,body:JSON.stringify({revision:admin.revision,settings:{...admin.settings,activeGame:'fight'}})})).status,400);
  assert.equal((await fetch(url+'/admin/api/settings',{method:'POST',headers:secure,body:JSON.stringify({revision:admin.revision,settings:{...admin.settings,winsToWin:3,considerComplexity:true}})})).status,200);
  assert.equal((await fetch(url+'/admin/api/event',{headers})).status,404);
  const summary=await(await fetch(url+'/viewer/api/event')).json();assert.equal(summary.rules.considerComplexity,true);assert.equal(summary.rounds.length,1);
  const session=summary.rounds[0],recording=await(await fetch(url+'/viewer/api/event/replay?'+new URLSearchParams({event:'live',round:session.id,battle:'0'}))).json();assert.equal(recording.rules.considerComplexity,false);assert.equal(recording.frames[0].players[0].analysis,undefined);
  const history=await(await fetch(url+'/admin/api/history',{headers})).json();assert.equal(history.sessions.length,2);
  const log=await(await fetch(url+'/admin/api/log?'+new URLSearchParams({session:first.id,battle:'0'}),{headers})).json();assert.ok(log.turns.some(t=>t.events.length));assert.equal(log.turns[0].decisions,undefined);
 }finally{await new Promise(resolve=>server.close(resolve));}
 // Group limits, win targets and complexity are passed into the same series runner.
 let groupNow=Date.UTC(2026,11,2,10,17),calls=[];
 const group=createEventManager({...config,stateDirectory:join(temp,'group')},{now:()=>groupNow,discover:async()=>teams,fetchTeam:fetched,play:async(_kind,ordered,seed,options)=>{assert.ok(ordered.length<=2);assert.equal(options.considerComplexity,true);calls.push({seed,names:ordered.map(t=>t.name)});return {game:{names:ordered.map(t=>t.name),winner:0,players:ordered.map(()=>({alive:true})),tick:1,reason:'fixture'},replay:{test:true}};}});
 await group.startClock();let g=await group.state();await group.save({...g.settings,maxPlayersPerSession:2,winsToWin:1,considerComplexity:true},g.revision);groupNow=Date.UTC(2026,11,2,10,30);await group.tick();await group.wait();g=await group.state();assert.equal(g.lastError,null);assert.equal(g.rounds[0].competition.format,'group-elimination');assert.equal(g.rounds[0].competition.winners.length,1);assert.equal(calls.length,4);assert.equal(new Set(calls.map(c=>c.seed)).size,4);assert.ok(g.rounds[0].matches.some(m=>m.round>1));group.close();
 let drawNow=Date.UTC(2026,11,2,10,17),draws=0;
 const draw=createEventManager({...config,stateDirectory:join(temp,'draw')},{now:()=>drawNow,discover:async()=>teams,fetchTeam:fetched,play:async(_kind,ordered)=>{draws++;return {game:{names:ordered.map(t=>t.name),winner:null,players:ordered.map((_,i)=>({alive:i!==0})),tick:400,reason:'turn limit'},replay:{test:true}};}});
 await draw.startClock();g=await draw.state();await draw.save({...g.settings,winsToWin:1},g.revision);drawNow=Date.UTC(2026,11,2,10,30);await draw.tick();await draw.wait();g=await draw.state();assert.equal(draws,20);assert.equal(g.rounds[0].competition.status,'draw-limit');assert.ok(g.summary.teams.every(t=>t.wins===0&&t.draws===16&&t.losses===4));draw.close();
 // Saving while a series runs must not change that series' frozen rules or win target.
 let frozenNow=Date.UTC(2026,11,2,10,17),releaseFirst,enteredFirst;
 const gate=new Promise(resolve=>releaseFirst=resolve),entered=new Promise(resolve=>enteredFirst=resolve);let frozenCalls=0;
 const frozen=createEventManager({...config,stateDirectory:join(temp,'frozen')},{now:()=>frozenNow,discover:async()=>teams.slice(0,2),fetchTeam:fetched,play:async(_kind,ordered,_seed,options)=>{frozenCalls++;assert.equal(options.considerComplexity,false);if(frozenCalls===1){enteredFirst();await gate;}return {game:{names:ordered.map(t=>t.name),winner:0,players:ordered.map(()=>({alive:true})),tick:1,reason:'fixture'},replay:{test:true}};}});
 await frozen.startClock();let frozenState=await frozen.state();await frozen.save({...frozenState.settings,winsToWin:2},frozenState.revision);frozenNow=Date.UTC(2026,11,2,10,30);await frozen.tick();await entered;frozenState=await frozen.state();await frozen.save({...frozenState.settings,winsToWin:1,considerComplexity:true},frozenState.revision);releaseFirst();await frozen.wait();frozenState=await frozen.state();assert.equal(frozenCalls,3);assert.equal(frozenState.rounds[0].settings.winsToWin,2);assert.equal(frozenState.settings.winsToWin,1);assert.equal(frozenState.settings.considerComplexity,true);frozen.close();
 // Upgrade the old split settings exactly once, preserving completed session metadata.
 const migratedConfig={...config,stateDirectory:join(temp,'migration'),league:{activeGame:'fight',intervalMinutes:60,maxPlayersPerSession:8,winsToWin:3,considerComplexity:true}};await mkdir(join(migratedConfig.stateDirectory,'events'),{recursive:true});
 await writeFile(join(migratedConfig.stateDirectory,'settings.json'),JSON.stringify({...DEFAULT_SETTINGS,intervalMinutes:60,maxPlayersPerSession:8,winsToWin:3,considerComplexity:true}));
 await writeFile(join(migratedConfig.stateDirectory,'events/live.json'),JSON.stringify({version:2,id:'live',roundLimit:5,randomMaps:false,nextRoundAt:1,lastError:'Retired fixed-schedule status',teams,rounds:[first]}));
 const migrated=createEventManager(migratedConfig,{...dependencies,now:()=>Date.UTC(2026,11,2,10,17)});await migrated.startClock();const migratedState=await migrated.state();assert.deepEqual(migratedState.settings,DEFAULT_SETTINGS);assert.equal(migratedState.rounds[0].id,first.id);assert.equal(migratedState.version,3);assert.equal(migratedState.lastError,null);assert.equal(migratedState.nextRoundAt,Date.UTC(2026,11,2,10,30));migrated.close();await rm(join(migratedConfig.stateDirectory,'settings.json'));assert.deepEqual((await migrated.state()).settings,DEFAULT_SETTINGS);
 const legacyConfig=join(temp,'legacy-config.json');await writeFile(legacyConfig,JSON.stringify({stateDirectory:migratedConfig.stateDirectory}));
 const guarded=JSON.parse(execFileSync(process.execPath,[resolve('server/run.mjs')],{env:{...process.env,CODEGAMES_CONFIG:legacyConfig},encoding:'utf8'}));assert.equal(guarded.status,'managed-by-event-worker');
 let failureNow=Date.UTC(2026,11,2,10,17);const failed=createEventManager({...config,stateDirectory:join(temp,'failed')},{...dependencies,now:()=>failureNow,discover:async()=>{throw new Error('GitHub unavailable');}});await failed.startClock();failureNow=Date.UTC(2026,11,2,10,30);await failed.tick();await failed.wait();assert.equal((await failed.state()).nextRoundAt,Date.UTC(2026,11,2,11));failed.close();
 manager.close();await writeFile(join(temp,'events/live.json'),JSON.stringify({...state,roundInProgress:true}));manager=createEventManager(config,dependencies);await manager.startClock();assert.equal((await manager.state()).roundInProgress,false);assert.match((await manager.state()).lastError,/restarted/);
 console.log('PASS: unified defaults and settings, GitHub discovery, aligned configurable deadlines, unchanged commits, first-to-wins series, actual player-order rotation, W/D/L, championship groups/byes, bounded draws, complexity, latest-only public replay, private history/logs, authentication/CSRF, retired routes and restart recovery');
}finally{manager.close();await manager.wait();await rm(temp,{recursive:true,force:true});}
