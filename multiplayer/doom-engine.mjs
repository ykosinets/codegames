import {route,aim,blocked,vectors,DIRS} from './doom-legacy/engine.mjs';
import {clone,rng} from './common.mjs';
export const RULES={captureTarget:5,turnLimit:400};
const equal=(a,b)=>a.room===b.room&&a.x===b.x&&a.y===b.y;
const cellKey=(x,y)=>x+':'+y;
export const initiativeForTurn=(g,turn=g.tick+1)=>(turn-1+(g.rotation||0))%g.players.length;

// A balanced tree guarantees equal approaches without search/retry loops. Each level's
// mirrored corridor lengths and turns match; decorative dead ends never create shortcuts.
export function generate(seed,count){
 if(!Number.isSafeInteger(count)||count<2)throw new Error('At least two players are required');
 const random=rng(seed),rooms=[],doors=[],occupied=new Map(),centers=new Map(),leafRooms=[],edgePairs=new Set();
 let leaves=1,depth=0;while(leaves<count){leaves*=2;depth++;}
 const spacing=2,gaps=Array.from({length:depth},()=>random()<.5?2:4);
 const ys=[0];for(const gap of gaps)ys.push(ys.at(-1)+gap);
 function roomAt(x,y){const key=cellKey(x,y);if(centers.has(key))return centers.get(key);const id=rooms.length,r={id,cells:[[x,y]],x,y,w:1,h:1,width:5,height:5,cover:[],doors:[]};rooms.push(r);centers.set(key,id);occupied.set(key,id);return id;}
 function connect(a,b,ax,ay,bx,by){
  const pair=Math.min(a,b)+':'+Math.max(a,b);if(edgePairs.has(pair))return;edgePairs.add(pair);
  const direction=bx>ax?'east':bx<ax?'west':by>ay?'south':'north';
  const x=(ax+bx)/2+.5,y=(ay+by)/2+.5,id=doors.length;
  doors.push({id,a,b,x,y,dir:direction});rooms[a].doors.push({id,to:b,direction});rooms[b].doors.push({id,to:a,direction:DIRS[(DIRS.indexOf(direction)+2)%4]});
 }
 function corridor(ax,ay,bx,by,middleY){let x=ax,y=ay,prev=roomAt(x,y);const walk=(nx,ny)=>{const next=roomAt(nx,ny);connect(prev,next,x,y,nx,ny);prev=next;x=nx;y=ny;};while(y<middleY)walk(x,y+1);while(x!==bx)walk(x+Math.sign(bx-x),y);while(y<by)walk(x,y+1);return prev;}
 function branch(lo,hi,level){const x=(lo+hi)*spacing/2,y=ys[level],id=roomAt(x,y);if(lo===hi){leafRooms.push(id);return id;}const mid=(lo+hi-1)/2;for(const [a,b]of [[lo,mid],[mid+1,hi]]){const cx=(a+b)*spacing/2,cy=ys[level+1];corridor(x,y,cx,cy,y+gaps[level]/2);branch(a,b,level+1);}return id;}
 const root=branch(0,leaves-1,0);
 // Random finite attachments add real 1x1 / 2x1 / 1x2 rooms while preserving tree routes.
 const originalRooms=[...rooms];
 for(const parent of originalRooms){if(random()>.23||parent.doors.length>=4)continue;const options=[...DIRS];for(let i=options.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[options[i],options[j]]=[options[j],options[i]];}for(const d of options){const [dx,dy]=vectors[d],x=parent.x+dx,y=parent.y+dy;if(occupied.has(cellKey(x,y)))continue;let cells=[[x,y]];if(random()<.45){const extensions=[[x-dy,y+dx],[x+dy,y-dx]].filter(([a,b])=>!occupied.has(cellKey(a,b)));if(extensions.length)cells.push(extensions[Math.floor(random()*extensions.length)]);}const id=rooms.length,xs=cells.map(p=>p[0]),ys=cells.map(p=>p[1]),rx=Math.min(...xs),ry=Math.min(...ys),w=Math.max(...xs)-rx+1,h=Math.max(...ys)-ry+1,r={id,cells,x:rx,y:ry,w,h,width:w*5,height:h*5,cover:[],doors:[]};rooms.push(r);for(const [cx,cy]of cells)occupied.set(cellKey(cx,cy),id);connect(parent.id,id,parent.x,parent.y,x,y);break;}}
 // Give the sparse map positive coordinates, leaving one visual margin cell.
 const minX=Math.min(...rooms.map(r=>r.x)),minY=Math.min(...rooms.map(r=>r.y)),shiftX=1-minX,shiftY=1-minY;
 for(const r of rooms){r.x+=shiftX;r.y+=shiftY;r.cells=r.cells.map(([x,y])=>[x+shiftX,y+shiftY]);}
 for(const d of doors){d.x+=shiftX;d.y+=shiftY;}
 for(const r of rooms)r.doors=r.doors.map(d=>{const edge=doors[d.id];return {...d,x:d.direction==='west'?0:d.direction==='east'?r.width-1:Math.floor((edge.x-r.x)*5),y:d.direction==='north'?0:d.direction==='south'?r.height-1:Math.floor((edge.y-r.y)*5)};});
 const cols=Math.max(...rooms.map(r=>r.x+r.w))+1,rows=Math.max(...rooms.map(r=>r.y+r.h))+1,grid=Array.from({length:rows},()=>Array(cols).fill(-1));for(const r of rooms)for(const [x,y]of r.cells)grid[y][x]=r.id;
 const shuffled=[...leafRooms];for(let i=shuffled.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];}
 const starts=shuffled.slice(0,count).map(room=>({room,x:2,y:2,facing:'north'}));
 const flagSteps=5*gaps.reduce((sum,gap,level)=>sum+gap+leaves*spacing/2**(level+2),0);
 return {map:{seed,cols,rows,grid,rooms,doors},root,starts,balance:{flagSteps,zoneSteps:flagSteps-1,walkingTurns:flagSteps+depth*2,zoneWalkingTurns:flagSteps-1+depth*2}};
}

export function createGame(seed,{names,rotation=0}={}){
 if(!Array.isArray(names)||names.length<2||!names.every(n=>typeof n==='string'&&n.length>0)||new Set(names).size!==names.length)throw new Error('Use at least two distinct player names');
 const count=names.length,{map,root,starts,balance}=generate(seed,count);rotation=((rotation%count)+count)%count;
 const objective={room:root,x:2,y:2,target:5,holder:null,contested:false,notice:null};
 const players=names.map((_,id)=>{const {room,x,y,facing}=starts[(id+rotation)%count];return {id,alive:true,room,x,y,facing,spawn:{room,x,y,facing},visited:[room],lastAction:'ready',score:0,hits:0,shots:0,resets:0,invalid:0};});
 return {kind:'doom',version:7,seed,turnLimit:Math.max(RULES.turnLimit,balance.walkingTurns*3),names:[...names],rotation,map,tick:0,objective,spawnBalance:balance,players,events:[],alerts:[],effects:[],decisions:[],done:false,winner:null,reason:null};
}
export function view(game,id){
 const p=game.players[id],r=game.map.rooms[p.room],visible=game.players.filter(e=>e.id!==id&&e.alive&&e.room===p.room).sort((a,b)=>Math.abs(a.x-p.x)+Math.abs(a.y-p.y)-Math.abs(b.x-p.x)-Math.abs(b.y-p.y)||a.id-b.id);
 const enemies=visible.map(e=>{const direction=aim(p,e),aligned=p.x===e.x||p.y===e.y;let canShoot=aligned&&p.facing===direction;if(canShoot){const [dx,dy]=vectors[p.facing];let x=p.x+dx,y=p.y+dy;while(x!==e.x||y!==e.y){if(visible.some(q=>q.x===x&&q.y===y)){canShoot=false;break;}x+=dx;y+=dy;}}return {...clone(e),name:game.names[e.id],direction,aligned,canShoot};});
 const target=route(game.map,p.room,game.objective.room);return {tick:game.tick,initiative:initiativeForTurn(game),self:{...clone(p),name:game.names[id]},room:{id:r.id,width:r.width,height:r.height,doors:clone(r.doors)},enemies,enemy:enemies.find(e=>e.canShoot)??enemies[0]??null,alerts:clone(game.alerts),objective:{...game.objective,door:target[0]?.id??null,score:p.score,enemyScore:Math.max(0,...game.players.filter(q=>q.id!==id).map(q=>q.score))},visited:[...p.visited]};
}
export function step(game,actions){
 if(game.done)return game;const count=game.players.length,snapshots=game.players.map((_,i)=>view(game,i));game.tick++;game.initiative=initiativeForTurn(game,game.tick);game.events=[];game.alerts=[];game.effects=[];
 const intents=game.players.map(p=>({room:p.room,x:p.x,y:p.y})),shots=[],records=game.players.map((p,id)=>({id,state:snapshots[id],action:clone(actions[id]??{type:'wait'}),accepted:p.alive,reason:'',outcome:[]}));
 const log=(id,text)=>{game.events.push({tick:game.tick,id,text});records[id].outcome.push(text);};
 const reject=(id,text)=>{records[id].accepted=false;records[id].reason=text;game.players[id].invalid++;log(id,text);};
 const broadcast=(type,player,message)=>{const event={type,player,tick:game.tick,room:game.objective.room,message};game.alerts.push(event);game.objective.notice=clone(event);for(const p of game.players)log(p.id,'GLOBAL: '+message);};
 for(const p of game.players){const id=p.id,r=game.map.rooms[p.room],a=actions[id]||{type:'wait'};if(!p.alive)continue;if(a.type==='forfeit'){p.alive=false;p.score=0;p.eliminationReason='strategy error: '+a.reason;records[id].accepted=false;log(id,'Eliminated · '+a.reason);continue;}p.lastAction=a.type;
  if(a.type==='turn'){if(!DIRS.includes(a.direction)){reject(id,'Choose north, east, south or west');continue;}const from=p.facing;p.facing=a.direction;game.effects.push({type:'turn',id,from,to:p.facing});log(id,'Turned '+p.facing);}
  else if(a.type==='move'){const [dx,dy]=vectors[p.facing],x=p.x+dx,y=p.y+dy;if(!blocked(r,x,y))intents[id]={room:p.room,x,y};else{const door=r.doors.find(d=>d.direction===p.facing&&d.x===p.x&&d.y===p.y);if(!door){reject(id,'Wall ahead: turn before moving');continue;}const entry=game.map.rooms[door.to].doors.find(d=>d.id===door.id);intents[id]={room:door.to,x:entry.x,y:entry.y};}log(id,intents[id].room===p.room?'Stepped '+p.facing:'Crossed into room '+intents[id].room);}
  else if(a.type==='shoot'){if(a.direction&&a.direction!==p.facing){reject(id,'Turn first: shots follow your facing');continue;}p.shots++;shots.push({id,room:p.room,x:p.x,y:p.y,direction:p.facing});log(id,'Attempted shot '+p.facing);}
  else if(a.type==='wait')log(id,'Waited');else reject(id,'Only turn, move, shoot and wait are available');
 }
 // Reverting one collision can block a following mover. Resolve to a fixed point;
 // each iteration reverts at least one moving intent, so this loop is bounded by N.
 let changed=true;while(changed){changed=false;const destinations=new Map();for(const p of game.players.filter(p=>p.alive)){const k=intents[p.id].room+':'+intents[p.id].x+':'+intents[p.id].y;if(!destinations.has(k))destinations.set(k,[]);destinations.get(k).push(p.id);}for(const ids of destinations.values())if(ids.length>1)for(const id of ids){if(!equal(intents[id],game.players[id])){intents[id]={room:game.players[id].room,x:game.players[id].x,y:game.players[id].y};reject(id,'Movement blocked by another player');changed=true;}}}
 game.players.forEach((p,i)=>{if(!p.alive)return;const from={room:p.room,x:p.x,y:p.y};Object.assign(p,intents[i]);if(!equal(from,p))game.effects.push({type:'move',id:i,from,to:clone(intents[i])});if(!p.visited.includes(p.room))p.visited.push(p.room);});
 const respawn=new Set(),ordered=shots.sort((a,b)=>(a.id-game.initiative+count)%count-(b.id-game.initiative+count)%count);
 for(const shot of ordered){if(respawn.has(shot.id)||!game.players[shot.id].alive){log(shot.id,'Shot cancelled: hit before firing');continue;}const r=game.map.rooms[shot.room],[dx,dy]=vectors[shot.direction];let x=shot.x,y=shot.y,enemy=null;while(!blocked(r,x+dx,y+dy)){x+=dx;y+=dy;enemy=game.players.find(p=>p.id!==shot.id&&p.alive&&!respawn.has(p.id)&&p.room===shot.room&&p.x===x&&p.y===y);if(enemy)break;}if(enemy){respawn.add(enemy.id);game.players[shot.id].hits++;}game.effects.push({type:'shoot',...shot,end:{x,y},hit:!!enemy});log(shot.id,enemy?'Hit '+game.names[enemy.id]:'Shot stopped at room wall');}
 // Reserve every returning player's spawn before displacing any occupants. If a
 // crowded room is full, a global free cell exists because every player has a
 // distinct reserved start and the map includes additional unoccupied cells.
 const reserved=new Set([...respawn].map(id=>{const p=game.players[id].spawn;return p.room+':'+p.x+':'+p.y;}));
 for(const id of respawn){const spawn=game.players[id].spawn,occupant=game.players.find(p=>p.id!==id&&p.alive&&!respawn.has(p.id)&&equal(p,spawn));if(!occupant)continue;let free=null;const rooms=[game.map.rooms[occupant.room],...game.map.rooms.filter(r=>r.id!==occupant.room)];for(const room of rooms){for(let y=0;y<room.height&&!free;y++)for(let x=0;x<room.width;x++){const k=room.id+':'+x+':'+y;if(!reserved.has(k)&&!game.players.some(p=>p.alive&&!respawn.has(p.id)&&p.room===room.id&&p.x===x&&p.y===y)){free={room:room.id,x,y};break;}}if(free)break;}const from={room:occupant.room,x:occupant.x,y:occupant.y};Object.assign(occupant,free);game.effects.push({type:'move',id:occupant.id,from,to:clone(free)});log(occupant.id,'Moved aside to free an opponent spawn');}
 for(const id of respawn){const p=game.players[id],from={room:p.room,x:p.x,y:p.y};Object.assign(p,p.spawn);p.resets++;p.score=0;game.effects.push({type:'reset',id,from,to:clone(p.spawn)});log(id,'Returned to start; flag progress reset');}
 const o=game.objective,onPoint=game.players.filter(p=>p.alive&&p.room===o.room&&Math.abs(p.x-o.x)+Math.abs(p.y-o.y)<=1),wasContested=o.contested,previous=o.holder;o.contested=onPoint.length>1;o.holder=onPoint.length===1?onPoint[0].id:null;
 for(const p of game.players)if(!onPoint.includes(p))p.score=0;
 if(o.contested&&!wasContested)broadcast('contested',null,'Flag contested: capture progress is paused');if(o.holder!==null&&o.holder!==previous)broadcast('claim',o.holder,game.names[o.holder]+' is holding the flag');if(o.holder!==null){const p=game.players[o.holder];p.score++;log(p.id,'Holding flag '+p.score+'/'+RULES.captureTarget);if(p.score>=5){game.done=true;game.winner=p.id;game.reason='flag captured';broadcast('captured',p.id,game.names[p.id]+' captured the flag and wins!');}}
 const alive=game.players.filter(p=>p.alive);if(!game.done&&alive.length<=1){game.done=true;game.winner=alive[0]?.id??null;game.reason='strategy forfeit';}else if(!game.done&&game.tick>=(game.turnLimit??400)){game.done=true;game.winner=null;game.reason='turn limit';}game.decisions=records;return game;
}
