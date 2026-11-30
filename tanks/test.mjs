import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {createGame,generateMap,step,view,ray,snapshot,exportReplay,importReplay,passable,rng} from './engine.mjs';
import {analyzeStrategy} from './complexity.mjs';
import {examples} from './examples.mjs';
const a=type=>({type}),turn=direction=>({type:'turn',direction});
const simple='function strategy(){return {type:"shoot"}}';
const profile=analyzeStrategy(simple),profiles=examples.map(analyzeStrategy);
assert.ok(profiles[0].speed>profiles[1].speed);assert.ok(profile.speed>profiles[0].speed);
assert.deepEqual(profile,analyzeStrategy('// comment\nfunction strategy( ) { return { type : "shoot" } }'));
function fixture(){const g=createGame(1);for(let y=1;y<18;y++)for(let x=1;x<18;x++)g.map[y][x]='ground';g.players[0].x=6;g.players[0].y=9;g.players[0].dir=1;g.players[1].x=12;g.players[1].y=9;g.players[1].dir=3;return g;}
let g=fixture();g.players[0].speed=.9;g.players[1].speed=.2;
step(g,[a('shoot'),a('shoot')]);assert.deepEqual(g.players.map(p=>p.hp),[2,2]);step(g,[a('shoot'),a('shoot')]);assert.deepEqual(g.players.map(p=>p.hp),[1,1]);step(g,[a('shoot'),a('shoot')]);assert.equal(g.winner,0);assert.equal(g.players[0].hp,1);assert.equal(g.effects.filter(e=>e.type==='shot').length,1);assert.ok(g.events.some(e=>e.text.startsWith('Shot cancelled')));
g=fixture();g.players[0].hp=g.players[1].hp=1;g.players[0].speed=.2;g.players[1].speed=.9;step(g,[a('shoot'),a('shoot')]);assert.equal(g.winner,1);
for(const tick of [0,1]){g=fixture();g.tick=tick;g.players[0].hp=g.players[1].hp=1;step(g,[a('shoot'),a('shoot')]);assert.equal(g.winner,tick);}
// Brick shields a base; each shell stops at exactly one obstruction.
g=fixture();g.players[1].y=5;g.bases[1]={id:1,x:10,y:9,hp:1};g.map[9][10]='base';g.map[9][9]='brick';step(g,[a('shoot'),a('wait')]);assert.equal(g.bases[1].hp,1);assert.equal(g.map[9][9],'ground');step(g,[a('shoot'),a('wait')]);assert.equal(g.winner,0);assert.equal(g.reason,'base destroyed');
g=fixture();g.players[1].y=5;g.bases[0]={id:0,x:10,y:9,hp:1};g.map[9][10]='base';step(g,[a('shoot'),a('wait')]);assert.equal(g.winner,1);
for(const tile of ['water','forest','ice']){g=fixture();g.map[9][8]=tile;step(g,[a('shoot'),a('wait')]);assert.equal(g.players[1].hp,2);}
for(const tile of ['steel','brick']){g=fixture();g.map[9][8]=tile;step(g,[a('shoot'),a('wait')]);assert.equal(g.players[1].hp,3);assert.equal(g.map[9][8],tile==='brick'?'ground':'steel');}
for(const tile of ['steel','brick','water']){g=fixture();g.map[9][7]=tile;step(g,[a('move'),a('wait')]);assert.equal(g.players[0].x,6);}
g=fixture();step(g,[turn('north'),a('wait')]);assert.equal(g.players[0].dir,0);assert.equal(g.players[0].x,6);step(g,[a('move'),a('wait')]);assert.equal(g.players[0].y,8);
g=fixture();g.map[9][7]='ice';step(g,[a('move'),a('wait')]);assert.equal(g.players[0].x,8);
g=fixture();g.map[9][7]='ice';g.map[9][8]='steel';step(g,[a('move'),a('wait')]);assert.equal(g.players[0].x,7);
g=fixture();g.players[1].x=8;step(g,[a('move'),a('move')]);assert.deepEqual(g.players.map(p=>p.x),[6,8]);
g=fixture();g.players[1].x=7;step(g,[a('move'),a('move')]);assert.deepEqual(g.players.map(p=>p.x),[6,7]);
g=fixture();g.players[1].dir=0;step(g,[a('shoot'),a('move')]);assert.equal(g.players[1].hp,3);assert.equal(g.players[1].y,8);
g=fixture();g.tick=399;step(g,[a('wait'),a('wait')]);assert.equal(g.reason,'turn limit');assert.equal(g.winner,null);
// Map determinism, point symmetry and reachable enemy fortification, without crossing steel or water.
for(let seed=0;seed<100;seed++){
 const map=generateMap(seed);assert.deepEqual(map,generateMap(seed));for(let y=0;y<19;y++)for(let x=0;x<19;x++)assert.equal(map[y][x],map[18-y][18-x]);
 const seen=new Set(['9,15']),q=[[9,15]];while(q.length){const [x,y]=q.shift();for(const [dx,dy]of [[0,-1],[1,0],[0,1],[-1,0]]){const nx=x+dx,ny=y+dy,key=nx+','+ny,tile=map[ny]?.[nx];if(!tile||['steel','water'].includes(tile)||seen.has(key))continue;seen.add(key);q.push([nx,ny]);}}
 assert.ok(seen.has('9,1'));assert.equal(map[2][9],'brick');assert.equal(map[16][9],'brick');
}
let wins=0,draws=0,tanks=0,bases=0;
for(let seed=0;seed<16;seed++)for(const swapped of [false,true]){
 g=createGame(seed,{analyses:profiles,swapped});const bots=examples.map((s,i)=>runInNewContext(s+';strategy',{Math:Object.assign(Object.create(Math),{random:rng(seed+i)})})),memories=[{},{}],frames=[snapshot(g)];
 while(!g.done){const before=snapshot(memories),actions=bots.map((b,i)=>b({...view(g,i),memory:memories[i]}));step(g,actions);g.decisions.forEach((d,i)=>d.state.memory=before[i]);frames.push(snapshot(g));assert.ok(g.players.every(p=>p.hp>=0&&p.hp<=3));assert.ok(g.players[0].x!==g.players[1].x||g.players[0].y!==g.players[1].y);}
 const loaded=importReplay(JSON.parse(JSON.stringify(exportReplay(g,examples,frames))));assert.deepEqual(loaded.game,g);if(g.winner===null)draws++;else wins++;if(g.reason==='tank destroyed')tanks++;if(g.reason==='base destroyed')bases++;
}
assert.ok(wins>0);
// A timeout after a completed turn remains a forfeit when imported.
g=createGame(10,{analyses:profiles});const errorFrames=[snapshot(g)];step(g,[a('wait'),a('wait')]);g.decisions.forEach(d=>d.state.memory={});errorFrames.push(snapshot(g));g.events=[];g.effects=[];g.decisions=[];g.done=true;g.winner=1;g.reason='strategy error';g.errors=['Time limit exceeded',null];errorFrames.push(snapshot(g));assert.deepEqual(importReplay(exportReplay(g,examples,errorFrames)).game,g);
// Replay imports parse but never execute strategies; forged analyses do not affect priority.
g=createGame(4,{analyses:[profile,profile]});const inert=['function strategy(){throw new Error("must not run")} ',simple];assert.equal(importReplay(exportReplay(g,inert,[snapshot(g)])).game.tick,0);assert.throws(()=>importReplay({format:'other'}));
const messages=[],self={postMessage:m=>messages.push(m)};runInNewContext(readFileSync(new URL('./strategy-worker.mjs',import.meta.url),'utf8'),{self,Math:Object.create(Math)});self.onmessage({data:{type:'init',seed:1,source:'function strategy(s){s.memory.n=(s.memory.n||0)+1;return {type:"turn",direction:"east"}}'}});assert.equal(messages.pop().ok,true);self.onmessage({data:{type:'tick',state:{}}});assert.equal(messages.pop().action.direction,'east');self.onmessage({data:{type:'tick',state:{}}});assert.equal(messages.pop().memoryBefore.n,1);
console.log('PASS: firing priority, death cancels shot, tie rotation, 3-hit armor, base breach, own-base loss, all terrain, turn/move separation, ice, collisions, move-before-fire, turn limit, 100 symmetric reachable maps, replay reconstruction, inert replay code and Worker memory.');console.log(`Examples: ${wins} wins, ${draws} draws; ${tanks} tank kills / ${bases} base kills across 32 seeded matches. Speeds: ${profiles.map(p=>p.speed).join(' vs ')}.`);
