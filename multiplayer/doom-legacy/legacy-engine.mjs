export const DIRS = ['north','east','south','west'];
export const vectors = {north:[0,-1],east:[1,0],south:[0,1],west:[-1,0]};
export function rng(seed) { let a=seed>>>0; return () => { a+=0x6D2B79F5; let t=Math.imul(a^a>>>15,1|a); t^=t+Math.imul(t^t>>>7,61|t); return ((t^t>>>14)>>>0)/4294967296; }; }
export function generate(seed) {
 const random=rng(seed), cols=7, rows=5, grid=Array.from({length:rows},()=>Array(cols).fill(-1)), rooms=[];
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
export const RULES = {version:4,turnLimit:400,captureTarget:12,responseTurns:12,damage:25};
export const clone = value => JSON.parse(JSON.stringify(value));
export const snapshot = game => {const {map,...rest}=game;return {...clone(rest),map};};
const equal=(a,b)=>a.room===b.room&&a.x===b.x&&a.y===b.y;
export function blocked(room,x,y){return x<0||y<0||x>=room.width||y>=room.height||room.cover.some(c=>c.x===x&&c.y===y);}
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

export function createGame(seed,{swapped=false,names=pickNames(seed),balancedStarts=true}={}){
 const map=generate(seed);
 for(const r of map.rooms){
  r.width=r.w*5;r.height=r.h*5;r.cover=[{x:1,y:1},{x:r.width-2,y:r.height-2}];
  r.doors=r.doors.map(d=>{const edge=map.doors[d.id];return {...d,x:d.direction==='west'?0:d.direction==='east'?r.width-1:Math.floor((edge.x-r.x)*5),y:d.direction==='north'?0:d.direction==='south'?r.height-1:Math.floor((edge.y-r.y)*5)};});
 }
 const a=0,b=map.rooms.reduce((best,r)=>route(map,a,r.id).length>route(map,a,best).length?r.id:best,0);
 const center=map.rooms.reduce((best,r)=>Math.hypot(r.x+r.w/2-3.5,r.y+r.h/2-2.5)<Math.hypot(best.x+best.w/2-3.5,best.y+best.h/2-2.5)?r:best,map.rooms[0]);
 const objective={room:center.id,x:Math.floor(center.width/2),y:Math.floor(center.height/2),target:RULES.captureTarget,responseTurns:RULES.responseTurns,owner:null,remaining:RULES.responseTurns,contested:false,holder:null,notice:null};
 const spawns=balancedStarts?balancedSpawns(map,objective,seed):[a,b].map(room=>{const r=map.rooms[room];return {room,x:Math.floor(r.width/2),y:Math.floor(r.height/2),facing:room===a?'east':'west'};});
 const starts=swapped?[spawns[1],spawns[0]]:spawns;
 if(!validNames(names))throw new Error('Use two distinct names or GitHub usernames (letters, digits, spaces or hyphens, 1–39 characters)');
 return {version:balancedStarts?4:3,names:[...names],map,swapped,tick:0,objective,...(balancedStarts?{spawnBalance:{flagSteps:spawns[0].steps,zoneSteps:spawns[0].zoneSteps,walkingTurns:spawns[0].turns,zoneWalkingTurns:spawns[0].zoneTurns}}:{}),players:starts.map((spawn,id)=>{const {room,x,y,facing}=spawn;return {id,room,x,y,facing,hp:100,shootCooldown:0,dashCooldown:0,radar:0,visited:[room],lastAction:'ready',damage:0,score:0,invalid:0,noise:false};}),events:[],alerts:[],effects:[],decisions:[],done:false,winner:null,reason:null};
}
export function view(game,id){
 const p=game.players[id],e=game.players[1-id],r=game.map.rooms[p.room],path=route(game.map,p.room,e.room),same=p.room===e.room;
 const visible=same&&lineClear(r,p,e),sensed=p.radar>0&&path.length<=3,aligned=same&&(p.x===e.x||p.y===e.y),enemyDirection=same?aim(p,e):direction(game.map,p.room,e.room);
 const target=route(game.map,p.room,game.objective.room);
 return {tick:game.tick,self:{id,name:game.names[id],hp:p.hp,room:p.room,x:p.x,y:p.y,facing:p.facing,score:p.score,shootCooldown:Math.max(0,p.shootCooldown-1),dashCooldown:Math.max(0,p.dashCooldown-1)},room:{id:r.id,width:r.width,height:r.height,doors:clone(r.doors),cover:clone(r.cover)},enemy:visible||sensed?{room:e.room,x:e.x,y:e.y,hp:visible?e.hp:null,visible,direction:enemyDirection,door:path[0]?.id??null,distance:path.length,aligned,canShoot:visible&&aligned&&p.facing===enemyDirection}:null,noise:!visible&&e.noise&&path.length===1?{direction:path[0].direction,door:path[0].id,kind:e.lastAction==='shoot'?'gunfire':'footsteps'}:null,alerts:game.alerts?clone(game.alerts):[],objective:{...game.objective,door:target[0]?.id??null,score:p.score,enemyScore:e.score},visited:[...p.visited]};
}
export function step(game,actions){
 if(game.done)return game;
 const snapshots=game.players.map((_,i)=>view(game,i));
 game.tick++;game.events=[];game.alerts=[];game.effects=[];
 const dodging=[false,false],shots=[],intents=game.players.map(p=>({room:p.room,x:p.x,y:p.y}));
 const records=game.players.map((p,id)=>({id,state:snapshots[id],action:clone(actions[id]??{type:'wait'}),accepted:true,reason:'',outcome:[]}));
 const log=(id,text)=>{game.events.push({tick:game.tick,id,text});records[id].outcome.push(text);};
 const reject=(id,text)=>{records[id].accepted=false;records[id].reason=text;game.players[id].invalid++;log(id,text);};
 for(const p of game.players){
  const id=p.id,r=game.map.rooms[p.room],a=actions[id]||{type:'wait'};
  p.shootCooldown=Math.max(0,p.shootCooldown-1);p.dashCooldown=Math.max(0,p.dashCooldown-1);p.radar=Math.max(0,p.radar-1);p.noise=false;p.lastAction=a.type;
  if(a.type==='turn'){
   if(!DIRS.includes(a.direction)){reject(id,'Invalid turn direction');continue;}
   const from=p.facing;p.facing=a.direction;game.effects.push({type:'turn',id,from,to:p.facing});log(id,`Turned to ${p.facing}`);
  }else if(a.type==='move'){
   if(a.door!==undefined&&a.door!==null){
    const door=r.doors.find(d=>d.id===a.door);
    if(!door){reject(id,'Unknown door');continue;}
    if(p.facing!==door.direction){reject(id,`Face ${door.direction} before using door ${door.id}`);continue;}
    if(p.x!==door.x||p.y!==door.y){reject(id,'Walk to the door tile before crossing');continue;}
    const entry=game.map.rooms[door.to].doors.find(d=>d.id===door.id);intents[id]={room:door.to,x:entry.x,y:entry.y};
   }else{
    const [dx,dy]=vectors[p.facing],x=p.x+dx,y=p.y+dy;
    if(blocked(r,x,y)){reject(id,'Step blocked by cover or wall');continue;}
    intents[id]={room:p.room,x,y};
   }
   p.noise=true;log(id,a.door!==undefined&&a.door!==null?`Crossed door ${a.door}`:'Stepped '+p.facing);
  }else if(a.type==='shoot'){
   if(p.shootCooldown){reject(id,'Weapon is reloading');continue;}
   if(a.direction&&a.direction!==p.facing){reject(id,'Turn before shooting in another direction');continue;}
   p.shootCooldown=2;p.noise=true;shots.push({id,room:p.room,x:p.x,y:p.y,direction:p.facing});log(id,`Shot · ${p.facing}`);
  }else if(a.type==='dodge'){
   if(p.dashCooldown){reject(id,'Dash is on cooldown');continue;}
   if(!DIRS.includes(a.direction)){reject(id,'Invalid dash direction');continue;}
   const [dx,dy]=vectors[a.direction];let x=p.x,y=p.y;
   for(let n=0;n<2;n++){if(blocked(r,x+dx,y+dy))break;x+=dx;y+=dy;}
   if(x===p.x&&y===p.y){reject(id,'Dodge blocked by cover or wall');continue;}
   p.dashCooldown=4;dodging[id]=true;p.noise=true;intents[id]={room:p.room,x,y};log(id,'Dodged '+a.direction);
  }else if(a.type==='observe'){p.radar=3;game.effects.push({type:'observe',id,room:p.room,x:p.x,y:p.y});log(id,'Scan active: 3 room transitions, 3 decisions');}
  else if(a.type==='wait')log(id,'Waited');
  else reject(id,'Unknown action');
 }
 // Both moves resolve from the same snapshot. Occupied destinations reject movement.
 if(equal(intents[0],intents[1])){
  intents.forEach((pos,i)=>{if(!equal(pos,game.players[i])){intents[i]={room:game.players[i].room,x:game.players[i].x,y:game.players[i].y};reject(i,'Movement blocked by the other player');dodging[i]=false;}});
 }
 game.players.forEach((p,i)=>{const from={room:p.room,x:p.x,y:p.y};Object.assign(p,intents[i]);if(!equal(from,p))game.effects.push({type:dodging[i]?'dodge':'move',id:i,from,to:clone(intents[i])});if(!p.visited.includes(p.room))p.visited.push(p.room);});
 const damage=[0,0];
 for(const shot of shots){
  const r=game.map.rooms[shot.room],enemy=game.players[1-shot.id],[dx,dy]=vectors[shot.direction];let x=shot.x,y=shot.y,hit=false,evaded=false;
  while(!blocked(r,x+dx,y+dy)){
   x+=dx;y+=dy;
   if(enemy.room===shot.room&&enemy.x===x&&enemy.y===y){if(dodging[enemy.id])evaded=true;else{hit=true;damage[enemy.id]+=RULES.damage;game.players[shot.id].damage+=RULES.damage;}break;}
  }
  game.effects.push({type:'shoot',...shot,end:{x,y},hit});
  log(shot.id,hit?'Hit! −25 HP':evaded?'Target dodged the shot':'Shot stopped at cover or wall; no hit');
 }
 game.players.forEach((p,i)=>p.hp=Math.max(0,p.hp-damage[i]));
 const onPoint=game.players.map(p=>p.hp>0&&p.room===game.objective.room&&Math.abs(p.x-game.objective.x)+Math.abs(p.y-game.objective.y)<=1);
 const o=game.objective;
 const broadcast=(type,player,message)=>{const event={type,player,tick:game.tick,room:o.room,message};game.alerts.push(event);o.notice=clone(event);for(let id=0;id<2;id++)log(id,'GLOBAL: '+message);};
 const holder=onPoint[0]!==onPoint[1]?(onPoint[0]?0:1):null;
 o.contested=onPoint[0]&&onPoint[1];
 if(o.contested&&!game.objective.wasContested)broadcast('contested',null,'The flag is contested. Victory countdown reset.');
 o.wasContested=o.contested;
 if(holder!==null&&holder!==o.holder)broadcast('claim',holder,game.names[holder]+' is taking the flag. Both players are notified.');
 o.holder=holder;
 let secured=null;
 if(o.owner!==null&&holder!==o.owner){
  const previous=o.owner;o.owner=null;o.remaining=o.responseTurns;game.players[previous].score=0;
  broadcast('interrupted',previous,'Flag defense interrupted. Capture progress and victory countdown reset.');
 }
 if(holder!==null){
  const p=game.players[holder];
  if(o.owner===holder){
   o.remaining=Math.max(0,o.remaining-1);
   if(o.remaining===0)secured=holder;
  }else{
   p.score=Math.min(RULES.captureTarget,p.score+1);log(holder,`Flag progress +1 (${p.score}/${RULES.captureTarget})`);
   if(p.score>=RULES.captureTarget){o.owner=holder;o.remaining=o.responseTurns;broadcast('captured',holder,game.names[holder]+' captured the flag! '+o.responseTurns+' full turns remain to contest it.');}
  }
 }
 const dead=game.players.filter(p=>!p.hp);
 if(dead.length){game.done=true;game.winner=dead.length===2?null:1-dead[0].id;game.reason='elimination';}
 else if(secured!==null){game.done=true;game.winner=secured;game.reason='flag defended';}
 else if(game.tick>=RULES.turnLimit&&game.objective.owner===null){game.done=true;const [a,b]=game.players;game.winner=a.score!==b.score?(a.score>b.score?0:1):a.hp===b.hp?null:a.hp>b.hp?0:1;game.reason='turn limit';}
 game.decisions=records;return game;
}
export function exportReplay(game,sources,frames){return {format:'codegames-replay',version:game.version,names:[...game.names],seed:game.map.seed,swapped:game.swapped,sources:[...sources],termination:game.reason==='strategy error'?{winner:game.winner,errors:game.errors}:null,turns:frames.slice(1).map(f=>({actions:f.decisions.map(d=>d.action),decisions:clone(f.decisions)}))};}
export function importReplay(data){
 if(data?.format!=='codegames-replay'||![3,4].includes(data.version)||!Number.isInteger(data.seed)||!Array.isArray(data.sources)||data.sources.length!==2||!data.sources.every(s=>typeof s==='string'&&s.length<100000)||!Array.isArray(data.turns)||data.turns.length>RULES.turnLimit+RULES.responseTurns*2)throw new Error('Invalid or unsupported replay (version 3 or 4 required)');
 const game=createGame(data.seed,{swapped:!!data.swapped,names:data.names??pickNames(data.seed),balancedStarts:data.version>=4}),frames=[snapshot(game)];
 for(const turn of data.turns){if(game.done||!Array.isArray(turn.actions)||turn.actions.length!==2||turn.actions.some(a=>!a||!['turn','move','shoot','observe','dodge','wait'].includes(a.type)))throw new Error('Invalid replay turn');step(game,turn.actions);if(turn.decisions)game.decisions.forEach((d,i)=>{d.state.memory=clone(turn.decisions[i]?.state?.memory??{});});frames.push(snapshot(game));}
 if(data.termination){if(![null,0,1].includes(data.termination.winner))throw new Error('Invalid termination');game.done=true;game.reason='strategy error';game.winner=data.termination.winner;game.errors=clone(data.termination.errors??[]);frames[frames.length-1]=snapshot(game);}
 return {game,frames,sources:[...data.sources]};
}
