import * as legacy from './legacy-engine.mjs';
export const DIRS = ['north','east','south','west'];
export const vectors = {north:[0,-1],east:[1,0],south:[0,1],west:[-1,0]};
export function rng(seed) { let a=seed>>>0; return () => { a+=0x6D2B79F5; let t=Math.imul(a^a>>>15,1|a); t^=t+Math.imul(t^t>>>7,61|t); return ((t^t>>>14)>>>0)/4294967296; }; }
export function generate(seed,count=2) {
 const random=rng(seed), cols=Math.max(7,Math.ceil(Math.sqrt(count*5))), rows=Math.max(5,Math.ceil(Math.sqrt(count*5))), grid=Array.from({length:rows},()=>Array(cols).fill(-1)), rooms=[];
 for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) {
  if(grid[y][x]>=0) continue;
  const cells=[[x,y]], opts=[];
  if(x+1<cols && grid[y][x+1]<0) opts.push([x+1,y]);
  if(y+1<rows && grid[y+1][x]<0) opts.push([x,y+1]);
  if(opts.length && random()<.38) cells.push(opts[Math.floor(random()*opts.length)]);
  const id=rooms.length; for(const [cx,cy] of cells) grid[cy][cx]=id;
  rooms.push({id,cells,x:Math.min(...cells.map(c=>c[0])),y:Math.min(...cells.map(c=>c[1])),w:cells.some(c=>c[0]!==x)?2:1,h:cells.some(c=>c[1]!==y)?2:1,doors:[]});
 }
 const edges=[];
 for(let y=0;y<rows;y++) for(let x=0;x<cols;x++) for(const [dx,dy,dir] of [[1,0,'east'],[0,1,'south']]) {
  if(x+dx<cols && y+dy<rows && grid[y][x]!==grid[y+dy][x+dx]) edges.push({a:grid[y][x],b:grid[y+dy][x+dx],x:x+.5+dx*.5,y:y+.5+dy*.5,dir});
 }
 for(let i=edges.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[edges[i],edges[j]]=[edges[j],edges[i]];}
 const parents=rooms.map(r=>r.id), root=a=>parents[a]===a?a:parents[a]=root(parents[a]);
 const doors=[];
 for(const edge of edges) {
  const a=root(edge.a), b=root(edge.b);
  if(a!==b || random()<.23) {
   parents[a]=b; const id=doors.length; const door={...edge,id}; doors.push(door);
   rooms[edge.a].doors.push({id,to:edge.b,direction:edge.dir});
   rooms[edge.b].doors.push({id,to:edge.a,direction:DIRS[(DIRS.indexOf(edge.dir)+2)%4]});
  }
 }
 return {seed,cols,rows,grid,rooms,doors};
}
export function route(map,from,to) {
 const q=[[from,[]]], seen=new Set([from]);
 for(let i=0;i<q.length;i++) {const [id,path]=q[i];if(id===to)return path;for(const d of map.rooms[id].doors)if(!seen.has(d.to)){seen.add(d.to);q.push([d.to,[...path,d]]);}}
 return [];
}
export function direction(map,from,to) {
 if(from===to)return 'east';
 const a=map.rooms[from], b=map.rooms[to], dx=b.x+b.w/2-a.x-a.w/2,dy=b.y+b.h/2-a.y-a.h/2;
 return Math.abs(dx)>=Math.abs(dy)?dx>=0?'east':'west':dy>=0?'south':'north';
}
export const RULES = {version:6,turnLimit:400,captureTarget:5};
export const clone = value => JSON.parse(JSON.stringify(value));
export const snapshot = game => {const {map,...rest}=game;return {...clone(rest),map};};
const equal=(a,b)=>a.room===b.room&&a.x===b.x&&a.y===b.y;
export function blocked(room,x,y){return x<0||y<0||x>=room.width||y>=room.height;}
export function lineClear(room,a,b){
 let x=a.x,y=a.y,dx=Math.abs(b.x-x),sx=x<b.x?1:-1,dy=-Math.abs(b.y-y),sy=y<b.y?1:-1,err=dx+dy;
 while(x!==b.x||y!==b.y){const e=2*err;if(e>=dy){err+=dy;x+=sx;}if(e<=dx){err+=dx;y+=sy;}if(blocked(room,x,y))return false;}return true;
}
export function aim(a,b){const dx=b.x-a.x,dy=b.y-a.y;return Math.abs(dx)>=Math.abs(dy)?dx>=0?'east':'west':dy>=0?'south':'north';}
export const PLAYER_NAMES = ['Max','Robin','Alex','Sam','Charlie','Taylor','Morgan','Jordan','Casey','Riley'];
export function pickNames(seed){const first=(seed>>>0)%PLAYER_NAMES.length,second=(first+1+((seed>>>4)%9))%PLAYER_NAMES.length;return [PLAYER_NAMES[first],PLAYER_NAMES[second]];}
export function validNames(values){return Array.isArray(values)&&values.length===2&&values.every(n=>typeof n==='string'&&/^[a-z0-9][a-z0-9 -]{0,38}$/i.test(n))&&values[0].toLowerCase()!==values[1].toLowerCase();}
export function bestOfFive(results){const wins=[0,1].map(i=>results.filter(r=>r.winner===i).length),winner=wins[0]>=3?0:wins[1]>=3?1:null;return {wins,winner,done:winner!==null,draws:results.filter(r=>r.winner===null).length,decisive:wins[0]+wins[1]};}
// A walk graph uses legal one-cell steps and door crossings, never straight-line distance.
const tileKey=(room,x,y)=>room+':'+x+':'+y;
export function walkingGraph(map){
 const nodes=new Map();
 for(const r of map.rooms)for(let y=0;y<r.height;y++)for(let x=0;x<r.width;x++)if(!blocked(r,x,y))nodes.set(tileKey(r.id,x,y),{room:r.id,x,y,next:[],previous:[]});
 for(const node of nodes.values()){
  const r=map.rooms[node.room];
  for(const direction of DIRS){const [dx,dy]=vectors[direction],target=nodes.get(tileKey(node.room,node.x+dx,node.y+dy));if(target)node.next.push({node:target,direction});}
  for(const door of r.doors)if(door.x===node.x&&door.y===node.y){const entry=map.rooms[door.to].doors.find(d=>d.id===door.id);node.next.push({node:nodes.get(tileKey(door.to,entry.x,entry.y)),direction:door.direction});}
 }
 for(const node of nodes.values())for(const edge of node.next)edge.node.previous.push({node,direction:edge.direction});
 return nodes;
}
export function walkingDistances(nodes,targets,{turns=false}={}){
 const distances=new Map(),queue=[];
 for(const target of targets)for(const facing of turns?DIRS:[null]){const key=tileKey(target.room,target.x,target.y)+(turns?':'+facing:'');if(distances.has(key))continue;distances.set(key,0);queue.push({node:nodes.get(tileKey(target.room,target.x,target.y)),facing,key});}
 for(let i=0;i<queue.length;i++){
  const {node,facing,key}=queue[i],cost=distances.get(key)+1;
  const push=(from,heading)=>{const k=tileKey(from.room,from.x,from.y)+(turns?':'+heading:'');if(!distances.has(k)){distances.set(k,cost);queue.push({node:from,facing:heading,key:k});}};
  for(const edge of node.previous)if(!turns||edge.direction===facing)push(edge.node,facing);
  if(turns)for(const heading of DIRS)if(heading!==facing)push(node,heading);
 }
 return distances;
}
export function balancedSpawns(map,objective,seed){
 const graph=walkingGraph(map),flag=[objective],zone=[...graph.values()].filter(n=>n.room===objective.room&&Math.abs(n.x-objective.x)+Math.abs(n.y-objective.y)<=1);
 const centerSteps=walkingDistances(graph,flag),zoneSteps=walkingDistances(graph,zone),centerTurns=walkingDistances(graph,flag,{turns:true}),zoneTurns=walkingDistances(graph,zone,{turns:true});
 const groups=new Map(),branch=new Map(map.rooms.map(r=>[r.id,route(map,objective.room,r.id)[0]?.id??-1]));
 for(const node of graph.values()){
  if(node.room===objective.room)continue;
  const key=tileKey(node.room,node.x,node.y),steps=centerSteps.get(key),zoneDistance=zoneSteps.get(key);
  const bestZoneTurns=Math.min(...DIRS.map(d=>zoneTurns.get(key+':'+d)));
  const headings=DIRS.filter(d=>zoneTurns.get(key+':'+d)===bestZoneTurns);
  const bestCenterTurns=Math.min(...headings.map(d=>centerTurns.get(key+':'+d)));
  const facing=headings.find(d=>centerTurns.get(key+':'+d)===bestCenterTurns);
  const bucket=[steps,zoneDistance,bestZoneTurns,bestCenterTurns].join(':');
  if(!groups.has(bucket))groups.set(bucket,[]);
  groups.get(bucket).push({room:node.room,x:node.x,y:node.y,facing,steps,zoneSteps:zoneDistance,turns:bestCenterTurns,zoneTurns:bestZoneTurns});
 }
 let best=null,bestScore=-Infinity;const random=rng(seed^0x74616374);
 for(const candidates of groups.values())for(let i=0;i<candidates.length;i++)for(let j=i+1;j<candidates.length;j++){
  const a=candidates[i],b=candidates[j];if(a.room===b.room)continue;
  const ar=map.rooms[a.room],br=map.rooms[b.room],separation=Math.abs(ar.x*5+a.x-br.x*5-b.x)+Math.abs(ar.y*5+a.y-br.y*5-b.y);
  const score=(branch.get(a.room)!==branch.get(b.room)?100:0)+separation*4+a.zoneSteps+random()*.01;
  if(score>bestScore){bestScore=score;best=[a,b];}
 }
 if(!best)throw new Error('No balanced spawn pair found');
 return best;
}

export function initiativeForTurn(game,turn=game.tick+1){return (turn-1+Number(game.swapped))%2;}
export function createGame(seed,{swapped=false,names=pickNames(seed),replayVersion=6}={}){
 if(!validNames(names))throw new Error('Use two distinct names or GitHub usernames (letters, digits, spaces or hyphens, 1–39 characters)');
 const map=generate(seed);
 for(const r of map.rooms){
  r.width=r.w*5;r.height=r.h*5;r.cover=[];
  r.doors=r.doors.map(d=>{const edge=map.doors[d.id];return {...d,x:d.direction==='west'?0:d.direction==='east'?r.width-1:Math.floor((edge.x-r.x)*5),y:d.direction==='north'?0:d.direction==='south'?r.height-1:Math.floor((edge.y-r.y)*5)};});
 }
 const center=map.rooms.reduce((best,r)=>Math.hypot(r.x+r.w/2-3.5,r.y+r.h/2-2.5)<Math.hypot(best.x+best.w/2-3.5,best.y+best.h/2-2.5)?r:best,map.rooms[0]);
 const objective={room:center.id,x:Math.floor(center.width/2),y:Math.floor(center.height/2),target:RULES.captureTarget,holder:null,contested:false,notice:null};
 const spawns=balancedSpawns(map,objective,seed),starts=swapped?[spawns[1],spawns[0]]:spawns;
 return {version:replayVersion,...(replayVersion>=6?{initiative:Number(swapped)}:{}),names:[...names],map,swapped,tick:0,objective,spawnBalance:{flagSteps:spawns[0].steps,zoneSteps:spawns[0].zoneSteps,walkingTurns:spawns[0].turns,zoneWalkingTurns:spawns[0].zoneTurns},players:starts.map((s,id)=>{const {room,x,y,facing}=s;return {id,room,x,y,facing,spawn:{room,x,y,facing},visited:[room],lastAction:'ready',score:0,hits:0,shots:0,resets:0,invalid:0};}),events:[],alerts:[],effects:[],decisions:[],done:false,winner:null,reason:null};
}
export function view(game,id){
 const p=game.players[id],e=game.players[1-id],r=game.map.rooms[p.room],same=p.room===e.room,aligned=same&&(p.x===e.x||p.y===e.y),enemyDirection=same?aim(p,e):null,target=route(game.map,p.room,game.objective.room);
 return {tick:game.tick,...(game.version>=6?{initiative:initiativeForTurn(game)}:{}),self:{id,name:game.names[id],room:p.room,x:p.x,y:p.y,facing:p.facing,score:p.score,hits:p.hits,resets:p.resets,spawn:clone(p.spawn)},room:{id:r.id,width:r.width,height:r.height,doors:clone(r.doors)},enemy:same?{id:e.id,name:game.names[e.id],room:e.room,x:e.x,y:e.y,direction:enemyDirection,aligned,canShoot:aligned&&p.facing===enemyDirection}:null,alerts:clone(game.alerts),objective:{...game.objective,door:target[0]?.id??null,score:p.score,enemyScore:e.score},visited:[...p.visited]};
}
export function step(game,actions){
 if(game.done)return game;
 const snapshots=game.players.map((_,i)=>view(game,i));
 game.tick++;if(game.version>=6)game.initiative=initiativeForTurn(game,game.tick);game.events=[];game.alerts=[];game.effects=[];
 const intents=game.players.map(p=>({room:p.room,x:p.x,y:p.y})),shots=[];
 const records=game.players.map((p,id)=>({id,state:snapshots[id],action:clone(actions[id]??{type:'wait'}),accepted:true,reason:'',outcome:[]}));
 const log=(id,text)=>{game.events.push({tick:game.tick,id,text});records[id].outcome.push(text);};
 const reject=(id,text)=>{records[id].accepted=false;records[id].reason=text;game.players[id].invalid++;log(id,text);};
 const broadcast=(type,player,message)=>{const event={type,player,tick:game.tick,room:game.objective.room,message};game.alerts.push(event);game.objective.notice=clone(event);for(let i=0;i<2;i++)log(i,'GLOBAL: '+message);};
 for(const p of game.players){
  const id=p.id,r=game.map.rooms[p.room],a=actions[id]||{type:'wait'};p.lastAction=a.type;
  if(a.type==='turn'){
   if(!DIRS.includes(a.direction)){reject(id,'Choose north, east, south or west');continue;}
   const from=p.facing;p.facing=a.direction;game.effects.push({type:'turn',id,from,to:p.facing});log(id,'Turned '+p.facing);
  }else if(a.type==='move'){
   const [dx,dy]=vectors[p.facing],x=p.x+dx,y=p.y+dy;
   if(!blocked(r,x,y))intents[id]={room:p.room,x,y};
   else{
    const door=r.doors.find(d=>d.direction===p.facing&&d.x===p.x&&d.y===p.y);
    if(!door){reject(id,'Wall ahead: turn before moving');continue;}
    const entry=game.map.rooms[door.to].doors.find(d=>d.id===door.id);intents[id]={room:door.to,x:entry.x,y:entry.y};
   }
   log(id,intents[id].room===p.room?'Stepped '+p.facing:'Crossed into room '+intents[id].room);
  }else if(a.type==='shoot'){
   if(a.direction&&a.direction!==p.facing){reject(id,'Turn first: shots follow your facing');continue;}
   p.shots++;shots.push({id,room:p.room,x:p.x,y:p.y,direction:p.facing});log(id,(game.version>=6?'Attempted shot ':'Fired ')+p.facing);
  }else if(a.type==='wait')log(id,'Waited');
  else reject(id,'Only turn, move, shoot and wait are available');
 }
 // Movements resolve simultaneously; swaps are allowed, shared destinations are blocked.
 if(equal(intents[0],intents[1]))intents.forEach((pos,i)=>{if(!equal(pos,game.players[i])){intents[i]={room:game.players[i].room,x:game.players[i].x,y:game.players[i].y};reject(i,'Movement blocked by the other player');}});
 game.players.forEach((p,i)=>{const from={room:p.room,x:p.x,y:p.y};Object.assign(p,intents[i]);if(!equal(from,p))game.effects.push({type:'move',id:i,from,to:clone(intents[i])});if(!p.visited.includes(p.room))p.visited.push(p.room);});
 const respawn=new Set(),rays=[];
 for(const shot of shots){
  const r=game.map.rooms[shot.room],enemy=game.players[1-shot.id],[dx,dy]=vectors[shot.direction];let x=shot.x,y=shot.y,hit=false;
  while(!blocked(r,x+dx,y+dy)){x+=dx;y+=dy;if(enemy.room===shot.room&&enemy.x===x&&enemy.y===y){hit=true;break;}}
  rays.push({type:'shoot',...shot,end:{x,y},hit});
 }
 // Break the symmetric reset loop only when both shots would hit each other.
 if(game.version>=6&&rays.length===2&&rays.every(ray=>ray.hit)){
  const first=game.initiative,second=1-first;const cancelled=rays.find(ray=>ray.id===second);cancelled.hit=false;cancelled.cancelled=true;
  log(first,'Mutual hit: '+game.names[first]+' has turn initiative and fires first');
  log(second,'Shot cancelled: hit before firing by the player with initiative');
 }
 for(const ray of rays){
  if(ray.hit){respawn.add(1-ray.id);game.players[ray.id].hits++;}
  game.effects.push(ray);if(!ray.cancelled)log(ray.id,ray.hit?'Hit! Opponent sent back to start':'Miss: the shot stopped at the room wall');
 }
 // New rules preserve the surviving shooter's progress even if a spawn is occupied.
 // Old v5 replays retain their original reset behavior.
 for(const id of [...respawn])if(!respawn.has(1-id)&&equal(game.players[id].spawn,game.players[1-id])){
  const other=game.players[1-id];
  if(game.version<6){respawn.add(1-id);log(1-id,'Occupied reset destination: returned to your own start');}
  else{
   const from={room:other.room,x:other.x,y:other.y},r=game.map.rooms[other.room];
   const free=DIRS.map(d=>({x:other.x+vectors[d][0],y:other.y+vectors[d][1]})).find(pos=>!blocked(r,pos.x,pos.y));
   Object.assign(other,free);game.effects.push({type:'move',id:other.id,from,to:{room:other.room,...free}});log(other.id,'Moved aside one cell to free the opponent spawn');
  }
 }
 for(const id of respawn){const p=game.players[id],from={room:p.room,x:p.x,y:p.y};Object.assign(p,p.spawn);p.resets++;p.score=0;game.effects.push({type:'reset',id,from,to:clone(p.spawn)});log(id,'Returned to start; flag progress reset');}
 const o=game.objective,onPoint=game.players.map(p=>p.room===o.room&&Math.abs(p.x-o.x)+Math.abs(p.y-o.y)<=1),wasContested=o.contested,previous=o.holder;
 o.contested=onPoint.every(Boolean);o.holder=onPoint[0]!==onPoint[1]?(onPoint[0]?0:1):null;
 game.players.forEach((p,i)=>{if(!onPoint[i])p.score=0;});
 if(o.contested&&!wasContested)broadcast('contested',null,'Flag contested: capture progress is paused');
 if(o.holder!==null&&o.holder!==previous)broadcast('claim',o.holder,game.names[o.holder]+' is holding the flag');
 if(o.holder!==null){const p=game.players[o.holder];p.score++;log(p.id,'Holding flag '+p.score+'/'+RULES.captureTarget);if(p.score>=RULES.captureTarget){game.done=true;game.winner=p.id;game.reason='flag captured';broadcast('captured',p.id,game.names[p.id]+' captured the flag and wins!');}}
 if(!game.done&&game.tick>=RULES.turnLimit){game.done=true;game.winner=null;game.reason='turn limit';}
 game.decisions=records;return game;
}
export function exportReplay(game,sources,frames){
 if(game.version<5)return legacy.exportReplay(game,sources,frames);
 return {format:'codegames-replay',version:game.version,names:[...game.names],seed:game.map.seed,swapped:game.swapped,sources:[...sources],termination:game.reason==='strategy error'?{winner:game.winner,errors:game.errors}:null,turns:frames.slice(1).map(f=>({actions:f.decisions.map(d=>d.action),decisions:clone(f.decisions)}))};
}
export function importReplay(data){
 if([3,4].includes(data?.version))return legacy.importReplay(data);
 if(data?.format!=='codegames-replay'||![5,6].includes(data.version)||!Number.isInteger(data.seed)||!Array.isArray(data.sources)||data.sources.length!==2||!data.sources.every(s=>typeof s==='string'&&s.length<100000)||!Array.isArray(data.turns)||data.turns.length>RULES.turnLimit)throw new Error('Invalid or unsupported replay');
 const game=createGame(data.seed,{swapped:!!data.swapped,names:data.names??pickNames(data.seed),replayVersion:data.version}),frames=[snapshot(game)];
 for(const turn of data.turns){if(game.done||!Array.isArray(turn.actions)||turn.actions.length!==2||turn.actions.some(a=>!a||!['turn','move','shoot','wait'].includes(a.type)))throw new Error('Invalid replay turn');step(game,turn.actions);if(turn.decisions)game.decisions.forEach((d,i)=>d.state.memory=clone(turn.decisions[i]?.state?.memory??{}));frames.push(snapshot(game));}
 if(data.termination){if(![null,0,1].includes(data.termination.winner))throw new Error('Invalid termination');game.done=true;game.reason='strategy error';game.winner=data.termination.winner;game.errors=clone(data.termination.errors??[]);frames[frames.length-1]=snapshot(game);}
 return {game,frames,sources:[...data.sources]};
}
