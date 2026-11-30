import {analyzeStrategy} from './complexity.mjs';
export const SIZE=21,COUNT=3,DIRS=['north','east','south','west'],VECTORS=[[0,-1],[1,0],[0,1],[-1,0]],TURNS=['forward','left','right'];
export const RULES={version:1,startLength:6,minLength:4,bombCooldown:3,bombFuse:2,blastRadius:2,blastDamage:2,turnLimit:300};
export const PLAYER_NAMES=['Max','Robin','Alex','Sam','Charlie','Taylor','Morgan','Jordan','Casey','Riley'];
export const clone=x=>JSON.parse(JSON.stringify(x));export const snapshot=clone;
export function rng(seed){return()=>{seed+=0x6D2B79F5;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};}
export function pickNames(seed){const random=rng(seed),pool=[...PLAYER_NAMES],names=[];while(names.length<COUNT)names.push(pool.splice(Math.floor(random()*pool.length),1)[0]);return names;}
export const inside=(x,y)=>x>=0&&y>=0&&x<SIZE&&y<SIZE;
export const passable=t=>t==='ground'||t==='grass';
const slots=[[10,6,2],[6,15,1],[14,15,3]];
export function generateMap(seed){
 const random=rng(seed),map=Array.from({length:SIZE},(_,y)=>Array.from({length:SIZE},(_,x)=>x===0||y===0||x===20||y===20?'wall':'ground'));
 for(let y=2;y<19;y++)for(let x=2;x<=10;x++){const n=random(),tile=n<.045?'wall':n<.16?'grass':'ground';map[y][x]=map[y][20-x]=tile;}
 // Clear deployment areas, continuous outer lanes and a central route.
 for(let n=1;n<20;n++){map[1][n]=map[19][n]=map[n][1]=map[n][19]=map[n][10]='ground';}
 for(const [hx,hy,dir]of slots){const [dx,dy]=VECTORS[dir];for(let i=-2;i<6;i++)for(let side=-1;side<=1;side++){const x=hx-dx*i+dy*side,y=hy-dy*i-dx*side;if(x>0&&x<20&&y>0&&y<20)map[y][x]='ground';}}
 return map;
}
const fallback=analyzeStrategy('function strategy(){return {turn:"forward",bomb:false}}');
export function createGame(seed,{names=pickNames(seed),analyses=Array(COUNT).fill(fallback),rotation=0}={}){
 rotation=((rotation%COUNT)+COUNT)%COUNT;
 return {version:1,seed:seed>>>0,names:[...names],rotation,tick:0,map:generateMap(seed),players:Array.from({length:COUNT},(_,id)=>{const slot=(id+rotation)%COUNT,[x,y,dir]=slots[slot],[dx,dy]=VECTORS[dir];return {id,slot,dir,body:Array.from({length:6},(_,i)=>({x:x-dx*i,y:y-dy*i})),alive:true,bombCooldown:0,lastAction:null,bombsDropped:0,hits:0,segmentsLost:0,analysis:analyses[id]??null,eliminatedAt:null,eliminationReason:null};}),bombs:[],nextBombId:0,events:[],effects:[],decisions:[],done:false,winner:null,reason:null};
}
const key=p=>p.x+','+p.y;
export function blastCells(g,bomb){const cells=[{x:bomb.x,y:bomb.y}];for(const [dx,dy]of VECTORS)for(let n=1;n<=RULES.blastRadius;n++){const x=bomb.x+dx*n,y=bomb.y+dy*n;if(!inside(x,y)||g.map[y][x]==='wall')break;cells.push({x,y});}return cells;}
export function upcomingBlasts(g,tick=g.tick+1){const set=new Set(g.bombs.filter(b=>b.explodeAt<=tick).map(b=>b.id));let changed=true;while(changed){changed=false;for(const b of g.bombs.filter(b=>set.has(b.id))){const cells=new Set(blastCells(g,b).map(key));for(const other of g.bombs)if(!set.has(other.id)&&cells.has(key(other))){set.add(other.id);changed=true;}}}return g.bombs.filter(b=>set.has(b.id)).map(b=>({...clone(b),cells:blastCells(g,b)}));}
export function view(g,id){
 const self=g.players[id],occupied=new Set(g.players.filter(p=>p.alive).flatMap(p=>p.body.slice(0,-1)).map(key)),hazards=upcomingBlasts(g).filter(b=>b.owner!==id),danger=new Set(hazards.flatMap(b=>b.cells).map(key));
 const options=TURNS.map(turn=>{const dir=(self.dir+(turn==='left'?3:turn==='right'?1:0))%4,[dx,dy]=VECTORS[dir],x=self.body[0].x+dx,y=self.body[0].y+dy,safe=inside(x,y)&&passable(g.map[y][x])&&!occupied.has(x+','+y);const space=VECTORS.filter(([a,b])=>inside(x+a,y+b)&&passable(g.map[y+b][x+a])&&!occupied.has((x+a)+','+(y+b))).length;return {turn,dir,x,y,safe,danger:danger.has(x+','+y),space};});
 return {tick:g.tick,seed:g.seed,width:SIZE,height:SIZE,directions:[...DIRS],rules:clone(RULES),self:clone(self),enemies:clone(g.players.filter(p=>p.id!==id&&p.alive)),players:clone(g.players),map:clone(g.map),bombs:clone(g.bombs),danger:hazards.flatMap(b=>b.cells.map(c=>({...c,owner:b.owner,bombId:b.id}))),sensors:{options}};
}
export function validAction(a){return !!a&&(TURNS.includes(a.turn)&&(a.bomb===undefined||typeof a.bomb==='boolean')||a.type==='forfeit'&&typeof a.reason==='string'&&a.reason.length<=500);}
export function step(g,actions){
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
 for(const n of next){if(!inside(n.x,n.y)||!passable(g.map[n.y][n.x]))fatal.set(n.id,'wall collision');else if(occupied.has(key(n)))fatal.set(n.id,'body collision');if(next.some(q=>q.id!==n.id&&key(q)===key(n)))fatal.set(n.id,'head-on collision');}
 for(const n of next){const p=g.players[n.id],from=clone(p.body);p.dir=n.dir;p.body=[{x:n.x,y:n.y},...p.body.slice(0,-1)];g.effects.push({type:'move',id:p.id,from,to:clone(p.body)});if(fatal.has(p.id))eliminate(p.id,fatal.get(p.id));else log(p.id,'Moved '+acts[p.id].turn);}
 // All explosions and chain reactions are resolved together after movement.
 const exploding=upcomingBlasts(g,g.tick),blastIds=new Set(exploding.map(b=>b.id));
 for(const b of exploding)g.effects.push({type:'blast',...b});
 for(const p of g.players.filter(p=>p.alive)){
  const hits=exploding.filter(b=>b.owner!==p.id&&b.cells.some(c=>p.body.some(s=>key(c)===key(s))));if(!hits.length)continue;
  const headHit=hits.some(b=>b.cells.some(c=>key(c)===key(p.body[0]))),before=p.body.length;
  if(before===RULES.minLength&&headHit){eliminate(p.id,'head hit at minimum length');log(p.id,'No armor segments left');}
  else{p.body=p.body.slice(0,Math.max(RULES.minLength,before-RULES.blastDamage*hits.length));p.segmentsLost+=before-p.body.length;log(p.id,'Blast · '+(before-p.body.length)+' segments lost · length '+p.body.length);}
  for(const b of hits)g.players[b.owner].hits++;
 }
 g.bombs=g.bombs.filter(b=>!blastIds.has(b.id));
 const alive=g.players.filter(p=>p.alive);
 if(alive.length<=1){g.done=true;g.winner=alive[0]?.id??null;g.reason=alive.length?'last snake standing':'all snakes eliminated';}
 else if(g.tick>=RULES.turnLimit){g.done=true;const max=Math.max(...alive.map(p=>p.body.length)),leaders=alive.filter(p=>p.body.length===max);g.winner=leaders.length===1?leaders[0].id:null;g.reason=leaders.length===1?'longest snake at turn limit':'turn limit draw';}
 return g;
}
export function exportReplay(g,sources,frames){return {format:'codegames-snake-bomb-replay',version:1,seed:g.seed,names:g.names,rotation:g.rotation,sources,turns:frames.slice(1).map(f=>({actions:f.decisions.map(d=>d.action),memory:f.decisions.map(d=>d.state.memory??{})}))};}
export function importReplay(data){
 if(data?.format!=='codegames-snake-bomb-replay'||data.version!==1||!Number.isInteger(data.seed)||data.seed<0||data.seed>4294967295||!Number.isInteger(data.rotation)||data.rotation<0||data.rotation>=COUNT||!Array.isArray(data.sources)||data.sources.length!==COUNT||!data.sources.every(s=>typeof s==='string'&&s.length<=60000)||!Array.isArray(data.names)||data.names.length!==COUNT||!data.names.every(s=>typeof s==='string'&&s.length>0&&s.length<=39)||new Set(data.names).size!==COUNT||!Array.isArray(data.turns)||data.turns.length>RULES.turnLimit)throw new Error('Invalid snake replay');
 const analyses=data.sources.map(s=>{try{return analyzeStrategy(s);}catch{return null;}}),g=createGame(data.seed,{names:data.names,rotation:data.rotation,analyses}),frames=[snapshot(g)];
 for(const t of data.turns){if(g.done||!Array.isArray(t.actions)||t.actions.length!==COUNT||!t.actions.every(validAction))throw new Error('Invalid replay action');step(g,t.actions);g.decisions.forEach((d,i)=>d.state.memory=clone(t.memory?.[i]??{}));frames.push(snapshot(g));}
 return {game:g,frames,sources:data.sources};
}
