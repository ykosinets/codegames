import {SIZE,VECTORS} from './engine.mjs';
const colors=['#75dbb1','#f78e76'];
export function drawBattle(ctx,g,{phase=1,previous=null}={}){
 const cell=28,n=SIZE*cell;ctx.clearRect(0,0,n,n);ctx.fillStyle='#1b211e';ctx.fillRect(0,0,n,n);
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  const tile=g.map[y][x],px=x*cell,py=y*cell;
  ctx.fillStyle=(x+y)%2?'#1e2521':'#202722';ctx.fillRect(px,py,cell,cell);
  ctx.fillStyle='#354034';if((x*13+y*7)%4===0)ctx.fillRect(px+8,py+19,2,2);
  if(tile==='brick'){
   ctx.fillStyle='#4c3428';ctx.fillRect(px,py,28,28);
   for(let row=0;row<4;row++)for(let col=-1;col<3;col++){const bx=px+col*14+(row%2?7:0)+1,by=py+row*7+1;ctx.save();ctx.beginPath();ctx.rect(px,py,28,28);ctx.clip();ctx.fillStyle=(x+y+row+col)%3?'#b6794c':'#c98d58';ctx.fillRect(bx,by,12,5);ctx.fillStyle='#dfa36b';ctx.fillRect(bx,by,12,1);ctx.fillStyle='#704b34';ctx.fillRect(bx,by+4,12,1);ctx.restore();}
  }else if(tile==='steel'){
   ctx.fillStyle='#4e5a5c';ctx.fillRect(px,py,28,28);ctx.fillStyle='#a7b2af';ctx.fillRect(px+2,py+2,24,24);ctx.fillStyle='#707e7c';ctx.fillRect(px+5,py+5,20,20);ctx.fillStyle='#879592';ctx.fillRect(px+5,py+5,17,17);ctx.fillStyle='#c5d1c9';ctx.fillRect(px+3,py+3,21,2);ctx.fillStyle='#435250';for(const [a,b]of [[5,5],[23,5],[5,23],[23,23]])ctx.fillRect(px+a,py+b,2,2);
  }else if(tile==='water'){
   ctx.fillStyle='#224f6d';ctx.fillRect(px,py,28,28);ctx.fillStyle='#34799a';for(let r=0;r<4;r++)ctx.fillRect(px+((r+x)%2)*6,py+3+r*7,20,2);ctx.fillStyle='#5397ac';ctx.fillRect(px+4,py+11,9,1);
  }else if(tile==='ice'){
   ctx.fillStyle='#8ab7bb';ctx.fillRect(px,py,28,28);ctx.fillStyle='#c4e5de';ctx.fillRect(px+2,py+2,24,2);ctx.fillRect(px+4,py+8,9,2);ctx.fillStyle='#6599a8';ctx.fillRect(px+17,py+14,2,10);ctx.fillRect(px+8,py+21,9,1);
  }
 }
 for(const b of g.bases){if(!b.hp)continue;const x=b.x*cell,y=b.y*cell;ctx.fillStyle='#090e0e';ctx.fillRect(x+1,y+1,26,26);ctx.fillStyle=colors[b.id];ctx.fillRect(x+3,y+3,22,22);ctx.fillStyle='#25342f';ctx.fillRect(x+5,y+5,18,18);ctx.fillStyle=colors[b.id];
  // Original eagle-like headquarters insignia.
  ctx.fillRect(x+12,y+7,4,15);ctx.fillRect(x+7,y+9,14,4);ctx.fillRect(x+5,y+7,4,4);ctx.fillRect(x+19,y+7,4,4);ctx.fillRect(x+8,y+13,12,3);ctx.fillRect(x+10,y+19,8,3);ctx.fillStyle='#f4cd6d';ctx.fillRect(x+13,y+8,2,2);
 }
 for(const p of g.players){if(!p.alive){ctx.fillStyle='#111513';ctx.fillRect(p.x*cell+3,p.y*cell+4,22,20);ctx.fillStyle='#5c4738';ctx.fillRect(p.x*cell+7,p.y*cell+8,13,12);continue;}
  const movement=g.effects.find(e=>e.type==='move'&&e.id===p.id),t=phase;
  const x=(movement?movement.from.x+(p.x-movement.from.x)*t:p.x)*cell+14,y=(movement?movement.from.y+(p.y-movement.from.y)*t:p.y)*cell+14;
  let rotation=p.dir*Math.PI/2;
  if(previous&&p.lastAction==='turn'){const before=previous.players[p.id].dir;let delta=(p.dir-before+4)%4;if(delta>2)delta-=4;rotation=(before+delta*t)*Math.PI/2;}
  ctx.save();ctx.translate(Math.round(x),Math.round(y));ctx.rotate(rotation);
  ctx.fillStyle='#0007';ctx.fillRect(-10,-8,23,22);
  ctx.fillStyle='#090d0d';ctx.fillRect(-12,-11,7,24);ctx.fillRect(5,-11,7,24);ctx.fillStyle='#727c72';
  for(let k=0;k<6;k++){const d=(movement?Math.floor(phase*8)%2:0);ctx.fillRect(-11,-10+k*4+d,5,2);ctx.fillRect(6,-10+k*4+d,5,2);}
  ctx.fillStyle=p.id?'#754537':'#38694f';ctx.fillRect(-7,-10,14,22);ctx.fillStyle=colors[p.id];ctx.fillRect(-7,-9,12,18);ctx.fillStyle=p.id?'#b9654e':'#4f9e7a';ctx.fillRect(-5,-7,10,16);ctx.fillStyle='#ffffff55';ctx.fillRect(-7,-9,2,17);
  ctx.fillStyle='#15201b';ctx.fillRect(-5,-5,12,12);ctx.fillStyle=colors[p.id];ctx.fillRect(-5,-6,10,10);ctx.fillStyle='#ffffff35';ctx.fillRect(-4,-5,8,2);ctx.fillStyle='#202a24';ctx.fillRect(-2,-16,4,14);ctx.fillStyle=colors[p.id];ctx.fillRect(-1,-16,2,13);ctx.fillStyle='#111713';ctx.fillRect(-2,-17,4,2);
  const fired=g.effects.find(e=>e.type==='shot'&&e.id===p.id);if(fired&&phase<.35){ctx.fillStyle='#ffeeb0';ctx.fillRect(-3,-23,6,6);ctx.fillStyle='#f4ba4b';ctx.fillRect(-5,-21,10,2);}
  ctx.restore();ctx.fillStyle='#0b100dc0';ctx.fillRect(x-11,y+15,23,5);for(let h=0;h<3;h++){ctx.fillStyle=h<p.hp?colors[p.id]:'#3f4742';ctx.fillRect(x-10+h*8,y+16,6,3);}
 }
 // Forest is layered above hulls, but does not hide information from bots.
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++)if(g.map[y][x]==='forest'){
  ctx.fillStyle='#254d31b0';ctx.fillRect(x*cell+1,y*cell+1,26,26);for(let k=0;k<7;k++){ctx.fillStyle=['#5c8252cc','#39673fcc','#73935dcc'][k%3];ctx.fillRect(x*cell+(k*11%23),y*cell+(k*7%23),7,6);}
 }
 for(const e of g.effects){if(e.type==='shot'){
   const dx=e.x-e.from.x,dy=e.y-e.from.y,shotPhase=Math.min(1,phase*2);if(phase<.7){ctx.strokeStyle='#f9d77a88';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(e.from.x*cell+14,e.from.y*cell+14);ctx.lineTo((e.from.x+dx*shotPhase)*cell+14,(e.from.y+dy*shotPhase)*cell+14);ctx.stroke();ctx.fillStyle='#fff5bb';ctx.fillRect((e.from.x+dx*shotPhase)*cell+12,(e.from.y+dy*shotPhase)*cell+12,4,4);}
   if(phase>.35&&phase<.9&&e.kind!=='edge'){const x=e.x*cell+14,y=e.y*cell+14,r=(phase-.35)*20;ctx.fillStyle='#ffca5e';ctx.fillRect(x-r,y-2,r*2+2,4);ctx.fillRect(x-2,y-r,4,r*2+2);}
  }
  if(e.type==='explosion'&&phase<1){const x=e.x*cell+14,y=e.y*cell+14,r=5+phase*20;ctx.fillStyle='#ff7736';ctx.fillRect(x-r,y-r/2,r*2,r);ctx.fillRect(x-r/2,y-r,r,r*2);ctx.fillStyle='#ffe7a1';ctx.fillRect(x-r/2,y-r/2,r,r);}
 }
 ctx.strokeStyle='#0003';ctx.lineWidth=1;for(let i=1;i<SIZE;i++){ctx.beginPath();ctx.moveTo(i*cell,0);ctx.lineTo(i*cell,n);ctx.moveTo(0,i*cell);ctx.lineTo(n,i*cell);ctx.stroke();}
}
