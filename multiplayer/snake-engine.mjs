import {gridSlots} from './common.mjs';
import {analyzeStrategy} from '../snake-bomb/complexity.mjs';
export const SIZE=21,COUNT=3,DIRS=['north','east','south','west'],VECTORS=[[0,-1],[1,0],[0,1],[-1,0]],TURNS=['forward','left','right'];
export const RULES={version:1,startLength:6,minLength:4,bombCooldown:3,bombFuse:2,blastRadius:2,blastDamage:1,turnLimit:300};
export const PLAYER_NAMES=['Max','Robin','Alex','Sam','Charlie','Taylor','Morgan','Jordan','Casey','Riley'];
export const clone=x=>JSON.parse(JSON.stringify(x));export const snapshot=clone;
export function rng(seed){return()=>{seed+=0x6D2B79F5;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};}
export function pickNames(seed){const random=rng(seed),pool=[...PLAYER_NAMES],names=[];while(names.length<COUNT)names.push(pool.splice(Math.floor(random()*pool.length),1)[0]);return names;}
export const inside=(x,y,size=SIZE)=>x>=0&&y>=0&&x<size&&y<size;
export const passable=t=>t==='ground'||t==='grass';
const slots=[[10,6,2],[6,15,1],[14,15,3]];
export function generateMap(seed, {count = 3, mapVersion = 3} = {}) {
 if (![1, 2, 3].includes(mapVersion)) throw new Error('Unsupported Snake Bomb map version');
 const mirrored = count === 3;
 const {size, slots: starts} = mirrored ? {size: SIZE, slots} : gridSlots(count, {snake: true});
 const random = rng(seed);
 const map = Array.from({length: size}, (_, y) => Array.from({length: size}, (_, x) =>
  x === 0 || y === 0 || x === size - 1 || y === size - 1 ? 'wall' : 'ground'));
 const reserved = new Uint8Array(size * size);
 function reserve(x, y) {
  if (x > 0 && y > 0 && x < size - 1 && y < size - 1) reserved[y * size + x] = 1;
 }
 if (mirrored) {
  for (let y = 1; y < size - 1; y++) reserve(10, y);
  for (const [hx, hy, dir] of starts) {
   const [dx, dy] = VECTORS[dir];
   for (let i = -2; i < 6; i++) for (let side = -1; side <= 1; side++) {
    reserve(hx - dx * i + dy * side, hy - dy * i - dx * side);
   }
  }
 } else {
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
   if ([1, 2].includes(x % 12) || [5, 6].includes(y % 12)) reserve(x, y);
  }
  for (const [hx, hy] of starts) {
   for (let y = hy - 2; y <= hy + 6; y++) for (let x = hx - 2; x <= hx + 2; x++) reserve(x, y);
  }
 }

 if (mapVersion === 3) {
  // Keep a two-cell square clear around each initial head, including diagonals.
  for (const [hx, hy] of starts) {
   for (let y = hy - 2; y <= hy + 2; y++) for (let x = hx - 2; x <= hx + 2; x++) reserve(x, y);
  }
  const previous = generateMap(seed, {count, mapVersion: 2});
  const previousWalls = previous.slice(1, -1).reduce((total, row) =>
   total + row.slice(1, -1).filter(tile => tile === 'wall').length, 0);
  const candidates = [];
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
   if (!reserved[y * size + x] && (!mirrored || x > 1 && y > 1 && x < size - 2 && y < size - 2)) candidates.push([x, y]);
  }
  const target = previousWalls * 2;
  if (target > candidates.length) throw new Error('Insufficient space for Snake Bomb obstacles');
  for (let i = 0; i < target; i++) {
   const index = i + Math.floor(random() * (candidates.length - i));
   [candidates[i], candidates[index]] = [candidates[index], candidates[i]];
   const [x, y] = candidates[i];
   map[y][x] = 'wall';
  }
  return map;
 }
 const oldWallChance = mirrored ? 0.045 : 0.025;
 const wallChance = mapVersion === 2 ? 3 * oldWallChance : oldWallChance;
 const grassChance = mirrored ? 0.115 : 0.095;
 const margin = mirrored ? 2 : 1;
 const lastX = mirrored ? (size - 1) / 2 : size - 2;
 const cellsPerGroup = mirrored ? 2 : 1;
 const openGroups = [];
 let wallGroups = 0;
 function paint(x, y, tile) {
  map[y][x] = tile;
  if (mirrored) map[y][size - 1 - x] = tile;
 }
 for (let y = margin; y < size - margin; y++) for (let x = margin; x <= lastX; x++) {
  // Consume the same seeded draws on protected cells to reconstruct older replays.
  const roll = random();
  if (reserved[y * size + x]) continue;
  if (roll < wallChance) {
   paint(x, y, 'wall');
   wallGroups++;
  } else {
   if (roll < wallChance + grassChance) paint(x, y, 'grass');
   if (mapVersion === 2) openGroups.push([x, y]);
  }
 }
 if (mapVersion === 2) {
  // Triple the former expected interior wall count, even on sparse seeds.
  const eligibleCells = (wallGroups + openGroups.length) * cellsPerGroup;
  const minimumWalls = 3 * Math.ceil(eligibleCells * oldWallChance);
  const requiredGroups = Math.ceil(minimumWalls / cellsPerGroup);
  while (wallGroups < requiredGroups) {
   const index = Math.floor(random() * openGroups.length);
   const [x, y] = openGroups[index];
   openGroups[index] = openGroups[openGroups.length - 1];
   openGroups.pop();
   paint(x, y, 'wall');
   wallGroups++;
  }
 }
 return map;
}
const fallback=analyzeStrategy('function strategy(){return {turn:"forward",bomb:false}}');
export function createGame(seed,{names=pickNames(seed),analyses=null,rotation=0,mapVersion=3,blastRulesVersion=3}={}){
 if(![1,2,3].includes(blastRulesVersion))throw new Error('Unsupported Snake Bomb blast rules');
 const COUNT=names.length;if(COUNT<2)throw new Error('A match needs at least two players');analyses??=Array(COUNT).fill(fallback);const starts=COUNT===3?slots:gridSlots(COUNT,{snake:true}).slots;
 rotation=((rotation%COUNT)+COUNT)%COUNT;
 return {version:1,mapVersion,blastRulesVersion,seed:seed>>>0,names:[...names],rotation,tick:0,map:generateMap(seed,{count:COUNT,mapVersion}),players:Array.from({length:COUNT},(_,id)=>{const slot=(id+rotation)%COUNT,[x,y,dir]=starts[slot],[dx,dy]=VECTORS[dir];return {id,slot,dir,body:Array.from({length:6},(_,i)=>({x:x-dx*i,y:y-dy*i})),alive:true,bombCooldown:0,lastAction:null,bombsDropped:0,hits:0,segmentsLost:0,analysis:analyses[id]??null,eliminatedAt:null,eliminationReason:null};}),bombs:[],nextBombId:0,events:[],effects:[],decisions:[],done:false,winner:null,reason:null};
}
const key=p=>p.x+','+p.y;
export function blastCells(g,bomb){const cells=[{x:bomb.x,y:bomb.y}];for(const [dx,dy]of VECTORS)for(let n=1;n<=RULES.blastRadius;n++){const x=bomb.x+dx*n,y=bomb.y+dy*n;if(!inside(x,y,g.map.length)||g.map[y][x]==='wall')break;cells.push({x,y});}return cells;}
export function upcomingBlasts(g,tick=g.tick+1){const set=new Set(g.bombs.filter(b=>b.explodeAt<=tick).map(b=>b.id));let changed=true;while(changed){changed=false;for(const b of g.bombs.filter(b=>set.has(b.id))){const cells=new Set(blastCells(g,b).map(key));for(const other of g.bombs)if(!set.has(other.id)&&cells.has(key(other))){set.add(other.id);changed=true;}}}return g.bombs.filter(b=>set.has(b.id)).map(b=>({...clone(b),cells:blastCells(g,b)}));}
export function view(g,id){
 const self=g.players[id],occupied=new Set(g.players.filter(p=>p.alive).flatMap(p=>p.body.slice(0,-1)).map(key)),hazards=upcomingBlasts(g).filter(b=>b.owner!==id),danger=new Set(hazards.flatMap(b=>b.cells).map(key));
 const options=TURNS.map(turn=>{const dir=(self.dir+(turn==='left'?3:turn==='right'?1:0))%4,[dx,dy]=VECTORS[dir],x=self.body[0].x+dx,y=self.body[0].y+dy,safe=inside(x,y,g.map.length)&&passable(g.map[y][x])&&!occupied.has(x+','+y);const space=VECTORS.filter(([a,b])=>inside(x+a,y+b,g.map.length)&&passable(g.map[y+b][x+a])&&!occupied.has((x+a)+','+(y+b))).length;return {turn,dir,x,y,safe,danger:danger.has(x+','+y),space};});
 return {tick:g.tick,seed:g.seed,width:g.map.length,height:g.map.length,directions:[...DIRS],rules:{...RULES,blastDamage:g.blastRulesVersion>=3?1:2},self:clone(self),enemies:clone(g.players.filter(p=>p.id!==id&&p.alive)),players:clone(g.players),map:clone(g.map),bombs:clone(g.bombs),danger:hazards.flatMap(b=>b.cells.map(c=>({...c,owner:b.owner,bombId:b.id}))),sensors:{options}};
}
export function validAction(a){return !!a&&(TURNS.includes(a.turn)&&(a.bomb===undefined||typeof a.bomb==='boolean')||a.type==='forfeit'&&typeof a.reason==='string'&&a.reason.length<=500);}
export function step(g,actions){
 const COUNT=g.players.length;
 if(g.done)return g;g.tick++;g.events=[];g.effects=[];
 const acts=Array.from({length:COUNT},(_,id)=>actions[id]??{turn:'forward',bomb:false});
 g.decisions=acts.map((action,id)=>({action:clone(action),state:view({...g,tick:g.tick-1},id),accepted:validAction(action)&&action.type!=='forfeit'&&g.players[id].alive,outcome:[]}));
 const log=(id,text)=>{g.events.push({tick:g.tick,id,text});g.decisions[id].outcome.push(text);};
 function eliminate(id,reason){const p=g.players[id];if(!p.alive)return;p.alive=false;p.eliminatedAt=g.tick;p.eliminationReason=reason;g.effects.push({type:'elimination',id,body:clone(p.body)});log(id,'Eliminated · '+reason);}
 for(const p of g.players){if(!p.alive)continue;const a=acts[p.id];if(a.type==='forfeit'){eliminate(p.id,'strategy error: '+a.reason);continue;}if(!validAction(a)){eliminate(p.id,'invalid action');continue;}
  p.lastAction=a.turn+(a.bomb?' + bomb':'');
  if(a.bomb&&p.bombCooldown===0&&!g.bombs.some(b=>key(b)===key(p.body.at(-1)))){const tail=p.body.at(-1),bomb={id:g.nextBombId++,owner:p.id,x:tail.x,y:tail.y,placedAt:g.tick,explodeAt:g.tick+RULES.bombFuse};g.bombs.push(bomb);p.bombCooldown=RULES.bombCooldown;g.effects.push({type:'plant',...bomb});p.bombsDropped++;log(p.id,'Bomb armed · detonates on turn '+bomb.explodeAt);}
  else{if(a.bomb)log(p.id,p.bombCooldown?'Bomb cooling down':'Bomb already here');p.bombCooldown=Math.max(0,p.bombCooldown-1);}
 }
 const moving=g.players.filter(p=>p.alive),next=moving.map(p=>{const a=acts[p.id],dir=(p.dir+(a.turn==='left'?3:a.turn==='right'?1:0))%4,[dx,dy]=VECTORS[dir];return {id:p.id,dir,x:p.body[0].x+dx,y:p.body[0].y+dy};});
 const occupied=new Set(moving.flatMap(p=>p.body.slice(0,-1)).map(key)),fatal=new Map();
 for(const n of next){if(!inside(n.x,n.y,g.map.length)||!passable(g.map[n.y][n.x]))fatal.set(n.id,'wall collision');else if(occupied.has(key(n)))fatal.set(n.id,'body collision');if(next.some(q=>q.id!==n.id&&key(q)===key(n)))fatal.set(n.id,'head-on collision');}
 for(const n of next){const p=g.players[n.id],from=clone(p.body);p.dir=n.dir;p.body=[{x:n.x,y:n.y},...p.body.slice(0,-1)];g.effects.push({type:'move',id:p.id,from,to:clone(p.body)});if(fatal.has(p.id))eliminate(p.id,fatal.get(p.id));else log(p.id,'Moved '+acts[p.id].turn);}
 // All explosions and chain reactions are resolved together after movement.
 const exploding=upcomingBlasts(g,g.tick),blastIds=new Set(exploding.map(b=>b.id));
 for(const b of exploding)g.effects.push({type:'blast',...b});
 for(const p of g.players.filter(p=>p.alive)){
  const hits=exploding.filter(b=>b.owner!==p.id&&b.cells.some(c=>p.body.some(s=>key(c)===key(s))));if(!hits.length)continue;
  const headHit=hits.some(b=>b.cells.some(c=>key(c)===key(p.body[0]))),before=p.body.length;
  const lethal=g.blastRulesVersion>=3?hits.length>before-RULES.minLength:before===RULES.minLength&&(g.blastRulesVersion===2||headHit);
  if(lethal){
   if(g.blastRulesVersion>=3){p.body=p.body.slice(0,RULES.minLength);p.segmentsLost+=before-p.body.length;}
   eliminate(p.id,g.blastRulesVersion>=2?'blast hit at minimum length':'head hit at minimum length');log(p.id,'No armor segments left');
  }
  else{p.body=p.body.slice(0,Math.max(RULES.minLength,before-(g.blastRulesVersion>=3?1:2)*hits.length));p.segmentsLost+=before-p.body.length;log(p.id,'Blast · '+(before-p.body.length)+' segments lost · length '+p.body.length);}
  for(const b of hits)g.players[b.owner].hits++;
 }
 g.bombs=g.bombs.filter(b=>!blastIds.has(b.id));
 const alive=g.players.filter(p=>p.alive);
 if(alive.length<=1){g.done=true;g.winner=alive[0]?.id??null;g.reason=alive.length?'last snake standing':'all snakes eliminated';}
 else if(g.tick>=RULES.turnLimit){g.done=true;const max=Math.max(...alive.map(p=>p.body.length)),leaders=alive.filter(p=>p.body.length===max);g.winner=leaders.length===1?leaders[0].id:null;g.reason=leaders.length===1?'longest snake at turn limit':'turn limit draw';}
 return g;
}
