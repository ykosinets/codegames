import {gridSlots,namesFor} from './common.mjs';
import {analyzeStrategy} from '../tanks-three/complexity.mjs';
export const SIZE=21,COUNT=3,DIRS=['north','east','south','west'],VECTORS=[[0,-1],[1,0],[0,1],[-1,0]],ACTIONS=['move','turn','shoot','wait'];
export const RULES={version:3,tankHp:3,baseHp:1,brickHp:1,turnLimit:400};
export const PLAYER_NAMES=['Max','Robin','Alex','Sam','Charlie','Taylor','Morgan','Jordan','Casey','Riley'];
export const clone=x=>JSON.parse(JSON.stringify(x));
export function rng(seed){return()=>{seed+=0x6D2B79F5;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};}
export function pickNames(seed){const random=rng(seed),pool=[...PLAYER_NAMES],names=[];while(names.length<COUNT)names.push(pool.splice(Math.floor(random()*pool.length),1)[0]);return names;}
export const inside=(x,y,size=SIZE)=>x>=0&&y>=0&&x<size&&y<size;
export const passable=(t,version=3)=>['ground','forest'].includes(t)||(version<3&&t==='ice');
const slots=[[10,3,2],[3,10,1],[17,10,3]],forts=[[10,1],[1,10],[19,10]];
export function perimeterLayout(count){
 if(!Number.isSafeInteger(count)||count<2)throw new Error('A match needs at least two players');
 const size=Math.max(21,Math.ceil(count/4)*8+5),starts=[],bases=[];
 for(let i=0;i<count;i++){
  const offset=4+Math.floor(i/4)*8;
  const positions=[[[offset,3,2],[offset,1]],[[size-4,offset,3],[size-2,offset]],[[size-1-offset,size-4,0],[size-1-offset,size-2]],[[3,size-1-offset,1],[1,size-1-offset]]];
  const [tank,base]=positions[i%4];starts.push(tank);bases.push(base);
 }
 return {size,slots:starts,forts:bases};
}
function generatePerimeterMap(seed,count,clearance=false){
 const {size,slots:starts,forts:bases}=perimeterLayout(count),random=rng(seed);
 const map=Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>{
  if(x===0||y===0||x===size-1||y===size-1)return 'steel';
  const roll=random();return roll<.15?'brick':roll<.19?'steel':roll<.31?'forest':'ground';
 }));
 for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
  if(x>=3&&x<=5||x>=size-6&&x<=size-4||y>=3&&y<=5||y>=size-6&&y<=size-4)map[y][x]='ground';
 }
 for(const [cx,cy]of bases){
  for(let y=cy-1;y<=cy+1;y++)for(let x=cx-1;x<=cx+1;x++)if(x>0&&y>0&&x<size-1&&y<size-1)map[y][x]='brick';
  map[cy][cx]='base';
 }
 // Same-side starts need a screen, with two clear lanes left for a bypass.
 for(let i=0;i+4<starts.length;i++){
  const j=i+4;
  const a=starts[i],b=starts[j];
  if(a[2]!==b[2])continue;
  map[(a[1]+b[1])/2][(a[0]+b[0])/2]='steel';
 }
 if(clearance)for(const [cx,cy]of bases){
  // Two full empty cells around the U-shaped shield; keep the outer boundary.
  for(let y=Math.max(1,cy-3);y<=Math.min(size-2,cy+3);y++)for(let x=Math.max(1,cx-3);x<=Math.min(size-2,cx+3);x++){
   if(Math.abs(x-cx)<=1&&Math.abs(y-cy)<=1)continue;
   if(map[y][x]==='brick'||map[y][x]==='steel')map[y][x]='ground';
  }
 }
 return map;
}
function generateDenseMap(seed,count){
 const map=generatePerimeterMap(seed,count,true),{size,forts:bases}=perimeterLayout(count);
 const shield=new Uint8Array(size*size),protectedCells=new Uint8Array(size*size);
 for(const [bx,by]of bases)for(let y=Math.max(1,by-3);y<=Math.min(size-2,by+3);y++)for(let x=Math.max(1,bx-3);x<=Math.min(size-2,bx+3);x++){
  protectedCells[y*size+x]=1;if(Math.abs(x-bx)<=1&&Math.abs(y-by)<=1)shield[y*size+x]=1;
 }
 const protectedCell=(x,y)=>x===4||x===size-5||y===4||y===size-5||protectedCells[y*size+x];
 const candidates=[];let bricks=0,concrete=0;
 for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
  if(map[y][x]==='brick'&&!shield[y*size+x])bricks++;
  if(map[y][x]==='steel')concrete++;
  if(passable(map[y][x])&&!protectedCell(x,y))candidates.push({x,y});
 }
 // Keep a connected one-cell deployment ring and the full two-cell HQ clearance.
 // Triple field cover; fixed outer walls and HQ shields retain their original size.
 const random=rng(seed^0x7a6b5c4d);
 for(let i=candidates.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[candidates[i],candidates[j]]=[candidates[j],candidates[i]];}
 let index=0;
 for(const [tile,extra]of [['steel',concrete*2],['brick',bricks*2]])for(let i=0;i<extra&&index<candidates.length;i++){
  const {x,y}=candidates[index++];map[y][x]=tile;
 }
 return map;
}
export function generateMap(seed,{version=6,count=3}={}){
 if(![1,2,3,4,5,6].includes(version))throw new Error('Unsupported Battle Code version');
 if(version===6)return generateDenseMap(seed,count);
 if(version>=4)return generatePerimeterMap(seed,count,version>=5);
 if(count!==3)return generateLargeMap(seed,count);
 const random=rng(seed),map=Array.from({length:SIZE},(_,y)=>Array.from({length:SIZE},(_,x)=>x===0||y===0||x===20||y===20?'steel':'ground'));
 for(let y=1;y<=10;y++)for(let x=1;x<=10;x++){
  const n=random(),tile=version>=3?(n<.21?'brick':n<.29?'steel':n<.45?'forest':'ground'):(n<.21?'brick':n<.29?'steel':n<.36?'water':n<.45?'forest':n<.51?'ice':'ground');
  for(const [a,b]of [[x,y],[20-x,y],[x,20-y],[20-x,20-y]])map[b][a]=tile;
 }
 // Equal Manhattan approaches: every spawn is 16 cells from each opposing HQ.
 // Clear deployment lanes reach each fortress; central cover adds a short bypass.
 for(let n=1;n<20;n++){map[10][n]='ground';map[n][10]='ground';}
 for(const [cx,cy]of forts){
  for(let y=cy-1;y<=cy+1;y++)for(let x=cx-1;x<=cx+1;x++)if(x>0&&x<20&&y>0&&y<20)map[y][x]='brick';
  map[cy][cx]='base';
 }
 for(const [x,y]of slots)map[y][x]='ground';
 if(version>=2){
  // Permanent central cover blocks the two aligned starts, including first-turn fire.
  // A clear ring allows every tank to navigate around the concrete.
  for(let y=9;y<=11;y++)for(let x=9;x<=11;x++)map[y][x]='ground';
  map[10][10]='steel';
 }
 return map;
}
function generateLargeMap(seed,count){
 const {size,slots:starts,forts:bases}=gridSlots(count),random=rng(seed),map=Array.from({length:size},(_,y)=>Array.from({length:size},(_,x)=>{
  if(x===0||y===0||x===size-1||y===size-1)return 'steel';
  const n=random();return n<.15?'brick':n<.19?'steel':n<.31?'forest':'ground';
 }));
 // Three-cell-wide streets connect every sector. Concrete at a crossing always
 // has a free bypass; random terrain cannot isolate a starting tank.
 for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++)if([9,0,1].includes(x%10)||[7,8,9].includes(y%10))map[y][x]='ground';
 for(let i=0;i<count;i++){
  const [cx,cy]=bases[i];
  for(let y=cy-2;y<=cy+4;y++)for(let x=cx-2;x<=cx+2;x++)map[y][x]='ground';
  for(let y=cy-1;y<=cy+1;y++)for(let x=cx-1;x<=cx+1;x++)map[y][x]='brick';
  map[cy][cx]='base';
 }
 // Adjacent horizontal starts are screened by one permanent block in the
 // wide street. Vertical starts already have brick HQ defenses between them.
 for(let i=0;i<count;i++){
  const a=starts[i],right=starts[i+1];
  if(right&&right[1]===a[1])map[a[1]][(a[0]+right[0])/2]='steel';
 }
 return map;
}
const fallback=analyzeStrategy('function strategy(){return {type:"wait"}}');
export function createGame(seed,{names=pickNames(seed),analyses=null,rotation=0,version=6}={}){
 const COUNT=names.length;if(COUNT<2)throw new Error('A match needs at least two players');analyses??=Array(COUNT).fill(fallback);
 const layout=version>=4?perimeterLayout(COUNT):COUNT===3?{slots,forts}:gridSlots(COUNT),starts=layout.slots,baseSlots=layout.forts;
 rotation=((rotation%COUNT)+COUNT)%COUNT;
 return {version,seed:seed>>>0,names:[...names],rotation,tick:0,map:generateMap(seed,{version,count:COUNT}),players:Array.from({length:COUNT},(_,id)=>{const slot=(id+rotation)%COUNT,[x,y,dir]=starts[slot];return {id,slot,x,y,dir,hp:3,alive:true,speed:analyses[id]?.speed||0,analysis:analyses[id]??null,lastAction:null,hits:0,bricks:0,eliminatedAt:null,eliminationReason:null};}),bases:Array.from({length:COUNT},(_,id)=>{const [x,y]=baseSlots[(id+rotation)%COUNT];return {id,x,y,hp:1,active:true};}),events:[],effects:[],decisions:[],done:false,winner:null,reason:null};
}
export function ray(g,id){
 const p=g.players[id],[dx,dy]=VECTORS[p.dir],path=[];let x=p.x+dx,y=p.y+dy;
 while(inside(x,y,g.map.length)){
  path.push({x,y});const tank=g.players.find(t=>t.id!==id&&t.alive&&t.x===x&&t.y===y);if(tank)return {path,kind:'tank',id:tank.id,x,y};
  const terrain=g.map[y][x];if(terrain==='brick'||terrain==='steel')return {path,kind:terrain,x,y};
  if(terrain==='base'){const b=g.bases.find(b=>b.active&&b.hp>0&&b.x===x&&b.y===y);if(b)return {path,kind:'base',id:b.id,x,y};}
  x+=dx;y+=dy;
 }
 return {path,kind:'edge',x:x-dx,y:y-dy};
}
export function view(g,id){
 const self=g.players[id],enemies=g.players.filter(p=>p.id!==id&&p.alive).sort((a,b)=>(Math.abs(a.x-self.x)+Math.abs(a.y-self.y))-(Math.abs(b.x-self.x)+Math.abs(b.y-self.y))||a.id-b.id),enemy=enemies[0]??null,[dx,dy]=VECTORS[self.dir],x=self.x+dx,y=self.y+dy;
 return {tick:g.tick,seed:g.seed,width:g.map.length,height:g.map.length,directions:[...DIRS],self:clone(self),enemy:clone(enemy),enemies:clone(enemies),players:clone(g.players),base:clone(g.bases[id]),enemyBase:enemy?clone(g.bases[enemy.id]):null,enemyBases:clone(g.bases.filter(b=>b.id!==id&&b.active)),bases:clone(g.bases),map:clone(g.map),sensors:{ahead:{x,y,terrain:inside(x,y,g.map.length)?g.map[y][x]:'steel',canMove:inside(x,y,g.map.length)&&passable(g.map[y][x],g.version)&&!g.players.some(p=>p.id!==id&&p.alive&&p.x===x&&p.y===y)},shot:clone(ray(g,id))}};
}
export const snapshot=clone;
export function validAction(a){return !!a&&(ACTIONS.includes(a.type)&&(a.type!=='turn'||DIRS.includes(a.direction))||a.type==='forfeit'&&typeof a.reason==='string'&&a.reason.length<=500);}
export function step(g,actions){
 const COUNT=g.players.length;
 if(g.done)return g;
 g.tick++;g.events=[];g.effects=[];
 const acts=Array.from({length:COUNT},(_,id)=>actions[id]??{type:'wait'});
 g.decisions=acts.map((action,id)=>({action:clone(action),state:view({...g,tick:g.tick-1},id),accepted:validAction(action)&&action.type!=='forfeit'&&g.players[id].alive,outcome:[]}));
 const log=(id,text)=>{g.events.push({tick:g.tick,id,text});g.decisions[id].outcome.push(text);};
 function eliminate(id,reason){const p=g.players[id];if(!p.alive)return;p.alive=false;p.eliminatedAt=g.tick;p.eliminationReason=reason;const b=g.bases[id];b.active=false;if(g.map[b.y][b.x]==='base')g.map[b.y][b.x]='ground';g.effects.push({type:'explosion',x:p.x,y:p.y});log(id,'Eliminated · '+reason);}
 const finish=()=>{const alive=g.players.filter(p=>p.alive);if(alive.length<=1){g.done=true;g.winner=alive[0]?.id??null;g.reason=alive.length?'last tank standing':'all players eliminated';return true;}return false;};
 for(let id=0;id<COUNT;id++){
  if(!validAction(acts[id])){log(id,'Invalid action; waited');acts[id]={type:'wait'};}
  if(acts[id].type==='forfeit'&&g.players[id].alive)eliminate(id,'strategy error: '+acts[id].reason);
 }
 if(finish())return g;
 const tie=(g.tick-1)%COUNT,order=g.players.map(p=>p.id).sort((a,b)=>g.players[b].speed-g.players[a].speed||((a-tie+COUNT)%COUNT)-((b-tie+COUNT)%COUNT));
 g.initiative=order.filter(id=>g.players[id].alive);
 for(const id of order){const p=g.players[id],a=acts[id];if(!p.alive)continue;p.lastAction=a.type;
  if(a.type==='turn'){p.dir=DIRS.indexOf(a.direction);log(id,'Turned '+a.direction);}
  if(a.type==='wait')log(id,'Waited');
 }
 const starts=g.players.map(p=>({x:p.x,y:p.y})),targets=g.players.map((p,id)=>{const [dx,dy]=VECTORS[p.dir];return p.alive&&acts[id].type==='move'?{x:p.x+dx,y:p.y+dy}:starts[id];});
 for(const id of order){const p=g.players[id];if(acts[id].type!=='move'||!p.alive)continue;const to=targets[id];
  const conflict=g.players.some(q=>q.id!==id&&q.alive&&(starts[q.id].x===to.x&&starts[q.id].y===to.y||acts[q.id].type==='move'&&targets[q.id].x===to.x&&targets[q.id].y===to.y));
  if(conflict||!inside(to.x,to.y,g.map.length)||!passable(g.map[to.y][to.x],g.version)){log(id,'Move blocked');continue;}
  const from={x:p.x,y:p.y};p.x=to.x;p.y=to.y;
  if(g.version<3&&g.map[p.y][p.x]==='ice'){const [dx,dy]=VECTORS[p.dir],nx=p.x+dx,ny=p.y+dy;
   if(inside(nx,ny,g.map.length)&&passable(g.map[ny][nx],g.version)&&!g.players.some(q=>q.id!==id&&q.alive&&(q.x===nx&&q.y===ny||starts[q.id].x===nx&&starts[q.id].y===ny||targets[q.id].x===nx&&targets[q.id].y===ny))){p.x=nx;p.y=ny;}
  }
  g.effects.push({type:'move',id,from,to:{x:p.x,y:p.y}});log(id,'Moved to '+p.x+', '+p.y);
 }
 for(const id of order){const p=g.players[id];if(acts[id].type!=='shoot')continue;
  if(!p.alive){log(id,'Shot cancelled: player eliminated');continue;}
  const hit=ray(g,id);g.effects.push({...hit,type:'shot',id,from:{x:p.x,y:p.y},direction:p.dir,...(hit.id===undefined?{}:{targetId:hit.id})});
  if(hit.kind==='brick'){g.map[hit.y][hit.x]='ground';p.bricks++;log(id,'Brick destroyed');}
  else if(hit.kind==='tank'){const target=g.players[hit.id];target.hp--;p.hits++;log(id,g.names[target.id]+' hit · '+target.hp+' / 3 armor left');if(target.hp===0)eliminate(target.id,'tank destroyed');}
  else if(hit.kind==='base'){const b=g.bases[hit.id];b.hp=0;g.effects.push({type:'explosion',x:b.x,y:b.y});log(id,hit.id===id?'Own HQ destroyed':g.names[hit.id]+' HQ destroyed');eliminate(hit.id,'base destroyed');}
  else log(id,hit.kind==='steel'?(g.version>=2?'Shell stopped by concrete':'Shell stopped by steel'):'Shot missed');
  if(finish())break;
 }
 if(!g.done&&g.tick>=RULES.turnLimit){g.done=true;g.winner=null;g.reason='turn limit';}
 return g;
}
