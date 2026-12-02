import assert from 'node:assert/strict';
import * as tanks from './tanks-engine.mjs';
import {shotGeometry,drawBattle,tankPose} from './tanks-renderer.mjs';
import {create,record,readReplay,snapshot} from './engines.mjs';
const wait={type:'wait'},names=['Max','Robin','Taylor'];
for(let direction=0;direction<4;direction++)for(const kind of ['tank','base','brick','steel']){
 const g=tanks.createGame(8,{names}),[dx,dy]=tanks.VECTORS[direction],[mx,my]=tanks.VECTORS[(direction+1)%4];
 for(let y=1;y<g.map.length-1;y++)for(let x=1;x<g.map.length-1;x++)g.map[y][x]='ground';
 Object.assign(g.players[0],{x:10,y:10,dir:direction,speed:1});
 Object.assign(g.players[1],{x:2,y:2,dir:(direction+1)%4});
 Object.assign(g.players[2],{x:18,y:18});
 const x=10+dx*3,y=10+dy*3,actions=[{type:'shoot'},wait,wait];
 if(kind==='tank'){Object.assign(g.players[1],{x:x-mx,y:y-my});actions[1]={type:'move'};}
 else if(kind==='base'){Object.assign(g.bases[1],{x,y});g.map[y][x]='base';}
 else g.map[y][x]=kind;
 tanks.step(g,actions);
 const shot=g.effects.find(effect=>effect.type==='shot');
 assert.equal(shot.id,0,'The shooter ID must survive a hit on a differently oriented opponent');
 assert.equal(shot.direction,direction);assert.equal(shot.kind,kind);
 if(kind==='tank'||kind==='base')assert.equal(shot.targetId,1);
 const geometry=shotGeometry(shot);
 assert.equal(geometry.sx,10*48+24+dx*24);assert.equal(geometry.sy,10*48+24+dy*24);
 assert.equal(geometry.dx,dx);assert.equal(geometry.dy,dy);
 assert.equal(dx?geometry.sy:geometry.sx,dx?geometry.ey:geometry.ex,'The whole shell path stays on the muzzle axis');
 // Older native replay effects may have the victim's ID and no direction.
 const legacy={...shot,id:1};delete legacy.direction;assert.deepEqual(shotGeometry(legacy),geometry);
 assert.ok((geometry.ex-geometry.sx)*dx+(geometry.ey-geometry.sy)*dy>=0);
}
for(const count of [2,3,4,8,12,40])for(let seed=0;seed<12;seed++){
 const map=tanks.generateMap(seed,{count});
 for(const [cx,cy]of tanks.perimeterLayout(count).forts){
  for(let y=Math.max(1,cy-3);y<=Math.min(map.length-2,cy+3);y++)for(let x=Math.max(1,cx-3);x<=Math.min(map.length-2,cx+3);x++){
   if(Math.abs(x-cx)<=1&&Math.abs(y-cy)<=1)continue;
   assert.ok(!['brick','steel'].includes(map[y][x]),`Shield clearance ${count}/${seed}/${cx}/${cy}/${x}/${y}`);
  }
 }
 assert.notDeepEqual(map,map.map(row=>[...row].reverse()),'New terrain must not be mirrored');
 assert.notDeepEqual(map,tanks.generateMap(seed+100,{count}),'Independent seeds must change terrain');
}
// Every direction: a tank leaving the firing lane takes no damage, and the shell
// keeps going to the wall behind its old position instead of following that tank.
for(let direction=0;direction<4;direction++){
 const g=tanks.createGame(8,{names}),[dx,dy]=tanks.VECTORS[direction],[mx,my]=tanks.VECTORS[(direction+1)%4];
 for(let y=1;y<g.map.length-1;y++)for(let x=1;x<g.map.length-1;x++)g.map[y][x]='ground';
 Object.assign(g.players[0],{x:10,y:10,dir:direction});Object.assign(g.players[1],{x:10+dx*3,y:10+dy*3,dir:(direction+1)%4});Object.assign(g.players[2],{x:18,y:18});
 tanks.step(g,[{type:'shoot'},{type:'move'},wait]);
 const shot=g.effects.find(e=>e.type==='shot'),geometry=shotGeometry(shot);
 assert.equal(g.players[1].hp,3);assert.equal(shot.kind,'steel');assert.equal(shot.targetId,undefined);
 assert.equal(dx?geometry.ey:geometry.ex,dx?geometry.sy:geometry.sx);
 assert.ok((shot.x-10)*dx+(shot.y-10)*dy>3);
 assert.equal(g.players[1].x,10+dx*3+mx);assert.equal(g.players[1].y,10+dy*3+my);
}
// Tripling cover must not triple the fixed HQ shields or change old replay maps.
for(const count of [2,3,5,8,12,25,40])for(let seed=0;seed<40;seed++){
 const previous=tanks.generateMap(seed,{count,version:5}),dense=tanks.generateMap(seed,{count,version:6}),{forts}=tanks.perimeterLayout(count);
 const countCover=map=>{let brick=0,steel=0;for(let y=1;y<map.length-1;y++)for(let x=1;x<map.length-1;x++){
  if(map[y][x]==='steel')steel++;
  if(map[y][x]==='brick'&&!forts.some(([bx,by])=>Math.abs(bx-x)<=1&&Math.abs(by-y)<=1))brick++;
 }return {brick,steel};};
 const old=countCover(previous),current=countCover(dense);assert.equal(current.brick,old.brick*3);assert.equal(current.steel,old.steel*3);
 for(const [bx,by]of forts)for(let y=Math.max(0,by-3);y<=Math.min(dense.length-1,by+3);y++)for(let x=Math.max(0,bx-3);x<=Math.min(dense.length-1,bx+3);x++)assert.equal(dense[y][x],previous[y][x]);
}
const sources=names.map(()=> 'function strategy(){return {type:"wait"}}');
for(const version of [3,4,5,6]){
 const game=create('tanks',81,names,sources,0,undefined,undefined,version),data=record(game,sources,[snapshot(game)]);
 assert.equal(data.tankVersion,version);assert.deepEqual(readReplay(data).game.map,game.map);
}
console.log('PASS: four-direction shots into moving tanks, HQs, brick and concrete; stable shooter/target IDs, muzzle-aligned paths, legacy effect geometry, random asymmetric terrain, two-cell HQ shield clearance and v3/v4/v5/v6 map replay compatibility');

// Paused replay frames retain muzzle flashes; playback and waiting frames do not.
const previousDocument=globalThis.document;
function fakeContext(canvas={width:1008,height:1008}){
 const state={canvas,flashes:0,translations:[]},gradient={addColorStop(){}};
 return new Proxy(state,{get(target,key){if(key in target)return target[key];if(key==='createLinearGradient'||key==='createRadialGradient')return()=>gradient;if(key==='translate')return(x,y)=>target.translations.push([x,y]);if(key==='fill')return()=>{if(target.fillStyle==='#ffdf84')target.flashes++;};return()=>{};},set(target,key,value){target[key]=value;return true;}});
}
try{
 globalThis.document={createElement(){const canvas={width:0,height:0},context=fakeContext(canvas);canvas.getContext=()=>context;return canvas;}};
 // Exercise drawBattle itself so a firing-dependent timing shortcut cannot hide
 // behind an otherwise correct position helper.
 const moving=tanks.createGame(11,{names});
 for(let y=1;y<moving.map.length-1;y++)for(let x=1;x<moving.map.length-1;x++)moving.map[y][x]='ground';
 Object.assign(moving.players[0],{x:10,y:10,dir:1});Object.assign(moving.players[1],{x:13,y:10,dir:0});Object.assign(moving.players[2],{x:18,y:18});
 const before=tanks.snapshot(moving);tanks.step(moving,[{type:'shoot'},{type:'move'},wait]);
 for(const phase of [.1,.25,.5,.75]){
  const fired=fakeContext(),quiet=fakeContext(),withoutShots={...moving,effects:moving.effects.filter(e=>e.type!=='shot')};
  drawBattle(fired,moving,{phase,previous:before});drawBattle(quiet,withoutShots,{phase,previous:before});
  assert.deepEqual(fired.translations.slice(3,6),quiet.translations.slice(3,6),'Movement timing must be identical with or without a shot');
  const [x,y]=fired.translations[4],smooth=phase*phase*(3-2*phase);assert.equal(x,13*48+24);assert.equal(y,(10-smooth)*48+24);
  assert.deepEqual(tankPose(moving.players[1],moving,phase,before),tankPose(moving.players[1],withoutShots,phase,before));
 }
 const game=tanks.createGame(100,{names});tanks.step(game,[{type:'shoot'},wait,wait]);
 assert.equal(game.effects.filter(e=>e.type==='shot').length,1);
 for(const [phase,showMuzzleFlash,expected]of [[1,true,1],[1,false,0],[.1,false,1],[.8,false,0]]){
  const context=fakeContext();drawBattle(context,game,{phase,showMuzzleFlash});assert.equal(context.flashes,expected);
 }
 for(const [phase,showMuzzleFlash]of [[1,true],[.1,false]]){
  // A tank may fire and then be destroyed later in the same turn.
  game.players[0].alive=false;
  let context=fakeContext();drawBattle(context,game,{phase,showMuzzleFlash});assert.equal(context.flashes,0,'Destroyed tanks have no muzzle flash');
  game.players[0].alive=true;
  context=fakeContext();drawBattle(context,game,{phase,showMuzzleFlash,hideMuzzleFlash:true});assert.equal(context.flashes,0,'The last replay frame suppresses all flashes');
  game.done=true;
  context=fakeContext();drawBattle(context,game,{phase,showMuzzleFlash});assert.equal(context.flashes,0,'Finished games have no muzzle flash');
  game.done=false;
 }
 tanks.step(game,[wait,wait,wait]);const context=fakeContext();drawBattle(context,game,{phase:1,showMuzzleFlash:true});assert.equal(context.flashes,0);
}finally{if(previousDocument===undefined)delete globalThis.document;else globalThis.document=previousDocument;}
console.log('PASS: paused shot frames keep a muzzle flash; animation uses a short flash; wait/dead/final frames never retain it');

console.log("PASS: independent full-turn tank motion, straight misses, triple field cover and preserved HQ clearances");
