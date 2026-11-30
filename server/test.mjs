import assert from 'node:assert/strict';
import {mkdtemp,mkdir,writeFile,readFile,rm,chmod} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {strategyIdentity,validateSource,validateOwnership} from '../scripts/validate-strategies.mjs';
import {BotClient} from './bot-client.mjs';
import {playMatch,playLeague} from './matches.mjs';
import {run} from './run.mjs';
import {runFingerprint} from './change-detection.mjs';
import {saveSettings} from './settings.mjs';
import {readReplay} from '../multiplayer/engines.mjs';
import {importReplay} from '../fighting/engine.mjs';
assert.deepEqual(strategyIdentity('strategies/snake/alice.js'),{game:'snake',login:'alice'});
for(const path of ['strategies/snake/../alice.js','strategies/snake/Alice.js','server/bot.mjs','strategies/snake/a--b.js'])assert.throws(()=>strategyIdentity(path));
validateOwnership(['strategies/snake/alice.js','strategies/fight/alice.js'],'Alice');
assert.throws(()=>validateOwnership(['strategies/snake/bob.js'],'alice'));
assert.throws(()=>validateOwnership(['server/bot.mjs'],'alice'));
assert.throws(()=>validateSource('function broken( '));
const botOptions={command:process.execPath,args:[resolve('server/bot.mjs')],startupMs:3000,decisionMs:1000};
let bot=new BotClient(botOptions);
await bot.init('function strategy(state){memory.n=(memory.n||0)+1;return {type:"punch",n:memory.n};}',1);
assert.equal((await bot.tick({})).action.n,1);assert.equal((await bot.tick({})).action.n,2);bot.close();
bot=new BotClient(botOptions);
await bot.init('const memory={n:0};const seed=7;function strategy(state){memory.n++;state.memory.n=(state.memory.n||0)+1;return {type:"punch",n:memory.n,saved:state.memory.n,seed}}',1);
assert.equal((await bot.tick({})).action.n,1);assert.equal((await bot.tick({})).action.saved,2);bot.close();
bot=new BotClient(botOptions);await bot.init('function strategy(){while(true){}}',1);await assert.rejects(bot.tick({}),/timed out/);bot.close();
bot=new BotClient(botOptions);await bot.init('function strategy(){return {type:typeof process+typeof require}}',1);assert.equal((await bot.tick({})).action.type,'undefinedundefined');bot.close();
const pair=[{name:'alice',source:'function strategy(){return {type:"kick"}}'},{name:'bob',source:'function strategy(){return {type:"punch"}}'}];
let result=await playMatch('fight',pair,42,{bot:botOptions});assert.ok(result.game.done);assert.equal(importReplay(result.replay).game.winner,result.game.winner);
result=await playMatch('fight',[{name:'alice',source:'function strategy(){while(true){}}'},pair[1]],42,{bot:botOptions});assert.equal(result.game.winner,1);assert.equal(importReplay(result.replay).game.winner,1);
result=await playMatch('snake',pair.map(p=>({...p,source:'function strategy(){return {turn:"left",bomb:true}}'})),42,{bot:botOptions});assert.ok(result.game.done);assert.equal(readReplay(result.replay).game.reason,result.game.reason);
for(const kind of ['capture','tanks']){
 const participants=pair.map((player,i)=>({...player,source:i===0?'function strategy(state){if(state.tick>0)throw new Error("test failure");return {type:"wait"}}':'function strategy(){return {type:"wait"}}'}));
 const played=await playMatch(kind,participants,42,{bot:botOptions});
 assert.equal(played.game.tick,2);assert.equal(played.game.winner,1);
 assert.equal(readReplay(played.replay).game.winner,1);
}
for(const kind of ['tanks','fight']){
 const players=[{name:'simple',source:'function strategy(){return {type:"'+(kind==='fight'?'punch':'wait')+'"}}'},{name:'complex',source:'function strategy(state){for(let i=0;i<3;i++){if(i===2&&state.tick>0)throw new Error("fixture")}return {type:"'+(kind==='fight'?'kick':'wait')+'"}}'}];
 const played=await playMatch(kind,players,42,{bot:botOptions,considerComplexity:false});
 const restored=(kind==='fight'?importReplay:readReplay)(played.replay);
 assert.equal(played.replay.considerComplexity,false);
 assert.deepEqual(restored.game.players.map(p=>[p.hp,p.alive,p.analysis.score,p.analysis.critChance]),played.game.players.map(p=>[p.hp,p.alive,p.analysis.score,p.analysis.critChance]));
 assert.equal(restored.game.winner,played.game.winner);
 assert.equal(restored.game.considerComplexity,false);
 assert.notEqual(played.game.players[0].analysis.score,played.game.players[1].analysis.score);
 assert.ok(played.game.players.every(p=>kind==='fight'?p.analysis.critChance===.35:p.speed===1));
 const legacy={...played.replay};delete legacy.considerComplexity;
 const weighted=(kind==='fight'?importReplay:readReplay)(legacy).game;
 assert.equal(weighted.considerComplexity,true);
 assert.notEqual(kind==='fight'?weighted.players[0].analysis.critChance:weighted.players[0].speed,kind==='fight'?weighted.players[1].analysis.critChance:weighted.players[1].speed);
 assert.throws(()=>(kind==='fight'?importReplay:readReplay)({...played.replay,considerComplexity:'false'}));
}
const tournament=await playLeague('fight',[...pair,{name:'charlie',source:pair[0].source}],42,{bot:botOptions},async index=>'replay-'+index);
assert.equal(tournament.matches.length,3);assert.equal(tournament.standings.reduce((sum,p)=>sum+p.played,0),6);
const temporary=await mkdtemp(join(tmpdir(),'codegames-test-'));
try{
 const checkout=join(temporary,'checkout');await mkdir(checkout);
 const git=(...args)=>execFileSync('git',['-C',checkout,...args],{stdio:'pipe',encoding:'utf8'});
 git('init');git('config','user.name','Test');git('config','user.email','test@example.invalid');
 await mkdir(join(checkout,'strategies/fight'),{recursive:true});
 for(const p of pair)await writeFile(join(checkout,'strategies/fight',p.name+'.js'),p.source);
 git('add','.');git('commit','-m','Test registry');
 const state=join(temporary,'state');await mkdir(state);execFileSync('git',['init','--bare',join(state,'strategies.git')],{stdio:'pipe'});
 execFileSync('git',['--git-dir',join(state,'strategies.git'),'fetch',checkout,'HEAD'],{stdio:'pipe'});
 const config={repository:'https://github.com/example/example.git',branch:'main',stateDirectory:state,demoFallback:false,league:{activeGame:'fight'},bot:botOptions};
 const completed=await run(config,{slot:'20261130T1500Z',fetch:false});assert.equal(completed.games.fight.status,'complete');assert.deepEqual(Object.keys(completed.games),['fight']);
 assert.equal((await run(config,{slot:completed.slot,fetch:false})).status,'already-published');
 const index=JSON.parse(await readFile(join(state,'published/index.json')));assert.equal(index.runs.length,1);assert.equal(index.runs[0].slot,completed.slot);
 const replay=JSON.parse(await readFile(join(state,'published',completed.games.fight.matches[0].replay)));assert.ok(importReplay(replay).game.done);
 assert.match(completed.inputFingerprint,/^v1:[a-f0-9]{64}$/);
 assert.equal(runFingerprint({...config,bot:Object.fromEntries(Object.entries(botOptions).reverse())},completed.settings,[...pair].reverse(),completed.engineRelease),completed.inputFingerprint);
 assert.notEqual(runFingerprint(config,{...completed.settings,winsToWin:4},pair,completed.engineRelease),completed.inputFingerprint);
 assert.notEqual(runFingerprint(config,completed.settings,pair,'new-engine-release'),completed.inputFingerprint);
 assert.notEqual(runFingerprint({...config,bot:{...botOptions,decisionMs:999}},completed.settings,pair,completed.engineRelease),completed.inputFingerprint);
 assert.notEqual(runFingerprint(config,completed.settings,pair.slice(0,1),completed.engineRelease),completed.inputFingerprint);
 const skipped=await run(config,{slot:'20261130T1600Z',fetch:false});assert.equal(skipped.status,'no-changes');assert.equal(skipped.previousSlot,completed.slot);
 assert.equal((await run(config,{slot:skipped.slot,fetch:false})).cached,true);
 await assert.rejects(readFile(join(state,'published/runs',skipped.slot,'manifest.json')),{code:'ENOENT'});
 assert.equal(JSON.parse(await readFile(join(state,'published/index.json'))).runs.length,1);
 const accept=()=>execFileSync('git',['--git-dir',join(state,'strategies.git'),'fetch',checkout,'HEAD'],{stdio:'pipe'});
 await writeFile(join(checkout,'README.md'),'Documentation update');await mkdir(join(checkout,'strategies/snake'),{recursive:true});await writeFile(join(checkout,'strategies/snake/charlie.js'),'function strategy(){return {turn:"forward"}}');
 git('add','.');git('commit','-m','Docs and inactive game');accept();
 const unrelated=await run(config,{slot:'20261130T1700Z',fetch:false});assert.equal(unrelated.status,'no-changes');assert.notEqual(unrelated.commit,completed.commit);
 await writeFile(join(checkout,'strategies/fight/alice.js'),'function strategy(){return {type:"punch"}}');git('add','.');git('commit','-m','Active strategy update');accept();
 const changed=await run(config,{slot:'20261130T1800Z',fetch:false});assert.equal(changed.games.fight.status,'complete');assert.notEqual(changed.inputFingerprint,completed.inputFingerprint);
 await saveSettings(config,{activeGame:'fight',winsToWin:4});
 const configured=await run(config,{slot:'20261130T1900Z',fetch:false});assert.equal(configured.games.fight.status,'complete');assert.notEqual(configured.inputFingerprint,changed.inputFingerprint);
 assert.equal((await run(config,{slot:'20261130T2000Z',fetch:false})).status,'no-changes');
 const forced=await run(config,{slot:'20261130T2000Z',fetch:false,force:true});assert.equal(forced.games.fight.status,'complete');assert.equal(forced.forced,true);
 assert.equal((await run(config,{slot:forced.slot,fetch:false,force:true})).status,'already-published');
 await writeFile(join(checkout,'strategies/fight/bob.js'),'function strategy(){return {type:"kick"}}');git('add','.');git('commit','-m','Retryable strategy update');accept();
 if(process.getuid?.()!==0){
  const directory=join(state,'published/runs');await chmod(directory,0o555);
  try{await assert.rejects(run(config,{slot:'20261130T2200Z',fetch:false}),{code:'EACCES'});}finally{await chmod(directory,0o755);}
 }
 const retried=await run(config,{slot:'20261130T2200Z',fetch:false});assert.equal(retried.games.fight.status,'complete');
 const old={...retried};delete old.inputFingerprint;await writeFile(join(state,'published/runs',retried.slot,'manifest.json'),JSON.stringify(old));
 const migrated=await run(config,{slot:'20261130T2300Z',fetch:false});assert.equal(migrated.games.fight.status,'complete');assert.ok(migrated.inputFingerprint);
 assert.equal((await run(config,{slot:'20261201T0000Z',fetch:false})).status,'no-changes');

}finally{await rm(temporary,{recursive:true,force:true});}
console.log('PASS: registry ownership, syntax checks, bot memory, timeouts, VM globals, isolated-player forfeits, exact replays, full round robin, atomic publishing, slot idempotency, unchanged-input skipping/cache, irrelevant-commit filtering, settings/source change detection, forced runs, failure retry and legacy manifest migration');
