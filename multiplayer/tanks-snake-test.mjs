import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import * as tanks from './tanks-engine.mjs';
import * as snake from './snake-engine.mjs';
import {gridSlots,namesFor,color,clone,cameraView} from './common.mjs';
import {examples as tankExamples} from '../tanks-three/examples.mjs';
import {examples as snakeExamples} from '../snake-bomb/examples.mjs';
import {drawBattle as drawTanks,renderSize as tankPixels} from './tanks-renderer.mjs';
import {drawBattle as drawSnakes,renderSize as snakePixels} from './snake-renderer.mjs';
const counts=[2,3,5,8,12,25,40],wait={type:'wait'},move={type:'move'},shoot={type:'shoot'},forward={turn:'forward',bomb:false};
const key=p=>p.x+','+p.y;
// Interior cells that remain available after reserving lanes and deployment areas.
// The perimeter and decorative grass do not count toward the wall minimum.
const eligibleWallCells = [[2, 378], [3, 216], [5, 825], [8, 762], [12, 1388], [25, 2025], [40, 4130]];
for (const [count, eligibleCells] of eligibleWallCells) {
  const previousWallChance = count === 3 ? 0.045 : 0.025;
  const minimum = 3 * Math.ceil(eligibleCells * previousWallChance);
  const layouts = new Set();
  for (const seed of [0, 1, 2, 3, 8, 21, 103, 12345, 0xffffffff]) {
    const map = snake.generateMap(seed, {count, mapVersion: 2});
    assert.deepEqual(snake.generateMap(seed, {count, mapVersion: 2}), map);
    const interior = map.slice(1, -1).map(row => row.slice(1, -1).map(tile => tile === 'wall'));
    const walls = interior.flat().filter(Boolean).length;
    assert.ok(walls >= minimum, `Snake Bomb: ${walls} walls, expected at least ${minimum} (${count} players, seed ${seed})`);
    if (count === 3) {
      for (const row of interior) assert.deepEqual(row, [...row].reverse(), 'Three-player walls must be mirrored');
    }
    layouts.add(JSON.stringify(interior));
  }
  assert.ok(layouts.size > 1, 'Seeds should produce different obstacle layouts');
}
function reachable(map,start,breach=false){const q=[start],seen=new Set([key(start)]);for(let i=0;i<q.length;i++){const p=q[i];for(const [dx,dy]of [[0,-1],[1,0],[0,1],[-1,0]]){const x=p.x+dx,y=p.y+dy,tile=map[y]?.[x],k=x+','+y;if(!tile||tile==='steel'||tile==='wall'||!breach&&(tile==='brick'||tile==='base')||seen.has(k))continue;seen.add(k);q.push({x,y});}}return seen;}
for(const count of counts)for(let seed=0;seed<8;seed++)for(const rotation of [0,count-1]){
 const names=namesFor(seed,count),g=tanks.createGame(seed,{names,rotation});assert.equal(g.players.length,count);assert.equal(g.bases.length,count);assert.deepEqual(g.map,tanks.generateMap(seed,{count}));assert.equal(new Set(g.players.map(key)).size,count);assert.ok(g.players.every(p=>tanks.passable(g.map[p.y][p.x])));assert.ok(g.players.every(p=>p.analysis&&p.speed>0));assert.ok(g.map.flat().every(t=>['ground','forest','steel','brick','base'].includes(t)));
 for(const p of g.players){const b=g.bases[p.id],n=g.map.length,[dx,dy]=tanks.VECTORS[p.dir];assert.ok(b.x===1||b.y===1||b.x===n-2||b.y===n-2);assert.equal(p.x,b.x+dx*2);assert.equal(p.y,b.y+dy*2);assert.equal(g.map[b.y-dy][b.x-dx],'steel');assert.ok(tanks.passable(g.map[p.y+dy][p.x+dx]));}
 const open=reachable(g.map,g.players[0]),breached=reachable(g.map,g.players[0],true);assert.ok(g.players.every(p=>open.has(key(p))),`tank starts disconnected, ${count}/${seed}/${rotation}`);assert.ok(g.bases.every(b=>breached.has(key(b))),`tank HQ unreachable, ${count}/${seed}/${rotation}`);
 for(const p of g.players){const facing=p.dir;for(let dir=0;dir<4;dir++){p.dir=dir;assert.notEqual(tanks.ray(g,p.id).kind,'tank',`initial firing lane, ${count}/${seed}/${rotation}/${p.id}/${dir}`);}p.dir=facing;}
 const opening=tanks.createGame(seed,{names,rotation});tanks.step(opening,opening.players.map(()=>shoot));assert.ok(opening.players.every(p=>p.hp===3));
 const s=snake.createGame(seed,{names,rotation});assert.equal(s.players.length,count);assert.deepEqual(s.map,snake.generateMap(seed,{count}));const cells=s.players.flatMap(p=>p.body);assert.equal(new Set(cells.map(key)).size,count*6);assert.ok(cells.every(c=>snake.passable(s.map[c.y][c.x])));assert.ok(s.players.every(p=>snake.view(s,p.id).sensors.options.every(o=>o.safe)));assert.ok(s.players.every(p=>p.analysis));const snakeOpen=reachable(s.map,s.players[0].body[0]);assert.ok(s.players.every(p=>snakeOpen.has(key(p.body[0]))));
}
// New layouts double each corresponding old map and protect a two-cell spawn radius.
for (const count of counts) for (let seed = 0; seed < 30; seed++) {
 const game = snake.createGame(seed, {names: namesFor(seed, count)});
 const walls = map => map.slice(1, -1).flatMap(row => row.slice(1, -1)).filter(t => t === 'wall').length;
 assert.equal(walls(game.map), 2 * walls(snake.generateMap(seed, {count, mapVersion: 2})));
 assert.ok(game.map.flat().every(t => t === 'wall' || t === 'ground'));
 for (const p of game.players) {
  const head = p.body[0];
  for (let y = head.y - 2; y <= head.y + 2; y++) for (let x = head.x - 2; x <= head.x + 2; x++) assert.equal(game.map[y][x], 'ground');
 }
}
assert.throws(()=>tanks.createGame(1,{names:['Max']}));assert.throws(()=>snake.createGame(1,{names:['Max']}));assert.throws(()=>gridSlots(1));assert.equal(namesFor(1,100).length,100);assert.equal(new Set(namesFor(1,100)).size,100);assert.match(color(500),/^#[0-9a-f]{6}$/);
// A high ID participates in fire ordering, kills, base breaches and win detection.
let g=tanks.createGame(4,{names:namesFor(4,12)});for(let y=1;y<g.map.length-1;y++)for(let x=1;x<g.map.length-1;x++)g.map[y][x]='ground';g.players.forEach((p,i)=>Object.assign(p,{alive:i>=10,x:i>=10?i+1:1,y:i>=10?10:i+1,dir:i===10?1:3,hp:3,speed:i===11?1:.2}));g.bases.forEach((b,i)=>b.active=i>=10);g.players[10].hp=1;g.players[11].hp=1;const acts=g.players.map(()=>wait);acts[10]=acts[11]=shoot;tanks.step(g,acts);assert.equal(g.winner,11);assert.equal(g.players[11].hp,1);assert.equal(g.effects.filter(e=>e.type==='shot').length,1);
// Concrete blocks movement and every shell, even when many other players exist.
g=tanks.createGame(2,{names:namesFor(2,25)});const p=g.players[24],[dx,dy]=tanks.VECTORS[p.dir],wall={x:p.x+dx,y:p.y+dy};g.map[wall.y][wall.x]='steel';const before={x:p.x,y:p.y};let actions=g.players.map(()=>wait);actions[24]=move;tanks.step(g,actions);assert.deepEqual({x:p.x,y:p.y},before);assert.equal(tanks.view(g,24).sensors.ahead.canMove,false);actions[24]=shoot;for(let i=0;i<4;i++)tanks.step(g,actions);assert.equal(g.map[wall.y][wall.x],'steel');assert.equal(p.hp,3);
// Base destruction removes only its owner; a third survivor continues.
g=tanks.createGame(1,{names:namesFor(1,8)});for(let y=1;y<g.map.length-1;y++)for(let x=1;x<g.map.length-1;x++)g.map[y][x]='ground';g.players.forEach((p,i)=>Object.assign(p,{x:2+i*2,y:3,dir:0}));Object.assign(g.players[7],{x:8,y:10,dir:1,speed:1});Object.assign(g.bases[6],{x:11,y:10});g.map[10][11]='base';g.map[10][10]='brick';actions=g.players.map(()=>wait);actions[7]=shoot;tanks.step(g,actions);assert.equal(g.bases[6].hp,1);tanks.step(g,actions);assert.equal(g.players[6].alive,false);assert.equal(g.players[7].alive,true);assert.equal(g.done,false);
// Per-player forfeit reaches the last survivor for arbitrary roster sizes.
for(const engine of [tanks,snake]){g=engine.createGame(1,{names:namesFor(1,25)});const actions=g.players.map((_,i)=>i===24?(engine===snake?forward:wait):{type:'forfeit',reason:'test'});engine.step(g,actions);assert.equal(g.winner,24);assert.equal(g.players[24].alive,true);}
// Snake bombs come from the vacated high-ID tail and obey three full cooldown turns.
g=snake.createGame(5,{names:namesFor(5,12)});const tail=clone(g.players[11].body.at(-1));actions=g.players.map(()=>forward);actions[11]={turn:'forward',bomb:true};snake.step(g,actions);assert.ok(g.bombs.some(b=>b.owner===11&&key(b)===key(tail)));assert.equal(g.players[11].bombCooldown,3);for(let i=0;i<3;i++){snake.step(g,actions);assert.equal(g.players[11].bombsDropped,1);}snake.step(g,actions);assert.equal(g.players[11].bombsDropped,2);
// High-ID blasts shorten rivals to four without bypassing the minimum floor.
function snakeFixture(){const g=snake.createGame(2,{names:namesFor(2,12)});for(let y=1;y<g.map.length-1;y++)for(let x=1;x<g.map.length-1;x++)g.map[y][x]='ground';g.players.forEach((p,i)=>{p.alive=i>=10;p.dir=1;p.body=Array.from({length:6},(_,j)=>({x:12-j,y:i===10?12:20}));});return g;}
g=snakeFixture();g.bombs=[{id:0,owner:10,x:13,y:20,placedAt:0,explodeAt:1}];snake.step(g,g.players.map(()=>forward));assert.equal(g.players[11].body.length,5);assert.equal(g.players[11].alive,true);g.bombs=[{id:1,owner:10,x:14,y:20,placedAt:0,explodeAt:2}];snake.step(g,g.players.map(()=>forward));assert.equal(g.players[11].body.length,4);assert.equal(g.players[11].alive,true);g.bombs=[{id:2,owner:10,x:15,y:20,placedAt:0,explodeAt:3}];snake.step(g,g.players.map(()=>forward));assert.equal(g.winner,10);assert.equal(g.players[11].eliminationReason,'blast hit at minimum length');
// A body-only blast kills a four-cell snake; own blasts remain harmless.
for (const owner of [10, 11]) {
 g=snakeFixture();
 g.players[11].body=g.players[11].body.slice(0,4);
 g.bombs=[{id:0,owner,x:10,y:20,placedAt:0,explodeAt:1}];
 snake.step(g,g.players.map(()=>forward));
 assert.equal(g.players[11].alive,owner===11);
}
// Every distinct bomb counts once, including simultaneous chain explosions.
for(const length of [4,5,6])for(const hits of [1,2,3]){
 g=snakeFixture();g.players[11].body=g.players[11].body.slice(0,length);
 g.bombs=Array.from({length:hits},(_,i)=>({id:i,owner:10,x:13+i,y:20,placedAt:0,explodeAt:1}));
 snake.step(g,g.players.map(()=>forward));
 assert.equal(g.players[11].alive,hits<=length-4);
 assert.equal(g.players[11].body.length,Math.max(4,length-hits));
}
// Real example strategies run larger rosters; all living pieces stay valid and distinct.
for(const [engine,examples]of [[tanks,tankExamples],[snake,snakeExamples]])for(const count of [2,3,5,12]){
 g=engine.createGame(15,{names:namesFor(15,count)});const memory=g.players.map(()=>({})),bots=g.players.map((_,i)=>runInNewContext(examples[i%examples.length]+';strategy',{Math:Object.create(Math)}));
 for(let turn=0;turn<45&&!g.done;turn++){const actions=g.players.map((p,i)=>p.alive?bots[i]({...engine.view(g,i),memory:memory[i]}):engine===snake?forward:wait);engine.step(g,actions);const living=g.players.filter(p=>p.alive),cells=engine===snake?living.flatMap(p=>p.body):living;assert.equal(new Set(cells.map(key)).size,cells.length);assert.ok(cells.every(c=>engine.passable(g.map[c.y][c.x])));if(engine===snake)assert.ok(g.players.every(p=>p.body.length>=4&&p.body.length<=6));}
}
// Large arenas keep bounded backing textures and valid high-ID palette accents.
const originalDocument=globalThis.document,createdCanvases=[];
function fakeCanvas(width=0){const calls=[],canvas={width,height:width};const gradient={addColorStop(offset,color){assert.ok(Number.isFinite(offset));assert.equal(typeof color,'string');}};const ctx=new Proxy({canvas,calls},{get(target,k){if(k in target)return target[k];if(k==='createLinearGradient'||k==='createRadialGradient')return()=>gradient;return(...args)=>{if(k==='setTransform')calls.push(args);};},set(target,k,value){if(['fillStyle','strokeStyle','shadowColor'].includes(k))assert.notEqual(value,undefined);target[k]=value;return true;}});canvas.getContext=()=>ctx;return canvas;}
try{globalThis.document={createElement(tag){assert.equal(tag,'canvas');const canvas=fakeCanvas();createdCanvases.push(canvas);return canvas;}};for(const [engine,draw,pixels]of [[tanks,drawTanks,tankPixels],[snake,drawSnakes,snakePixels]]){const game=engine.createGame(3,{names:namesFor(3,40)}),canvas=fakeCanvas(pixels(game));assert.ok(canvas.width<=2048);draw(canvas.getContext('2d'),game,{phase:.8});assert.ok(canvas.getContext('2d').calls.some(args=>args[0]===canvas.width/(game.map.length*48)));const view=cameraView(game,39);assert.equal(view.width,15*48);assert.ok(view.x>=0&&view.y>=0&&view.x+view.width<=game.map.length*48&&view.y+view.height<=game.map.length*48);draw(canvas.getContext('2d'),game,{phase:.5,focus:39});assert.ok(canvas.getContext('2d').calls.some(args=>args[0]===canvas.width/(15*48)&&(args[4]!==0||args[5]!==0)));}assert.ok(createdCanvases.every(c=>c.width<=2048&&c.height<=2048));}finally{globalThis.document=originalDocument;}
console.log('PASS: scalable tanks/snakes for 2/3/5/8/12/25/40 players, deterministic connected layouts, safe starts, all opponent HQ paths, no initial tank firing lanes, high-ID fire/forfeit/winner/bomb handling, concrete blocking, base breach, cooldown/minimum length and real-strategy movement invariants.');
