import assert from 'node:assert/strict';import {runInNewContext} from 'node:vm';import {createHash} from 'node:crypto';
import {create,games,record,readReplay,snapshot} from './engines.mjs';import {playerName,clone,rng} from './common.mjs';
let matches=0;
for(const count of [2,3,5,8,12,25])for(const kind of Object.keys(games)){
 const names=Array.from({length:count},(_,i)=>playerName(i)),sources=names.map((_,i)=>games[kind].examples[i%games[kind].examples.length]),g=create(kind,123,names,sources,count-1),memory=names.map(()=>({})),bots=sources.map((src,i)=>runInNewContext(src+';strategy',{Math:Object.assign(Object.create(Math),{random:rng(123+i*7919)})})),frames=[snapshot(g)],initial=JSON.stringify(frames[0]);
 for(let tick=0;tick<12&&!g.done;tick++){const before=clone(memory),actions=g.players.map((p,i)=>p.alive?bots[i]({...games[kind].engine.view(g,i),memory:memory[i]}):kind==='snake'?{turn:'forward'}:{type:'wait'});games[kind].engine.step(g,actions);g.decisions.forEach((d,i)=>d.state.memory=before[i]);frames.push(snapshot(g));}
 assert.equal(g.players.length,count);assert.equal(JSON.stringify(frames[0]),initial,'old frames must remain immutable');const saved=record(g,sources,frames),loaded=readReplay(JSON.parse(JSON.stringify(saved)));assert.deepEqual(loaded.game,g,kind+' '+count+' exact replay');if(kind==='snake')assert.equal(saved.mapVersion,3);else assert.ok(!Object.hasOwn(saved,'mapVersion'));assert.equal(loaded.frames.length,frames.length);assert.equal(saved.names.length,count);assert.equal(saved.sources.length,count);matches++;
}
for(const kind of Object.keys(games)){
 const sources=Array.from({length:5},()=>kind==='snake'?'function strategy(){return {turn:"forward"}}':'function strategy(){return {type:"wait"}}'),g=create(kind,7,Array.from({length:5},(_,i)=>playerName(i)),sources),frames=[snapshot(g)];
 games[kind].engine.step(g,g.players.map((_,i)=>i===4?{type:'forfeit',reason:'Deadline exceeded'}:kind==='snake'?{turn:'forward'}:{type:'wait'}));g.decisions.forEach(d=>d.state.memory={});frames.push(snapshot(g));assert.equal(g.players[4].alive,false);assert.equal(g.done,false);assert.deepEqual(readReplay(record(g,sources,frames)).game,g);
 const invalid=record(g,sources,frames);invalid.turns[0].actions.pop();assert.throws(()=>readReplay(invalid));
 const inertSources=sources.map(()=> 'function strategy(){throw new Error("must not run")}');assert.equal(readReplay(record(create(kind,7,g.names,inertSources),inertSources,[snapshot(create(kind,7,g.names,inertSources))])).game.tick,0);
}
assert.throws(()=>readReplay({format:'codegames-multiplayer',version:1,kind:'fight'}));
assert.throws(()=>create('snake',1,['Same','same'],['function strategy(){}','function strategy(){}']));
console.log('PASS: '+matches+' multiplayer simulations and exact replay round trips at 2/3/5/8/12/25 players; immutable snapshots, all source slots, high-ID forfeits, partial records, malformed actions and inert replay sources. CodeFight excluded from multiplayer modes.');
const historical=[
 ['doom',await import('./doom-legacy/engine.mjs'),await import('./doom-legacy/examples.mjs'),2],
 ['tanks',await import('../tanks/engine.mjs'),await import('../tanks/examples.mjs'),2],
 ['tanks',await import('../tanks-three/engine.mjs'),await import('../tanks-three/examples.mjs'),3],
 ['snake',await import('../snake-bomb/engine.mjs'),await import('../snake-bomb/examples.mjs'),3]
];
for(const [kind,engine,{examples},n] of historical){const g=engine.createGame(21),sources=Array.from({length:n},(_,i)=>examples[i%examples.length]),frames=[clone(g)],old=engine.exportReplay(g,sources,frames),loaded=readReplay(old);assert.equal(loaded.game.kind,kind);assert.equal(loaded.game.players.length,n);assert.deepEqual(loaded.originalData,old);assert.equal(loaded.frames.length,1);}
console.log('PASS: legacy Capture Arena, tank duel, three-tank and Snake Bomb replay imports remain available.');
const longNames=Array.from({length:12},(_,i)=>playerName(i)),waitSources=longNames.map(()=> 'function strategy(){return {type:"wait"}}'),longGame=create('doom',1,longNames,waitSources);
assert.ok(longGame.turnLimit>400);const longReplay={format:'codegames-multiplayer',version:1,kind:'doom',seed:1,names:longNames,rotation:0,sources:waitSources,turns:Array.from({length:401},()=>({actions:longNames.map(()=>({type:'wait'})),memory:longNames.map(()=>({}))}))};assert.equal(readReplay(longReplay).game.tick,401);
console.log('PASS: large-Capture Arena replays accept the generated match horizon beyond 400 turns.');

// Both original deployment layouts are fixtures from the unversioned multiplayer generator.
for(const [count,originalHash] of [
 [3,'8df387729f6e0c9677ce3976ab45fa39d1187482e76b20f48ce915e100a3fb04'],
 [5,'3a4c6986ef686f931af143748ca1ae4177b659506bad78a9fec172d48abd2625']
]){
 const names=Array.from({length:count},(_,i)=>playerName(i)),sources=names.map(()=> 'function strategy(){return {turn:"forward"}}');
 const replay={format:'codegames-multiplayer',version:1,kind:'snake',seed:123,rotation:1,names,sources,
  turns:[{actions:names.map(()=>({turn:'forward'})),memory:names.map(()=>({}))}]};
 const {game,frames}=readReplay(replay);
 assert.equal(game.mapVersion,1);
 assert.equal(createHash('sha256').update(JSON.stringify(frames[0].map)).digest('hex'),originalHash);
 assert.deepEqual(frames[1].decisions[0].state.map,frames[0].map);
 const saved=record(game,sources,frames);
 assert.equal(saved.mapVersion,1);
 assert.deepEqual(readReplay(saved).frames,frames);
 assert.notDeepEqual(readReplay({...replay,mapVersion:2}).frames[0].map,frames[0].map);
 for(const invalid of [null,0,4,'2'])assert.throws(()=>readReplay({...replay,mapVersion:invalid}));
}
console.log('PASS: previously saved Snake Bomb replays reproduce their original maps and re-export with the right generator version.');
