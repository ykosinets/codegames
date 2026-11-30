import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {analyzeStrategy} from './complexity.mjs';
import {createGame,step,view,roll,clone,snapshot,exportReplay,importReplay,rng,bestOfFive,RULES,ACTIONS,PLAYER_NAMES} from './engine.mjs';
import {examples} from './examples.mjs';
const profiles=examples.map(analyzeStrategy),action=type=>({type});
const compact='function strategy(s){return {type:s.self.hp<30?"rest":"kick"}}';
assert.deepEqual(analyzeStrategy(compact),analyzeStrategy(`// A harmless comment\nfunction strategy(longStateName) {\n  /* Another comment */ return { type: longStateName.self.hp < 30 ? 'rest' : 'kick' };\n}`));
assert.ok(profiles[0].critChance>profiles[1].critChance);
assert.ok(profiles.every(p=>p.critChance>=.05&&p.critChance<=.35));
const plain=analyzeStrategy('function strategy(s){return {type:"punch"}}'),looped=analyzeStrategy('function strategy(s){for(let i=0;i<3;i++){if(s.self.hp<30)return {type:"rest"}}return {type:"punch"}}');assert.ok(looped.score>plain.score);assert.equal(looped.loops,1);
assert.throws(()=>analyzeStrategy('function strategy(){return eval("1")}'));assert.throws(()=>analyzeStrategy('function strategy( {'));assert.throws(()=>analyzeStrategy('x'.repeat(60001)));assert.throws(()=>analyzeStrategy('const other=1;'));
function seedFor({critical=false,evaded=null}={}){for(let seed=0;seed<10000;seed++){const g=createGame(seed);g.tick=1;if((roll(g,0,1)<g.players[0].analysis.critChance)===critical&&(evaded===null||(roll(g,0,2)<.55)===evaded))return seed;}throw new Error('No fixture seed');}
function exchange(a,b,conditions){const g=createGame(seedFor(conditions));step(g,[action(a),action(b)]);return g;}
let g=exchange('punch','rest');assert.equal(g.players[1].hp,85);assert.equal(g.players[0].damage,15);
g=exchange('kick','block');assert.equal(g.players[1].hp,96);
g=exchange('punch','block');assert.equal(g.players[1].hp,97);assert.equal(g.players[0].hp,95);
g=exchange('kick','dodge');assert.equal(g.players[1].hp,100);assert.equal(g.players[1].dodged,1);assert.equal(g.players[0].hp,100);assert.ok(!g.effects.some(e=>e.type==='counter'));
g=exchange('punch','dodge',{critical:false,evaded:true});assert.deepEqual(g.players.map(p=>p.hp),[100,100]);
g=exchange('kick','dodge',{critical:true});assert.deepEqual(g.players.map(p=>p.hp),[100,100]);assert.equal(g.players[0].criticals,0);assert.deepEqual(g.players.map(p=>p.damage),[0,0]);
g=exchange('punch','dodge',{critical:false,evaded:false});assert.equal(g.players[1].hp,88);
g=exchange('punch','block',{critical:true});assert.equal(g.players[1].hp,95);assert.equal(g.players[0].criticals,1);
g=exchange('kick','block',{critical:true});assert.equal(g.players[1].hp,93);assert.equal(g.players[0].hp,95);
g=createGame(1);g.players[0].hp=98;step(g,[action('rest'),action('block')]);assert.equal(g.players[0].hp,100);assert.equal(g.players[0].healed,2);
g=createGame(1);g.players.forEach(p=>p.hp=1);step(g,[action('punch'),action('punch')]);assert.equal(g.done,true);assert.equal(g.winner,null);assert.equal(g.reason,'double knockout');
g=createGame(1);g.players[0].hp=50;g.players[1].hp=1;step(g,[action('punch'),action('block')]);assert.equal(g.winner,0);
g=createGame(1);g.tick=199;g.players[1].hp=80;step(g,[action('block'),action('block')]);assert.equal(g.winner,0);assert.equal(g.reason,'turn limit');
g=createGame(1);g.tick=199;step(g,[action('block'),action('block')]);assert.equal(g.winner,null);
g=createGame(1);step(g,[{type:'shoot'},action('block')]);assert.equal(g.players[0].invalid,1);assert.equal(g.decisions[0].accepted,false);
for(const a of ACTIONS)for(const b of ACTIONS){g=createGame(1003);step(g,[action(a),action(b)]);assert.ok(g.players.every(p=>p.hp>=0&&p.hp<=100));assert.equal(g.tick,1);}
// Each corner gets the same independent roll stream after swapping participants.
for(let seed=0;seed<100;seed++){const normal=createGame(seed),swapped=createGame(seed,{swapped:true});normal.tick=swapped.tick=7;for(const kind of [1,2]){assert.equal(roll(normal,0,kind),roll(swapped,1,kind));assert.equal(roll(normal,1,kind),roll(swapped,0,kind));}}
// Seeded critical frequency agrees with the source score over a fixed, large sample.
for(const profile of profiles){let hits=0;for(let seed=0;seed<20000;seed++){const g={seed,tick:3,swapped:false};if(roll(g,0,1)<profile.critChance)hits++;}assert.ok(Math.abs(hits/20000-profile.critChance)<.015);}
let knockouts=0,criticals=0;
for(let seed=0;seed<60;seed++)for(const swapped of [false,true]){
 g=createGame(seed,{swapped,analyses:profiles});const memories=[{},{}],bots=examples.map((src,i)=>runInNewContext(src+';strategy',{Math:Object.assign(Object.create(Math),{random:rng(seed+i*7919)})})),frames=[snapshot(g)];
 while(!g.done){const before=clone(memories),observed=g.players.map((_,i)=>view(g,i)),actions=bots.map((bot,i)=>bot({...observed[i],memory:memories[i]}));step(g,actions);g.decisions.forEach((d,i)=>d.state.memory=before[i]);frames.push(snapshot(g));}
 assert.ok(g.tick<=200);if(g.reason==='knockout')knockouts++;criticals+=g.players.reduce((n,p)=>n+p.criticals,0);
 const replay=exportReplay(g,examples,frames),loaded=importReplay(JSON.parse(JSON.stringify(replay)));assert.deepEqual(loaded.game,g);assert.equal(loaded.frames.length,frames.length);
 replay.analyses=profiles.map(p=>({...p,critChance:1}));assert.deepEqual(importReplay(replay).game,g);
}
assert.ok(knockouts>0);assert.ok(criticals>0);
// Historical replays retain their old counter damage.
const old=createGame(seedFor(),{analyses:profiles,replayVersion:1}),oldFrames=[snapshot(old)];step(old,[action('kick'),action('dodge')]);old.decisions.forEach(d=>d.state.memory={});oldFrames.push(snapshot(old));assert.equal(old.players[0].hp,94);assert.deepEqual(importReplay(exportReplay(old,examples,oldFrames)).game,old);
// Version 2 retains the original kick-through-block multiplier.
const v2=createGame(seedFor(),{analyses:profiles,replayVersion:2}),v2Frames=[snapshot(v2)];step(v2,[action('kick'),action('block')]);v2.decisions.forEach(d=>d.state.memory={});v2Frames.push(snapshot(v2));assert.equal(v2.players[1].hp,88);assert.deepEqual(importReplay(exportReplay(v2,examples,v2Frames)).game,v2);
// Replay sources are parsed, never executed.
const inert=['function strategy(){throw new Error("must not run")}','function strategy(){return {type:"block"}}'];g=createGame(4,{analyses:inert.map(analyzeStrategy)});assert.equal(importReplay(exportReplay(g,inert,[snapshot(g)])).game.tick,0);assert.throws(()=>importReplay({format:'codegames-replay',version:6}));
// Invalid-source forfeits still round-trip.
const invalid=['function strategy( {',examples[1]];g=createGame(6,{analyses:[null,profiles[1]]});g.done=true;g.winner=1;g.reason='strategy error';g.errors=['Syntax error',null];assert.equal(importReplay(exportReplay(g,invalid,[snapshot(g)])).game.winner,1);
const messages=[],self={postMessage:data=>messages.push(data)};runInNewContext(readFileSync(new URL('./strategy-worker.mjs',import.meta.url),'utf8'),{self,Math:Object.create(Math)});self.onmessage({data:{type:'init',seed:5,source:'function strategy(s){s.memory.n=(s.memory.n||0)+1;return {type:"punch"}}'}});assert.equal(messages.pop().ok,true);self.onmessage({data:{type:'tick',state:{}}});assert.deepEqual(JSON.parse(JSON.stringify(messages.pop().memoryBefore)),{});self.onmessage({data:{type:'tick',state:{}}});assert.equal(messages.pop().memoryBefore.n,1);
assert.deepEqual(JSON.parse(readFileSync(new URL('./player-names.json',import.meta.url),'utf8')),PLAYER_NAMES);assert.equal(bestOfFive([{winner:1},{winner:0},{winner:1},{winner:1}]).winner,1);
console.log(`PASS: all 25 action pairings, defenses, misses never cost HP, legacy replay rules, rest cap/vulnerability, crit math and distribution, simultaneous KO, turn limit, AST formatting invariance and monotonic cost, seeded corner fairness, Worker memory, replay safety and score tamper rejection; 120 complete example fights (${knockouts} KOs, ${criticals} critical hits).`);
console.log('Example crit chances: '+profiles.map(p=>(p.critChance*100).toFixed(1)+'% (score '+p.score+')').join(' vs '));
