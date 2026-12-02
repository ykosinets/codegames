import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {scryptSync} from 'node:crypto';
import {createEventManager,validateEvent} from './event.mjs';
import {normalizeRepository} from './team-repository.mjs';
import {createAdminServer} from './admin.mjs';
import {readReplay} from '../multiplayer/engines.mjs';
const temp=await mkdtemp(join(tmpdir(),'codegames-event-'));
const source='function strategy(state){if(state.self.id!==0)throw new Error("fixture");return {type:"wait"}}';
const config={stateDirectory:temp,bot:{command:process.execPath,args:[resolve('server/bot.mjs')],startupMs:5000,decisionMs:1000}};
assert.equal(normalizeRepository('https://github.com/example/repo.git/'),'https://github.com/example/repo');
for(const url of ['http://github.com/a/b','https://github.com.evil.test/a/b','https://user:password@github.com/a/b','https://github.com/a/b/tree/main','git@github.com:a/b','https://localhost/a/b','https://github.com/a/b?x=1'])assert.throws(()=>normalizeRepository(url));
let now=10000,fetches=0;
const fetched=async(_config,team)=>{fetches++;return {...team,source,commit:'a'.repeat(40)};};
const manager=createEventManager(config,{fetchTeam:fetched,now:()=>now});
try{
 const simultaneous=await Promise.all([manager.state(),manager.state()]);assert.equal(simultaneous[0].id,simultaneous[1].id);
 let state=simultaneous[0];assert.equal(state.teams.length,5);assert.equal(state.summary.teams.length,5);
 assert.ok(!JSON.stringify(state.summary).includes('function strategy'));assert.ok(!JSON.stringify(state.summary).includes('repository'));
 for(const settings of [{...state,intervalMinutes:0},{...state,mapsPerRound:0},{...state,teams:[state.teams[0]]},{...state,teams:state.teams.map(t=>({...t,name:'same'}))}])assert.throws(()=>validateEvent(settings));
 state=await manager.save({...state,intervalMinutes:1,roundLimit:2},state.revision);await assert.rejects(manager.save(state,'stale'),/Event changed/);
 state=await manager.check(state.revision);assert.equal(fetches,5);assert.equal(state.rounds.length,0);assert.ok(state.summary.teams.every(t=>t.points===0));fetches=0;
 state=await manager.countdown(state.revision,true);assert.equal(state.nextRoundAt,70000);
 now=69999;await manager.tick();assert.equal(fetches,0);
 now=70000;await manager.tick();await assert.rejects(manager.save(state,state.revision),/round is running/);await manager.wait();
 state=await manager.state();assert.equal(state.rounds.length,1);assert.equal(state.rounds[0].matches.length,5);assert.equal(fetches,5);assert.equal(state.nextRoundAt,130000);assert.ok(state.summary.teams.every(t=>t.points===1&&t.matches===5));
 assert.equal(state.rounds[0].teams[0].commit,'a'.repeat(40));
 assert.equal(new Set(state.rounds[0].matches.map(m=>m.teamIds[0])).size,5);
 for(const match of state.rounds[0].matches){const replay=await manager.replay(state.id,state.rounds[0].id,match.id);assert.equal(replay.considerComplexity,false);assert.equal(readReplay(replay).game.winner===null,null===match.winnerId);}
 await assert.rejects(manager.replay('old-event',state.rounds[0].id,'0'),/no longer/);await assert.rejects(manager.replay(state.id,state.rounds[0].id,'../0'),/not found/);
 await assert.rejects(manager.save({...state,teams:state.teams.slice(1)},state.revision),/roster is frozen/);
 state=await manager.countdown(state.revision,false);assert.equal(state.nextRoundAt,null);now=200000;await manager.tick();assert.equal(fetches,5);
 await manager.start(state.revision);await manager.wait();state=await manager.state();assert.equal(state.rounds.length,2);assert.equal(state.nextRoundAt,null);assert.equal(state.summary.complete,true);await assert.rejects(manager.start(state.revision),/Event complete/);
 const oldId=state.id;state=await manager.fresh(state,state.revision);assert.notEqual(state.id,oldId);assert.equal(state.rounds.length,0);assert.ok(await readFile(join(temp,'events',oldId+'.json'),'utf8'));
 // Public scoreboard and historical replay never expose sources or repository credentials.
 const auth={username:'admin',salt:'event-test',hash:scryptSync('password','event-test',32).toString('hex'),origin:'https://event.test'},server=createAdminServer(config,auth);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port,headers={Authorization:'Basic '+Buffer.from('admin:password').toString('base64')};
 try{assert.equal((await fetch(url+'/admin/api/event')).status,401);const admin=await(await fetch(url+'/admin/api/event',{headers})).json();const body=JSON.stringify({revision:admin.revision});assert.equal((await fetch(url+'/admin/api/event/run',{method:'POST',headers,body})).status,403);assert.equal((await fetch(url+'/admin/api/event/run',{method:'POST',headers:{...headers,Origin:auth.origin,'X-CSRF-Token':admin.csrf},body:JSON.stringify({revision:'stale'})})).status,409);const projector=await(await fetch(url+'/viewer/api/event')).json();assert.ok(!JSON.stringify(projector).includes('function strategy'));assert.equal(projector.id,state.id);assert.equal((await fetch(url+'/viewer/api/event/replay?event=other&round=x&battle=0')).status,409);}finally{await new Promise(resolve=>server.close(resolve));}
 // Cancel a round while its strategy process is running: no completed round, points or next deadline.
 const cancelConfig={...config,stateDirectory:join(temp,'cancel')};
 const cancelManager=createEventManager(cancelConfig,{fetchTeam:fetched,play:async(_kind,_teams,_seed,options)=>new Promise((_resolve,reject)=>{if(options.signal.aborted)reject(new Error('cancelled'));else options.signal.addEventListener('abort',()=>reject(new Error('cancelled')),{once:true});})});
 let cancelled=await cancelManager.state();await cancelManager.start(cancelled.revision);await cancelManager.cancel();await cancelManager.wait();cancelled=await cancelManager.state();assert.equal(cancelled.rounds.length,0);assert.ok(cancelled.summary.teams.every(t=>t.points===0));assert.equal(cancelled.clockEnabled,false);cancelManager.close();
 const failed=createEventManager({...config,stateDirectory:join(temp,'failed')},{fetchTeam:async()=>{throw new Error('GitHub unavailable');}});let fail=await failed.state();await failed.start(fail.revision);await failed.wait();fail=await failed.state();assert.equal(fail.rounds.length,0);assert.equal(fail.clockEnabled,false);assert.match(fail.lastError,/GitHub unavailable/);failed.close();
 // A restarted server must pause an interrupted round rather than score or silently rerun it.
 const interrupted={...state,roundInProgress:true,clockEnabled:true,nextRoundAt:1};await writeFile(join(temp,'events/current.json'),JSON.stringify(interrupted));const recovered=createEventManager(config);await recovered.startClock();const recoveredState=await recovered.state();assert.equal(recoveredState.clockEnabled,false);assert.equal(recoveredState.rounds.length,0);assert.match(recoveredState.lastError,/restarted/);recovered.close();
 console.log('PASS: five-team event, public fork validation, server countdown/deadline, one fetch per team, frozen commits, actual player-order rotations, full isolated-process rounds, replay round trips, scoring, roster lock, concurrent/stale requests, public redaction, CSRF/auth, cancellation, fetch failure and restart recovery');
}finally{manager.close();await rm(temp,{recursive:true,force:true});}
