import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {scryptSync} from 'node:crypto';
import {createEventManager,validateEvent,nextBattleAt} from './event.mjs';
import {normalizeRepository,discoverTeams} from './team-repository.mjs';
import {createAdminServer} from './admin.mjs';
import {readReplay} from '../multiplayer/engines.mjs';
const temp=await mkdtemp(join(tmpdir(),'codegames-half-hour-'));
const teams=Array.from({length:5},(_,i)=>({id:'github-'+(100+i),name:'owner-'+i,repository:'https://github.com/owner-'+i+'/battle-code-strategy'}));
const source='function strategy(state){if(state.self.id!==0)throw new Error("fixture");return {type:"wait"}}';
const config={stateDirectory:temp,bot:{command:process.execPath,args:[resolve('server/bot.mjs')],startupMs:5000,decisionMs:1000}};
assert.equal(normalizeRepository('https://github.com/example/repo.git/'),'https://github.com/example/repo');
for(const url of ['http://github.com/a/b','https://github.com.evil.test/a/b','https://user:password@github.com/a/b','https://github.com/a/b/tree/main','git@github.com:a/b','https://localhost/a/b','https://github.com/a/b?x=1'])assert.throws(()=>normalizeRepository(url));
// Names come exclusively from GitHub owners. Pagination and duplicate owners are handled.
let pages=0;
const forks=await discoverTeams({request:async url=>{pages++;assert.ok(url.includes('page='+pages));return {ok:true,json:async()=>pages===1?Array.from({length:100},(_,i)=>({id:i,fork:true,owner:{login:'owner-'+i},html_url:'https://github.com/owner-'+i+'/fork'})):[{id:101,fork:true,owner:{login:'owner-0'},html_url:'https://github.com/owner-0/duplicate'},{id:102,fork:false,owner:{login:'ignored'},html_url:'https://github.com/ignored/not-fork'}]};}});
assert.equal(forks.length,100);assert.equal(pages,2);assert.equal(forks.find(t=>t.id==='github-0').name,'owner-0');
await assert.rejects(discoverTeams({request:async()=>({ok:false,status:403})}),/HTTP 403/);
let now=Date.UTC(2026,11,2,10,17),fetches=0,discoveries=0;
const fetched=async(_config,team)=>{fetches++;return {...team,source,commit:'a'.repeat(40)};};
const dependencies={fetchTeam:fetched,discover:async()=>{discoveries++;return teams;},now:()=>now};
let manager=createEventManager(config,dependencies);
try{
 for(const [minute,next] of [[0,30],[17,30],[30,60],[59,60]])assert.equal(nextBattleAt(Date.UTC(2026,11,2,10,minute)),Date.UTC(2026,11,2,10,next));
 for(const settings of [{roundLimit:0,randomMaps:true},{roundLimit:21,randomMaps:true},{roundLimit:5,randomMaps:'true'}])assert.throws(()=>validateEvent(settings));
 let state=await manager.state();assert.equal(state.teams.length,0);assert.equal(state.nextRoundAt,Date.UTC(2026,11,2,10,30));
 await manager.startClock();state=await manager.state();assert.equal(state.teams.length,5);assert.equal(fetches,0);
 state=await manager.save({roundLimit:5,randomMaps:false},state.revision);await assert.rejects(manager.save({roundLimit:3,randomMaps:true},'stale'),/Settings changed/);
 now=Date.UTC(2026,11,2,10,29,59);await manager.tick();assert.equal(fetches,0);
 now+=1000;await manager.tick();await manager.wait();state=await manager.state();
 assert.equal(state.rounds.length,1);assert.equal(state.rounds[0].matches.length,5);assert.equal(fetches,5);assert.equal(state.nextRoundAt,Date.UTC(2026,11,2,11));
 assert.ok(state.summary.teams.every(t=>t.wins===1&&t.draws===0&&t.losses===4));
 assert.equal(new Set(state.rounds[0].matches.map(m=>m.teamIds[0])).size,5);
 for(const match of state.rounds[0].matches){const replay=await manager.replay(state.id,state.rounds[0].id,match.id);assert.equal(replay.considerComplexity,false);assert.equal(readReplay(replay).game.winner,0);assert.equal(match.label,String(Number(match.id)+1));}
 assert.equal(state.rounds[0].teams[0].commit,'a'.repeat(40));
 assert.ok(!JSON.stringify(state.summary).includes('function strategy'));assert.ok(!JSON.stringify(state.summary).includes('repository'));
 const previousId=state.rounds[0].id;await manager.tick();assert.equal(fetches,5);manager.close();
 // Restart preserves the wall-clock deadline; unchanged commits still run at the next slot.
 manager=createEventManager(config,dependencies);await manager.startClock();assert.equal(fetches,5);
 now=Date.UTC(2026,11,2,11);await manager.tick();await manager.wait();state=await manager.state();assert.equal(fetches,10);assert.equal(state.rounds.length,1);assert.notEqual(state.rounds[0].id,previousId);assert.equal(state.rounds[0].number,2);
 assert.ok(await readFile(join(temp,'events','session-'+previousId+'.json'),'utf8'));
 await assert.rejects(manager.replay(state.id,previousId,'0'),/newer session/);await assert.rejects(manager.replay(state.id,state.rounds[0].id,'../0'),/not found/);
 // Auth, CSRF and removed manual/timer actions.
 const auth={username:'admin',salt:'event-test',hash:scryptSync('password','event-test',32).toString('hex'),origin:'https://event.test'},server=createAdminServer(config,auth);
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const url='http://127.0.0.1:'+server.address().port,headers={Authorization:'Basic '+Buffer.from('admin:password').toString('base64')};
 try{
  assert.equal((await fetch(url+'/admin/api/event')).status,401);const admin=await(await fetch(url+'/admin/api/event',{headers})).json();
  assert.equal((await fetch(url+'/admin/api/event/save',{method:'POST',headers,body:'{}'})).status,403);
  const secure={...headers,Origin:auth.origin,'X-CSRF-Token':admin.csrf};
  for(const action of ['run','new','cancel','countdown','pause','check'])assert.equal((await fetch(url+'/admin/api/event/'+action,{method:'POST',headers:secure,body:'{}'})).status,404);
  assert.equal((await fetch(url+'/admin/api/event/save',{method:'POST',headers:secure,body:JSON.stringify({revision:admin.revision,event:{roundLimit:3,randomMaps:true}})})).status,200);
  const summary=await(await fetch(url+'/viewer/api/event')).json();assert.ok(!JSON.stringify(summary).includes('function strategy'));assert.equal(summary.rounds.length,1);
 }finally{await new Promise(resolve=>server.close(resolve));}
 // Random maps produce distinct seeds. Source is fetched only once per team per batch.
 let fakeNow=Date.UTC(2026,11,2,10,17),captured=[],roster=teams;
 const fakeConfig={...config,stateDirectory:join(temp,'fake')};
 const fake=createEventManager(fakeConfig,{now:()=>fakeNow,discover:async()=>roster,fetchTeam:fetched,play:async(_kind,ordered,seed,options)=>{captured.push(seed);assert.equal(options.considerComplexity,false);return {game:{winner:null,players:ordered.map((_,i)=>({alive:i!==0})),tick:400,reason:'Turn limit'},replay:{test:true}};}});
 await fake.startClock();fakeNow=Date.UTC(2026,11,2,10,30);await fake.tick();await fake.wait();let f=await fake.state();assert.equal(captured.length,5);assert.equal(new Set(captured).size,5);assert.ok(f.summary.teams.every(t=>t.draws===4&&t.losses===1));
 f=await fake.save({roundLimit:2,randomMaps:false},f.revision);captured=[];roster=teams.slice(0,3);fakeNow=Date.UTC(2026,11,2,11);await fake.tick();await fake.wait();f=await fake.state();assert.equal(f.teams.length,3);assert.deepEqual(captured,[42,42]);assert.equal(f.rounds[0].matches.length,2);fake.close();
 // An unreachable fork forfeits only that team; the other committed strategies still play.
 let unavailableNow=Date.UTC(2026,11,2,10,17),sawForfeit=false;
 const unavailable=createEventManager({...config,stateDirectory:join(temp,'unavailable')},{now:()=>unavailableNow,discover:async()=>teams.slice(0,2),fetchTeam:async(c,t)=>{if(t.id===teams[0].id)throw new Error('main branch unavailable');return fetched(c,t);},play:async(_kind,ordered)=>{sawForfeit=ordered.some(t=>t.strategyError==='main branch unavailable'&&t.source.includes('Unable to fetch main'));return {game:{winner:null,players:ordered.map(()=>({alive:true})),tick:400,reason:'Turn limit'},replay:{test:true}};}});
 await unavailable.startClock();unavailableNow=Date.UTC(2026,11,2,10,30);await unavailable.tick();await unavailable.wait();assert.equal((await unavailable.state()).rounds[0].matches.length,5);assert.equal(sawForfeit,true);unavailable.close();
 // A discovery outage does not pause the fixed schedule. No partial scores are published.
 let failureNow=Date.UTC(2026,11,2,10,17);
 const failed=createEventManager({...config,stateDirectory:join(temp,'failed')},{...dependencies,now:()=>failureNow,discover:async()=>{throw new Error('GitHub unavailable');}});
 await failed.startClock();failureNow=Date.UTC(2026,11,2,10,30);await failed.tick();await failed.wait();const fail=await failed.state();assert.equal(fail.rounds.length,0);assert.match(fail.lastError,/GitHub unavailable/);assert.equal(fail.nextRoundAt,Date.UTC(2026,11,2,11));failed.close();
 // Interrupted work is discarded without disabling the next wall-clock slot.
 manager.close();await writeFile(join(temp,'events/live.json'),JSON.stringify({...state,roundInProgress:true}));manager=createEventManager(config,dependencies);await manager.startClock();const recovered=await manager.state();assert.equal(recovered.roundInProgress,false);assert.match(recovered.lastError,/restarted/);assert.equal(recovered.nextRoundAt,Date.UTC(2026,11,2,11,30));
 console.log('PASS: GitHub fork discovery, owner names, half-hour wall clock, unchanged commits, five-team five-battle batches, source snapshots, initiative rotation, W/D/L, latest-session privacy, random/fixed maps, settings auth/CSRF, removed manual controls and restart/outage recovery');
}finally{manager.close();await manager.wait();await rm(temp,{recursive:true,force:true});}
