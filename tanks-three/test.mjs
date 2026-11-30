import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {createGame,generateMap,step,view,ray,snapshot,exportReplay,importReplay,passable,rng,COUNT,SIZE,pickNames} from './engine.mjs';
import {analyzeStrategy} from './complexity.mjs';
import {examples} from './examples.mjs';
const a=type=>({type}),wait=a('wait'),shoot=a('shoot'),move=a('move'),turn=direction=>({type:'turn',direction});
const profiles=examples.map(analyzeStrategy);
assert.equal(examples.length,3);assert.ok(profiles.every(p=>p.speed>0));
function fixture(version=3){const g=createGame(1,{version});g.players.forEach(p=>p.speed=.5);for(let y=1;y<20;y++)for(let x=1;x<20;x++)g.map[y][x]='ground';Object.assign(g.players[0],{x:6,y:10,dir:1});Object.assign(g.players[1],{x:12,y:10,dir:3});Object.assign(g.players[2],{x:16,y:16,dir:0});return g;}
let g=fixture();g.players[0].speed=.9;g.players[1].speed=.2;
step(g,[shoot,shoot,wait]);assert.deepEqual(g.players.map(p=>p.hp),[2,2,3]);step(g,[shoot,shoot,wait]);step(g,[shoot,shoot,wait]);assert.equal(g.players[1].alive,false);assert.equal(g.players[0].hp,1);assert.equal(g.done,false);assert.equal(g.effects.filter(e=>e.type==='shot').length,1);assert.ok(g.events.some(e=>e.text.startsWith('Shot cancelled')));assert.equal(g.bases[1].active,false);assert.equal(view(g,0).enemies.length,1);assert.equal(view(g,0).enemies[0].id,2);
Object.assign(g.players[2],{x:12,y:10,dir:3,hp:1});step(g,[shoot,wait,shoot]);assert.equal(g.winner,0);assert.equal(g.done,true);
// First base loss removes only its owner and cancels their pending shot.
g=fixture();g.players[0].speed=.9;g.players[1].speed=.5;g.players[2].speed=.1;g.players[1].y=8;Object.assign(g.bases[1],{x:10,y:10});g.map[10][10]='base';g.map[10][9]='brick';step(g,[shoot,shoot,wait]);assert.equal(g.bases[1].hp,1);assert.equal(g.map[10][9],'ground');step(g,[shoot,shoot,wait]);assert.equal(g.players[1].alive,false);assert.equal(g.players[1].eliminationReason,'base destroyed');assert.equal(g.done,false);assert.equal(g.effects.filter(e=>e.type==='shot').length,1);
// All three tie-priority slots rotate deterministically; sort remains transitive.
for(let tick=0;tick<3;tick++){g=fixture();g.tick=tick;step(g,[wait,wait,wait]);assert.deepEqual(g.initiative,[tick,(tick+1)%3,(tick+2)%3]);}
g=fixture();g.players.forEach((p,i)=>p.speed=[.2,.9,.5][i]);step(g,[wait,wait,wait]);assert.deepEqual(g.initiative,[1,2,0]);
// The third player can destroy the last remaining opponent and win.
g=fixture();Object.assign(g.players[2],{x:6,y:8,dir:2,speed:1});g.players[0].hp=1;step(g,[wait,wait,shoot]);assert.equal(g.players[0].alive,false);assert.equal(g.done,false);Object.assign(g.players[2],{x:12,y:8});g.players[1].hp=1;step(g,[wait,shoot,shoot]);assert.equal(g.winner,2);
// Errors eliminate only the failing player; two errors award the survivor, three draw.
g=fixture();step(g,[{type:'forfeit',reason:'Timeout'},wait,wait]);assert.equal(g.done,false);assert.equal(g.players[0].alive,false);assert.equal(view(g,2).enemy.id,1);
g=fixture();step(g,[{type:'forfeit',reason:'Timeout'},{type:'forfeit',reason:'Syntax error'},wait]);assert.equal(g.winner,2);
g=fixture();step(g,Array(3).fill({type:'forfeit',reason:'Timeout'}));assert.equal(g.done,true);assert.equal(g.winner,null);
// Multiple same-cell moves, swapping and slides cannot overlap live tanks.
g=fixture();Object.assign(g.players[0],{x:9,y:10,dir:1});Object.assign(g.players[1],{x:11,y:10,dir:3});Object.assign(g.players[2],{x:10,y:9,dir:2});step(g,[move,move,move]);assert.deepEqual(g.players.map(p=>[p.x,p.y]),[[9,10],[11,10],[10,9]]);
g=fixture();g.players[1].x=7;step(g,[move,move,wait]);assert.deepEqual(g.players.slice(0,2).map(p=>p.x),[6,7]);
g=fixture(2);g.map[10][7]='ice';step(g,[move,wait,wait]);assert.equal(g.players[0].x,8);
g=fixture(2);g.map[10][7]='ice';g.map[10][8]='steel';step(g,[move,wait,wait]);assert.equal(g.players[0].x,7);assert.equal(view(g,0).sensors.ahead.canMove,false);
g=fixture(2);g.map[10][7]='ice';g.players[2].x=8;g.players[2].y=10;step(g,[move,wait,wait]);assert.equal(g.players[0].x,7);
for(const tile of ['steel','brick','water']){g=fixture();g.map[10][7]=tile;step(g,[move,wait,wait]);assert.equal(g.players[0].x,6);}
for(const tile of ['water','forest','ice']){g=fixture();g.map[10][8]=tile;step(g,[shoot,wait,wait]);assert.equal(g.players[1].hp,2);}
for(const tile of ['steel','brick']){g=fixture();g.map[10][8]=tile;step(g,[shoot,wait,wait]);assert.equal(g.players[1].hp,3);if(tile==='steel'){for(let i=0;i<5;i++)step(g,[shoot,wait,wait]);assert.equal(g.players[1].hp,3);assert.equal(g.map[10][8],'steel');}else{assert.equal(g.map[10][8],'ground');step(g,[shoot,wait,wait]);assert.equal(g.players[1].hp,2);}}
g=fixture();g.map[10][7]='forest';step(g,[move,wait,wait]);assert.equal(g.players[0].x,7);assert.equal(g.players[0].hp,3);
g=fixture();step(g,[turn('north'),wait,wait]);assert.equal(g.players[0].x,6);step(g,[move,wait,wait]);assert.equal(g.players[0].y,9);
g=fixture();g.tick=399;step(g,[wait,wait,wait]);assert.equal(g.reason,'turn limit');
// Safe starts, deterministic maps and reachable headquarters across many seeds.
for(let seed=0;seed<100;seed++){
 assert.ok(generateMap(seed).flat().every(t=>['ground','brick','steel','forest','base'].includes(t)));assert.equal(new Set(pickNames(seed)).size,3);assert.deepEqual(generateMap(seed),generateMap(seed));const game=createGame(seed);const distances=[];
 for(const p of game.players){const q=[[p.x,p.y,0]],seen=new Set([p.x+','+p.y]);while(q.length){const [x,y,cost]=q.shift();for(const b of game.bases)if(b.id!==p.id&&x===b.x&&y===b.y)distances.push(cost);for(const [dx,dy]of [[0,-1],[1,0],[0,1],[-1,0]]){const nx=x+dx,ny=y+dy,key=nx+','+ny,tile=game.map[ny]?.[nx];if(!tile||['steel','water'].includes(tile)||seen.has(key))continue;seen.add(key);q.push([nx,ny,cost+1]);}}}
 assert.equal(distances.length,6);assert.ok(distances.every(d=>d>=16&&d<=18));
 for(const p of game.players){for(let dir=0;dir<4;dir++){p.dir=dir;assert.notEqual(ray(game,p.id).kind,'tank');}}
 for(const action of [shoot,move,turn('north'),turn('east'),turn('south'),turn('west')]){const opening=createGame(seed);step(opening,[action,shoot,shoot]);assert.ok(opening.players.every(p=>p.hp===3));}
}
let wins=[0,0,0],draws=0,firstEliminations=0;
for(let seed=0;seed<12;seed++)for(let rotation=0;rotation<3;rotation++){
 g=createGame(seed,{analyses:profiles,rotation});const bots=examples.map((s,i)=>runInNewContext(s+';strategy',{Math:Object.assign(Object.create(Math),{random:rng(seed+i)})})),memories=[{},{},{}],frames=[snapshot(g)];let hadElimination=false;
 while(!g.done){const before=snapshot(memories),actions=bots.map((b,i)=>g.players[i].alive?b({...view(g,i),memory:memories[i]}):wait);step(g,actions);g.decisions.forEach((d,i)=>d.state.memory=before[i]);frames.push(snapshot(g));const live=g.players.filter(p=>p.alive);assert.ok(live.every(p=>passable(g.map[p.y][p.x],g.version)));assert.equal(new Set(live.map(p=>p.x+','+p.y)).size,live.length);if(!hadElimination&&live.length===2){firstEliminations++;hadElimination=true;assert.equal(g.done,false);}}
 if(g.winner===null)draws++;else wins[g.winner]++;assert.deepEqual(importReplay(JSON.parse(JSON.stringify(exportReplay(g,examples,frames)))).game,g);
}
assert.ok(wins.reduce((a,b)=>a+b,0)>0);assert.ok(firstEliminations>0);
g=createGame(4,{analyses:profiles});const frames=[snapshot(g)];step(g,[{type:'forfeit',reason:'Timeout'},wait,wait]);g.decisions.forEach(d=>d.state.memory={});frames.push(snapshot(g));step(g,[wait,{type:'forfeit',reason:'Syntax error'},wait]);g.decisions.forEach(d=>d.state.memory={});frames.push(snapshot(g));assert.deepEqual(importReplay(exportReplay(g,examples,frames)).game,g);
const inert=['function strategy(){throw new Error("must not run")}','function strategy(){return {type:"wait"}}','function strategy(){return {type:"shoot"}}'];assert.equal(importReplay(exportReplay(createGame(4),inert,[snapshot(createGame(4))])).game.tick,0);assert.throws(()=>importReplay({format:'codegames-tanks-replay'}));
// Legacy replay maps preserve version-1 firing lanes.
const legacy=createGame(12,{version:1,analyses:profiles}),legacyFrames=[snapshot(legacy)];step(legacy,[wait,shoot,shoot]);legacy.decisions.forEach(d=>d.state.memory={});legacyFrames.push(snapshot(legacy));assert.equal(legacy.players[1].hp,2);assert.deepEqual(importReplay(exportReplay(legacy,examples,legacyFrames)).game,legacy);
console.log('PASS: 3-player fire ordering, rotating ties, 3-hit tanks, base elimination, continued combat, third-player victory, per-player forfeit, all-player draw, collisions/slides, terrain, turns, 100 safe-start reachable maps, 36 complete matches, elimination-aware targeting and exact replay reconstruction.');console.log(`Wins: ${wins.join(' / ')}; draws: ${draws}; matches continuing after first elimination: ${firstEliminations}.`);
