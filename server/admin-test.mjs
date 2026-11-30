import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {scryptSync} from 'node:crypto';
import {createAdminServer} from './admin.mjs';
import {DEFAULT_SETTINGS,validateSettings,balancedGroups,scheduledSlot} from './settings.mjs';
import {playLeague} from './matches.mjs';
import {create,record,snapshot,games,readReplay} from '../multiplayer/engines.mjs';
assert.equal(DEFAULT_SETTINGS.activeGame,'tanks');
for(const invalid of [{activeGame:'invalid'},{intervalMinutes:0},{maxPlayersPerSession:1},{winsToWin:0},{unknown:true}])assert.throws(()=>validateSettings(invalid));
for(let n=2;n<50;n++)for(let cap=2;cap<12;cap++){const players=Array.from({length:n},(_,i)=>i),groups=balancedGroups(players,cap);assert.deepEqual(groups.flat(),players);assert.ok(groups.every(g=>g.length<=cap));assert.ok(Math.max(...groups.map(g=>g.length))-Math.min(...groups.map(g=>g.length))<=1);}
assert.equal(scheduledSlot(60,Date.parse('2026-11-30T12:59:59Z')),'20261130T1200Z');
assert.equal(scheduledSlot(15,Date.parse('2026-11-30T12:59:59Z')),'20261130T1245Z');
const source='function strategy(state){if(state.self.id===0)throw new Error("forfeit");return {type:"wait"}}';
const roster=Array.from({length:5},(_,i)=>({name:'bot'+i,source})),paths=[];
const grouped=await playLeague('tanks',roster,18,{winsToWin:1,maxPlayersPerSession:2,bot:{command:process.execPath,args:[resolve('server/bot.mjs')],startupMs:3000,decisionMs:1000}},async(index,played)=>{assert.ok(played.game.players.length<=2);assert.equal(readReplay(played.replay).game.winner,played.game.winner);paths.push(index);return '/replay/'+index;});
assert.equal(grouped.status,'complete');assert.equal(grouped.winners.length,1);assert.ok(grouped.sessions.some(s=>s.status==='bye'));assert.equal(new Set(paths).size,paths.length);
const directory=await mkdtemp(join(tmpdir(),'codegames-admin-')),salt='test-salt',password='test-password',auth={username:'admin',salt,hash:scryptSync(password,salt,32).toString('hex'),origin:'https://example.test'};
const server=createAdminServer({stateDirectory:directory},auth);await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port,headers={Authorization:'Basic '+Buffer.from('admin:'+password).toString('base64')};
try{
 assert.equal((await fetch(base+'/admin/')).status,401);
 const status=await (await fetch(base+'/admin/api/status',{headers})).json();assert.deepEqual(status.settings,DEFAULT_SETTINGS);
 const settings={...DEFAULT_SETTINGS,winsToWin:2},payload={settings,revision:status.revision};
 assert.equal((await fetch(base+'/admin/api/settings',{method:'POST',headers,body:JSON.stringify(payload)})).status,403);
 const saveHeaders={...headers,Origin:auth.origin,'X-CSRF-Token':status.csrf};
 assert.equal((await fetch(base+'/admin/api/settings',{method:'POST',headers:saveHeaders,body:JSON.stringify(payload)})).status,200);
 assert.equal((await fetch(base+'/admin/api/settings',{method:'POST',headers:saveHeaders,body:JSON.stringify(payload)})).status,409);
 assert.equal(JSON.parse(await readFile(join(directory,'settings.json'))).winsToWin,2);
 assert.equal((await fetch(base+'/admin/api/log?replay='+encodeURIComponent('/etc/passwd'),{headers})).status,400);
 assert.equal((await fetch(base+'/runs/index.json')).status,401);
 const folder=join(directory,'published/runs/20261130T1600Z/tanks');await mkdir(folder,{recursive:true});
 const sources=[source,source],game=create('tanks',42,['Alice','Bob'],sources),frames=[snapshot(game)];games.tanks.engine.step(game,[{type:'forfeit',reason:'fixture'},{type:'wait'}]);frames.push(snapshot(game));
 const file='/runs/20261130T1600Z/tanks/match-0001.json';await writeFile(join(folder,'match-0001.json'),JSON.stringify(record(game,sources,frames)));
 const latestFile='/runs/20261130T1600Z/tanks/match-0002.json';
 await writeFile(join(folder,'match-0002.json'),JSON.stringify({...record(game,sources,frames),names:['Latest','Other']}));
 await writeFile(join(directory,'published/index.json'),JSON.stringify({runs:[{slot:'20261130T1700Z',games:{tanks:{matches:[]}}},{slot:'20261130T1600Z',games:{tanks:{matches:[{replay:file},{replay:latestFile}]}}}]}));
 assert.equal((await fetch(base+'/viewer/api/latest?replay='+encodeURIComponent(file))).status,403);
 assert.equal((await fetch(base+'/admin/api/replay?replay='+encodeURIComponent(file))).status,401);
 assert.equal((await fetch(base+'/admin/watch.html?replay='+encodeURIComponent(file))).status,401);
 const archived=await (await fetch(base+'/admin/api/replay?replay='+encodeURIComponent(file),{headers})).json();assert.equal(archived.frames[0].names[0],'Alice');
 const history=await (await fetch(base+'/admin/api/status',{headers})).json();assert.equal(history.index.runs[1].games.tanks.matches.length,2);
 const viewer=await (await fetch(base+'/viewer/api/latest')).json();assert.equal(viewer.frames[0].names[0],'Latest');assert.equal(viewer.kind,'tanks');assert.equal(viewer.frames.length,2);assert.equal(viewer.frames[1].decisions,undefined);assert.equal(viewer.frames[1].events,undefined);assert.equal(viewer.frames[0].players[0].analysis,undefined);assert.ok(!JSON.stringify(viewer).includes('function strategy'));
 const log=await (await fetch(base+'/admin/api/log?replay='+encodeURIComponent(file),{headers})).json();assert.equal(log.turns.length,2);assert.ok(log.turns[1].events.length);assert.equal(log.kind,'tanks');assert.equal(log.turns[1].decisions,undefined);
 // New map replays carry a version; historical multiplayer files default to v3.
 const historical=create('tanks',42,['Alice','Bob'],sources,0,undefined,undefined,3),data=record(historical,sources,[snapshot(historical)]);delete data.tankVersion;assert.deepEqual(readReplay(data).game.map,historical.map);
}finally{await new Promise(resolve=>server.close(resolve));await rm(directory,{recursive:true,force:true});}
console.log('PASS: settings validation, interval slots, balanced elimination groups/byes, authenticated admin, CSRF, revisions, protected raw replays, latest-only public frames, authenticated historical playback, full logs and historical tank replay maps');
