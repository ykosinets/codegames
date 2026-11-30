import {analyzeStrategy} from './complexity.mjs';
export const SIZE=19,DIRS=['north','east','south','west'],VECTORS=[[0,-1],[1,0],[0,1],[-1,0]],ACTIONS=['move','turn','shoot','wait'];
export const RULES={version:1,tankHp:3,baseHp:1,brickHp:1,turnLimit:400};
export const PLAYER_NAMES=['Max','Robin','Alex','Sam','Charlie','Taylor','Morgan','Jordan','Casey','Riley'];
export const clone=x=>JSON.parse(JSON.stringify(x));
export function rng(seed){return()=>{seed+=0x6D2B79F5;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};}
export function pickNames(seed){const r=rng(seed),a=Math.floor(r()*10);let b=Math.floor(r()*9);if(b>=a)b++;return [PLAYER_NAMES[a],PLAYER_NAMES[b]];}
export const inside=(x,y)=>x>=0&&y>=0&&x<SIZE&&y<SIZE;
export const passable=t=>['ground','forest','ice'].includes(t);
export function generateMap(seed){
 const random=rng(seed),map=Array.from({length:SIZE},(_,y)=>Array.from({length:SIZE},(_,x)=>x===0||y===0||x===18||y===18?'steel':'ground'));
 function pair(x,y,t){map[y][x]=t;map[18-y][18-x]=t;}
 for(let y=2;y<=9;y++)for(let x=2;x<17;x++){
  if(y===9&&x>9)continue;const n=random();pair(x,y,n<.21?'brick':n<.29?'steel':n<.36?'water':n<.45?'forest':n<.51?'ice':'ground');
 }
 // A mirrored perimeter and deployment lanes guarantee access to both fortresses.
 for(let n=1;n<18;n++){pair(1,n,'ground');pair(n,3,'ground');}
 for(let y=1;y<=4;y++)for(let x=7;x<=11;x++)pair(x,y,'ground');
 for(let x=8;x<=10;x++)for(let y=1;y<=2;y++)pair(x,y,'brick');
 pair(9,1,'base');pair(9,3,'ground');
 return map;
}
const fallback=analyzeStrategy('function strategy(){return {type:"wait"}}');
export function createGame(seed,{names=pickNames(seed),analyses=[fallback,fallback],swapped=false}={}){
 const positions=swapped?[[9,3,2],[9,15,0]]:[[9,15,0],[9,3,2]],bases=swapped?[[9,1],[9,17]]:[[9,17],[9,1]];
 return {version:1,seed:seed>>>0,names:[...names],swapped,tick:0,map:generateMap(seed),players:positions.map(([x,y,dir],id)=>({id,x,y,dir,hp:3,alive:true,speed:analyses[id]?.speed||0,analysis:analyses[id],lastAction:null,hits:0,bricks:0})),bases:bases.map(([x,y],id)=>({id,x,y,hp:1})),events:[],effects:[],decisions:[],done:false,winner:null,reason:null};
}
export function ray(g,id){
 const p=g.players[id],[dx,dy]=VECTORS[p.dir],path=[];let x=p.x+dx,y=p.y+dy;
 while(inside(x,y)){
  path.push({x,y});const tank=g.players.find(t=>t.id!==id&&t.alive&&t.x===x&&t.y===y);if(tank)return {path,kind:'tank',id:tank.id,x,y};
  const terrain=g.map[y][x];if(terrain==='brick'||terrain==='steel')return {path,kind:terrain,x,y};
  if(terrain==='base'){const b=g.bases.find(b=>b.hp>0&&b.x===x&&b.y===y);if(b)return {path,kind:'base',id:b.id,x,y};}
  x+=dx;y+=dy;
 }
 return {path,kind:'edge',x:x-dx,y:y-dy};
}
export function view(g,id){
 const self=g.players[id],enemy=g.players[1-id],[dx,dy]=VECTORS[self.dir],x=self.x+dx,y=self.y+dy;
 const shot=ray(g,id);
 return {tick:g.tick,seed:g.seed,width:SIZE,height:SIZE,directions:[...DIRS],self:clone(self),enemy:clone(enemy),base:clone(g.bases[id]),enemyBase:clone(g.bases[1-id]),map:clone(g.map),sensors:{ahead:{x,y,terrain:inside(x,y)?g.map[y][x]:'steel',canMove:inside(x,y)&&passable(g.map[y][x])&&!(enemy.alive&&enemy.x===x&&enemy.y===y)},shot:clone(shot)}};
}
export const snapshot=clone;
export function validAction(a){return a&&ACTIONS.includes(a.type)&&(a.type!=='turn'||DIRS.includes(a.direction));}
export function step(g,actions){
 if(g.done)return g;
 g.tick++;g.events=[];g.effects=[];
 g.decisions=actions.map((action,id)=>({action:clone(action??null),state:view({...g,tick:g.tick-1},id),accepted:!!validAction(action),outcome:[]}));
 const log=(id,text)=>{g.events.push({tick:g.tick,id,text});g.decisions[id]?.outcome.push(text);};
 const acts=actions.map((a,id)=>{if(!validAction(a)){log(id,'Invalid action; waited');return {type:'wait'};}return a;});
 const tie=(g.tick-1)%2,order=[0,1].sort((a,b)=>g.players[b].speed-g.players[a].speed||(a===tie?-1:1));
 g.initiative=[...order];
 // Both strategies decide from the same pre-turn snapshot. Turning/moving completes before fire.
 for(const id of order){const p=g.players[id],a=acts[id];if(!p.alive)continue;p.lastAction=a.type;
  if(a.type==='turn'){p.dir=DIRS.indexOf(a.direction);log(id,'Turned '+a.direction);}
  if(a.type==='wait')log(id,'Waited');
 }
 const starts=g.players.map(p=>({x:p.x,y:p.y})),targets=g.players.map((p,id)=>{const [dx,dy]=VECTORS[p.dir];return acts[id].type==='move'?{x:p.x+dx,y:p.y+dy}:starts[id];});
 const conflict=acts.every(a=>a.type==='move')&&targets[0].x===targets[1].x&&targets[0].y===targets[1].y;
 for(const id of order){const p=g.players[id];if(acts[id].type!=='move'||!p.alive)continue;const to=targets[id],other=g.players[1-id];
  if(conflict||!inside(to.x,to.y)||!passable(g.map[to.y][to.x])||(other.alive&&to.x===starts[1-id].x&&to.y===starts[1-id].y)){log(id,'Move blocked');continue;}
  const from={x:p.x,y:p.y};p.x=to.x;p.y=to.y;
  if(g.map[p.y][p.x]==='ice'){const [dx,dy]=VECTORS[p.dir],nx=p.x+dx,ny=p.y+dy;
   if(inside(nx,ny)&&passable(g.map[ny][nx])&&!(other.alive&&other.x===nx&&other.y===ny)&&!(targets[1-id].x===nx&&targets[1-id].y===ny)){p.x=nx;p.y=ny;}
  }
  g.effects.push({type:'move',id,from,to:{x:p.x,y:p.y}});log(id,'Moved to '+p.x+', '+p.y);
 }
 for(const id of order){const p=g.players[id];if(acts[id].type!=='shoot')continue;
  if(!p.alive){log(id,'Shot cancelled: tank destroyed');continue;}
  const hit=ray(g,id);g.effects.push({type:'shot',id,from:{x:p.x,y:p.y},...hit});
  if(hit.kind==='brick'){g.map[hit.y][hit.x]='ground';p.bricks++;log(id,'Brick destroyed');}
  else if(hit.kind==='tank'){const target=g.players[hit.id];target.hp--;p.hits++;log(id,'Tank hit · '+target.hp+' / 3 armor left');if(target.hp===0){target.alive=false;g.effects.push({type:'explosion',x:target.x,y:target.y});log(id,'Enemy tank destroyed');}}
  else if(hit.kind==='base'){const b=g.bases[hit.id];b.hp=0;g.map[b.y][b.x]='ground';g.effects.push({type:'explosion',x:b.x,y:b.y});log(id,hit.id===id?'Own base destroyed':'Enemy base destroyed');}
  else log(id,hit.kind==='steel'?'Shell stopped by steel':'Shot missed');
  // A destroyed base ends combat immediately; no shell may arrive after defeat.
  if(g.bases.some(b=>b.hp===0))break;
 }
 const defeated=g.players.map((p,i)=>!p.alive||g.bases[i].hp===0);
 if(defeated.some(Boolean)){g.done=true;g.winner=defeated.every(Boolean)?null:defeated[0]?1:0;g.reason=g.bases.some(b=>!b.hp)?'base destroyed':'tank destroyed';}
 else if(g.tick>=RULES.turnLimit){g.done=true;g.winner=null;g.reason='turn limit';}
 return g;
}
export function exportReplay(g,sources,frames){return {format:'codegames-tanks-replay',version:1,seed:g.seed,names:g.names,swapped:g.swapped,sources,turns:frames.slice(1).filter(f=>f.decisions.length).map(f=>({actions:f.decisions.map(d=>d.action),memory:f.decisions.map(d=>d.state.memory??{})})),termination:g.reason==='strategy error'?{winner:g.winner,errors:g.errors}:null};}
export function importReplay(data){
 if(data?.format!=='codegames-tanks-replay'||data.version!==1||!Number.isInteger(data.seed)||data.seed<0||data.seed>4294967295||!Array.isArray(data.sources)||data.sources.length!==2||!data.sources.every(s=>typeof s==='string'&&s.length<=60000)||!Array.isArray(data.names)||data.names.length!==2||!data.names.every(s=>typeof s==='string'&&s.length<=39)||!Array.isArray(data.turns)||data.turns.length>400)throw new Error('Invalid tank replay');
 const analyses=data.sources.map(s=>{try{return analyzeStrategy(s);}catch{return null;}}),g=createGame(data.seed,{names:data.names,swapped:!!data.swapped,analyses}),frames=[snapshot(g)];
 for(const t of data.turns){if(g.done||!Array.isArray(t.actions)||t.actions.length!==2||!t.actions.every(validAction))throw new Error('Invalid replay action');step(g,t.actions);g.decisions.forEach((d,i)=>d.state.memory=clone(t.memory?.[i]??{}));frames.push(snapshot(g));}
 if(data.termination){if(![0,1,null].includes(data.termination.winner)||!Array.isArray(data.termination.errors)||data.termination.errors.length!==2)throw new Error('Invalid termination');g.events=[];g.effects=[];g.decisions=[];g.done=true;g.winner=data.termination.winner;g.reason='strategy error';g.errors=data.termination.errors;frames.push(snapshot(g));}
 return {game:g,frames,sources:data.sources};
}
