import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {createGame,generate,view,step,initiativeForTurn} from './doom-engine.mjs';
import {walkingGraph,walkingDistances,DIRS,blocked} from './doom-legacy/engine.mjs';
import {examples} from './doom-legacy/examples.mjs';
const wait={type:'wait'},move={type:'move'},shoot={type:'shoot'},turn=direction=>({type:'turn',direction}),key=p=>p.room+':'+p.x+':'+p.y;
const names=n=>Array.from({length:n},(_,i)=>'Player '+i);
function invariant(g){const live=g.players.filter(p=>p.alive);assert.equal(new Set(live.map(key)).size,live.length);for(const p of live){const room=g.map.rooms[p.room];assert.ok(room&&!blocked(room,p.x,p.y));}}
function roomFixture(n=4){const g=createGame(1,{names:names(n)}),room=g.objective.room;g.objective.x=2;g.objective.y=2;for(let i=0;i<n;i++){const p=g.players[i];Object.assign(p,{room,x:i%5,y:Math.floor(i/5)+1,facing:'east'});}return g;}
let rectangles=0;
for(const count of [2,3,5,8,12,25,32])for(const seed of [0,1,7]){
 const g=createGame(seed,{names:names(count)}),same=createGame(seed,{names:names(count)});assert.deepEqual(g,same);assert.equal(g.players.length,count);invariant(g);assert.ok(g.turnLimit>=g.spawnBalance.walkingTurns+5);
 const graph=walkingGraph(g.map),flag=walkingDistances(graph,[g.objective]),zoneTargets=[...graph.values()].filter(p=>p.room===g.objective.room&&Math.abs(p.x-g.objective.x)+Math.abs(p.y-g.objective.y)<=1),zone=walkingDistances(graph,zoneTargets),flagTurns=walkingDistances(graph,[g.objective],{turns:true}),zoneTurns=walkingDistances(graph,zoneTargets,{turns:true});
 for(const p of g.players){assert.equal(flag.get(key(p)),g.spawnBalance.flagSteps);assert.equal(zone.get(key(p)),g.spawnBalance.zoneSteps);assert.equal(flagTurns.get(key(p)+':'+p.facing),g.spawnBalance.walkingTurns);assert.equal(zoneTurns.get(key(p)+':'+p.facing),g.spawnBalance.zoneWalkingTurns);}
 assert.equal(flag.size,graph.size);for(const r of g.map.rooms){assert.ok([[1,1],[1,2],[2,1]].some(([w,h])=>r.w===w&&r.h===h));assert.ok(r.doors.length>=1&&r.doors.length<=(r.w*r.h===1?4:6));assert.equal(new Set(r.doors.map(d=>d.id)).size,r.doors.length);if(r.w*r.h===2)rectangles++;for(const d of r.doors){assert.ok(!blocked(r,d.x,d.y));const mate=g.map.rooms[d.to].doors.find(e=>e.id===d.id);assert.ok(mate&&mate.to===r.id);}}
 for(let i=0;i<count;i++)assert.equal(initiativeForTurn(g,i+1),i%count);
 const rotated=createGame(seed,{names:names(count),rotation:count-1});assert.deepEqual(rotated.players[0].spawn,g.players[count-1].spawn);
}
assert.ok(rectangles>0);assert.notDeepEqual(generate(1,8).map,generate(2,8).map);
// The collision cascade A→B→stationary C cannot create an overlap.
let g=roomFixture();Object.assign(g.players[0],{x:0,y:0,facing:'east'});Object.assign(g.players[1],{x:1,y:0,facing:'east'});Object.assign(g.players[2],{x:2,y:0,facing:'north'});Object.assign(g.players[3],{x:4,y:4});step(g,[move,move,wait,wait]);assert.deepEqual(g.players.slice(0,3).map(p=>[p.x,p.y]),[[0,0],[1,0],[2,0]]);invariant(g);
// Swapping otherwise clear cells is allowed.
g=roomFixture();Object.assign(g.players[0],{x:0,y:0,facing:'east'});Object.assign(g.players[1],{x:1,y:0,facing:'west'});Object.assign(g.players[2],{x:3,y:4});Object.assign(g.players[3],{x:4,y:4});step(g,[move,move,wait,wait]);assert.deepEqual(g.players.slice(0,2).map(p=>p.x),[1,0]);invariant(g);
// A ray stops at the first active enemy and that enemy's shot is cancelled.
g=roomFixture();Object.assign(g.players[0],{x:0,y:0,facing:'east'});Object.assign(g.players[1],{x:2,y:0,facing:'west'});Object.assign(g.players[2],{x:4,y:0,facing:'west'});Object.assign(g.players[3],{x:4,y:4});assert.equal(view(g,0).enemies.find(e=>e.id===2).canShoot,false);step(g,[shoot,shoot,wait,wait]);assert.equal(g.players[0].hits,1);assert.equal(g.players[1].resets,1);assert.equal(g.players[0].resets,0);assert.equal(g.players[2].resets,0);assert.ok(g.events.some(e=>e.id===1&&e.text.includes('cancelled')));invariant(g);
// Room boundaries stop every shot, including a room with a door in the firing line.
g=createGame(2,{names:names(5)});const door=g.map.rooms[g.players[0].room].doors[0],entry=g.map.rooms[door.to].doors.find(d=>d.id===door.id);Object.assign(g.players[0],{x:door.x,y:door.y,facing:door.direction});Object.assign(g.players[1],{room:door.to,x:entry.x,y:entry.y});step(g,[shoot,wait,wait,wait,wait]);assert.equal(g.players[1].resets,0);assert.equal(g.players[0].hits,0);invariant(g);
// Two and three contestants both pause the flag. One remaining holder can capture.
g=roomFixture();Object.assign(g.players[0],{x:2,y:2});Object.assign(g.players[1],{x:1,y:2});Object.assign(g.players[2],{x:3,y:2});Object.assign(g.players[3],{x:4,y:4});step(g,[wait,wait,wait,wait]);assert.equal(g.objective.contested,true);assert.equal(g.objective.holder,null);assert.equal(g.players[0].score,0);Object.assign(g.players[1],g.players[1].spawn);Object.assign(g.players[2],g.players[2].spawn);for(let t=0;t<5;t++)step(g,[wait,wait,wait,wait]);assert.equal(g.winner,0);
// Reset displacement preserves the occupant's score and never uses another reserved spawn.
g=roomFixture();const room=g.players[0].room;Object.assign(g.players[0],{x:0,y:0,facing:'east'});Object.assign(g.players[1],{x:2,y:0,facing:'west',spawn:{room,x:4,y:4,facing:'north'}});Object.assign(g.players[2],{x:4,y:4,score:3});Object.assign(g.players[3],{x:3,y:4});step(g,[shoot,wait,wait,wait]);assert.equal(g.players[1].x,4);assert.equal(g.players[1].y,4);assert.notEqual(key(g.players[2]),room+':4:4');assert.equal(g.players[2].resets,0);invariant(g);
// A forfeit excludes only that player from shooting and flag contention.
g=roomFixture();step(g,[{type:'forfeit',reason:'Timeout'},wait,wait,wait]);assert.equal(g.done,false);assert.equal(g.players[0].alive,false);assert.equal(g.players[0].eliminationReason,'strategy error: Timeout');step(g,[wait,{type:'forfeit',reason:'test'},{type:'forfeit',reason:'test'},wait]);assert.equal(g.winner,3);
// Original strategies operate against arbitrary rosters and complete deterministic matches.
let completed=0,captures=0;
for(const count of [2,3,5,8,12]){
 g=createGame(12,{names:names(count)});const bots=g.players.map((_,i)=>runInNewContext(examples[i%examples.length]+';strategy',{Math})),memory=g.players.map(()=>({}));while(!g.done){const actions=bots.map((b,i)=>b({...view(g,i),memory:memory[i]}));step(g,actions);invariant(g);}completed++;if(g.reason==='flag captured')captures++;
}
assert.ok(captures>0);
console.log(`PASS Capture Arena: no retry loop; seeded connected square/rectangular mazes; equal steps and turns to flag and zone for 2/3/5/8/12/25/32 players; bounded-degree doors; spawn rotation; collision cascades; room-limited first-hit rays; initiative cancellation; reset displacement; N-way contests; forfeits; ${completed} complete strategy matches (${captures} captures).`);
