import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {createGame,generateMap,step,view,blastCells,upcomingBlasts,snapshot,exportReplay,importReplay,passable,rng,COUNT,RULES} from './engine.mjs';
import {analyzeStrategy} from './complexity.mjs';import {examples} from './examples.mjs';
const forward={turn:'forward',bomb:false},drop={turn:'forward',bomb:true},idle=()=>[forward,forward,forward];
const profiles=examples.map(analyzeStrategy);
function place(p,x,y,dir,length=6){p.dir=dir;const [dx,dy]=[[0,-1],[1,0],[0,1],[-1,0]][dir];p.body=Array.from({length},(_,i)=>({x:x-dx*i,y:y-dy*i}));}
function fixture(){const g=createGame(1);for(let y=1;y<20;y++)for(let x=1;x<20;x++)g.map[y][x]='ground';place(g.players[0],6,6,1);place(g.players[1],12,10,1);place(g.players[2],14,14,0);return g;}
const bomb=(id,owner,x,y,explodeAt)=>({id,owner,x,y,placedAt:0,explodeAt});
let g=fixture(),tail=snapshot(g.players[0].body.at(-1));step(g,[drop,forward,forward]);assert.deepEqual([g.bombs[0].x,g.bombs[0].y],[tail.x,tail.y]);assert.equal(g.bombs[0].explodeAt,3);assert.equal(g.players[0].body.length,6);assert.equal(g.players[0].bombCooldown,3);assert.equal(g.players[0].bombsDropped,1);
for(let t=2;t<=4;t++){step(g,[drop,forward,forward]);assert.equal(g.players[0].bombsDropped,1);assert.equal(g.players[0].bombCooldown,4-t);if(t===2)assert.equal(g.bombs.length,1);if(t===3)assert.equal(g.bombs.length,0);}
step(g,[drop,forward,forward]);assert.equal(g.players[0].bombsDropped,2);assert.equal(g.players[0].bombCooldown,3);
// Enemy blast shortens once per bomb, never per covered segment.
g=fixture();g.bombs=[bomb(0,0,13,10,1)];step(g,idle());assert.equal(g.players[1].body.length,4);assert.equal(g.players[1].segmentsLost,2);assert.equal(g.players[1].alive,true);g.bombs=[bomb(1,0,14,10,2)];step(g,idle());assert.equal(g.players[1].alive,false);assert.equal(g.players[1].eliminationReason,'head hit at minimum length');
g=fixture();place(g.players[1],12,10,1,4);g.bombs=[bomb(0,0,10,12,1)];step(g,idle());assert.equal(g.players[1].body.length,4);assert.equal(g.players[1].alive,true);
g=fixture();g.bombs=[bomb(0,1,13,10,1)];step(g,idle());assert.equal(g.players[1].body.length,6);
g=fixture();g.bombs=[bomb(0,0,13,10,1),bomb(1,2,14,10,1)];step(g,idle());assert.equal(g.players[1].body.length,4);assert.equal(g.players[1].alive,true);
// Walls stop blasts; chained bombs detonate now, even with a long fuse.
g=fixture();g.map[9][13]='wall';g.bombs=[bomb(0,0,13,8,1)];assert.ok(!blastCells(g,g.bombs[0]).some(p=>p.x===13&&p.y===10));step(g,idle());assert.equal(g.players[1].body.length,6);
g=fixture();g.bombs=[bomb(0,0,10,10,1),bomb(1,1,12,10,9)];assert.equal(upcomingBlasts(g).length,2);step(g,idle());assert.equal(g.bombs.length,0);assert.equal(g.effects.filter(e=>e.type==='blast').length,2);assert.equal(g.players[1].body.length,4);
// A planted bomb remains after its owner is eliminated.
g=fixture();g.bombs=[bomb(0,0,14,10,2)];step(g,[{type:'forfeit',reason:'test'},forward,forward]);assert.equal(g.bombs.length,1);step(g,idle());assert.equal(g.players[1].body.length,4);
// Vacating tails are legal. Walls, head-on collisions, swaps and bodies are not.
g=fixture();g.players[0].body=[{x:6,y:6},{x:6,y:7},{x:5,y:7},{x:5,y:6}];g.players[0].dir=0;step(g,[{turn:'left'},forward,forward]);assert.equal(g.players[0].alive,true);assert.deepEqual(g.players[0].body[0],{x:5,y:6});
g=fixture();place(g.players[0],8,8,1);place(g.players[1],10,8,3);step(g,idle());assert.equal(g.winner,2);assert.equal(g.players[0].alive,false);assert.equal(g.players[1].alive,false);
g=fixture();place(g.players[0],8,8,1);place(g.players[1],9,8,3);step(g,idle());assert.equal(g.players[0].alive,false);assert.equal(g.players[1].alive,false);
g=fixture();g.map[6][7]='wall';step(g,idle());assert.equal(g.players[0].alive,false);
g=fixture();step(g,[{type:'forfeit',reason:'Timeout'},forward,forward]);assert.equal(g.done,false);assert.equal(view(g,1).enemies.length,1);
g=fixture();step(g,Array(3).fill({type:'forfeit',reason:'Timeout'}));assert.equal(g.done,true);assert.equal(g.winner,null);
g=fixture();g.tick=299;g.players[0].body=g.players[0].body.slice(0,4);g.players[1].body=g.players[1].body.slice(0,5);step(g,idle());assert.equal(g.winner,2);assert.equal(g.reason,'longest snake at turn limit');
g=fixture();g.tick=299;step(g,idle());assert.equal(g.winner,null);
for(let seed=0;seed<100;seed++){const initial=createGame(seed);assert.deepEqual(initial.map,generateMap(seed));assert.equal(new Set(initial.players.flatMap(p=>p.body).map(p=>p.x+','+p.y)).size,18);assert.ok(initial.players.every(p=>p.body.length===6&&p.body.every(s=>passable(initial.map[s.y][s.x]))));assert.ok(initial.players.every(p=>view(initial,p.id).sensors.options.every(o=>o.safe)));}
let wins=[0,0,0],draws=0,blasts=0,cuts=0;
for(let seed=0;seed<12;seed++)for(let rotation=0;rotation<3;rotation++){
 g=createGame(seed,{analyses:profiles,rotation});const bots=examples.map((s,i)=>runInNewContext(s+';strategy',{Math:Object.assign(Object.create(Math),{random:rng(seed+i)})})),memory=[{},{},{}],frames=[snapshot(g)];
 while(!g.done){const before=snapshot(memory),actions=bots.map((b,i)=>g.players[i].alive?b({...view(g,i),memory:memory[i]}):forward);step(g,actions);g.decisions.forEach((d,i)=>d.state.memory=before[i]);frames.push(snapshot(g));for(const p of g.players)assert.ok(p.body.length>=4&&p.body.length<=6);const living=g.players.filter(p=>p.alive).flatMap(p=>p.body);assert.equal(new Set(living.map(p=>p.x+','+p.y)).size,living.length);blasts+=g.effects.filter(e=>e.type==='blast').length;}
 cuts+=g.players.reduce((n,p)=>n+p.segmentsLost,0);if(g.winner===null)draws++;else wins[g.winner]++;assert.deepEqual(importReplay(JSON.parse(JSON.stringify(exportReplay(g,examples,frames)))).game,g);
}
assert.ok(blasts>0);assert.ok(cuts>0);
const inert=examples.map(()=> 'function strategy(){throw new Error("must not run")}');assert.equal(importReplay(exportReplay(createGame(4),inert,[snapshot(createGame(4))])).game.tick,0);assert.throws(()=>importReplay({format:'codegames-tanks-three-replay'}));
const messages=[],self={postMessage:m=>messages.push(m)};runInNewContext(readFileSync(new URL('./strategy-worker.mjs',import.meta.url),'utf8'),{self,Math:Object.create(Math)});self.onmessage({data:{type:'init',seed:1,source:'function strategy(s){s.memory.n=(s.memory.n||0)+1;return {turn:"left",bomb:true}}'}});assert.equal(messages.pop().ok,true);self.onmessage({data:{type:'tick',state:{}}});assert.equal(messages.pop().action.bomb,true);self.onmessage({data:{type:'tick',state:{}}});assert.equal(messages.pop().memoryBefore.n,1);
console.log('PASS: tail-cell bomb placement, 3-turn cooldown, 2-turn fuse, minimum length, owner immunity, minimum-length head hits, body-only immunity at minimum, simultaneous damage, walls, chain reactions, posthumous bombs, simultaneous collisions, vacating tails, forfeit, turn-limit ranking, 100 safe starts, Worker memory and 36 exact replay round trips.');console.log(`Wins ${wins.join('/')} · draws ${draws} · ${blasts} bombs exploded · ${cuts} segments removed.`);
