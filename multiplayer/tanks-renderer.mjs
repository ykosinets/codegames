import {palette,cameraView} from './common.mjs';
import {SIZE,generateMap,VECTORS} from './tanks-engine.mjs';
const CELL=48;export const renderSize=g=>Math.min(2048,g.map.length*CELL);
const colors=palette,dark=['#285d4c','#784637','#344f7c'];
let terrainCache,terrainKey='',initialMap,initialKey='';
const noise=(x,y,k=0)=>{let n=Math.imul(x+13,374761393)^Math.imul(y+19,668265263)^Math.imul(k+7,1274126177);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967296;};
function box(c,x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}}
function line(c,x1,y1,x2,y2,color,width=1){c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();}
function circle(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
function terrain(g){
 const SIZE=g.map.length;
 const key=g.seed+':'+g.version+':'+g.map.flat().join(',');if(key===terrainKey&&terrainCache)return terrainCache;
 const pixels=renderSize(g);if(!terrainCache||terrainCache.width!==pixels){terrainCache=document.createElement('canvas');terrainCache.width=terrainCache.height=pixels;}
 const ik=g.seed+':'+g.version+':'+g.players.length;if(initialKey!==ik){initialKey=ik;initialMap=generateMap(g.seed,{version:g.version,count:g.players.length});}
 const c=terrainCache.getContext('2d');c.setTransform(pixels/(SIZE*CELL),0,0,pixels/(SIZE*CELL),0,0);c.clearRect(0,0,SIZE*CELL,SIZE*CELL);
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  const t=g.map[y][x],px=x*CELL,py=y*CELL;
  c.fillStyle=`hsl(105 9% ${17+noise(x,y)*3}%)`;c.fillRect(px,py,CELL,CELL);
  for(let k=0;k<12;k++){const a=noise(x,y,k),b=noise(y,x,k+20);c.fillStyle=k%2?'#b2b69a12':'#090f0c20';c.fillRect(px+a*46,py+b*46,1+k%2,1+k%2);}
  line(c,px,py+47,px+48,py+47,'#0e171516');line(c,px+47,py,px+47,py+48,'#0e171516');
  if(t==='steel'){
   c.fillStyle='#080f0d66';c.fillRect(px+4,py+5,44,43);
   const gradient=c.createLinearGradient(px,py,px+48,py+48);gradient.addColorStop(0,'#a7afab');gradient.addColorStop(.12,'#87948d');gradient.addColorStop(1,'#505e58');
   box(c,px+1,py+1,45,44,3,gradient,'#16211e');
   box(c,px+5,py+5,37,35,2,'#78867e','#b1b8af66');
   for(let k=0;k<18;k++){c.fillStyle=k%2?'#dde1ca24':'#17221c30';c.fillRect(px+7+noise(x,y,k)*32,py+7+noise(y,x,k)*30,1.4,1.4);}
   line(c,px+4,py+3,px+42,py+3,'#e0e4d2aa',2);line(c,px+44,py+6,px+44,py+40,'#34443c',2);
   line(c,px+7,py+35,px+18,py+24,'#4b5b5055');line(c,px+18,py+24,px+22,py+25,'#4b5b5055');
   for(const [a,b]of [[8,8],[38,8],[8,36],[38,36]]){circle(c,px+a,py+b,1.9,'#3a4840');circle(c,px+a-.4,py+b-.5,.7,'#b4beb0');}
  }else if(t==='brick'){
   c.fillStyle='#080d0a66';c.fillRect(px+3,py+5,45,43);box(c,px+1,py+1,45,44,1,'#49372c','#2a2820');
   c.save();c.beginPath();c.rect(px+2,py+2,43,42);c.clip();
   for(let row=0;row<4;row++)for(let col=-1;col<3;col++){
    const bx=px+col*23+(row%2?11.5:0)+2,by=py+row*11+2,n=noise(x+col,y+row);
    const gr=c.createLinearGradient(bx,by,bx,by+10);gr.addColorStop(0,n>.5?'#ce8c5f':'#b77b54');gr.addColorStop(1,'#7d503a');box(c,bx,by,21,9,1,gr);
    line(c,bx+1,by+1,bx+20,by+1,'#f3ba7b77');line(c,bx+2,by+7,bx+19,by+7,'#553d2c88');
    if(n>.7){line(c,bx+12,by+1,bx+10,by+5,'#674c37');line(c,bx+10,by+5,bx+13,by+8,'#674c37');}
   }c.restore();line(c,px+3,py+1,px+44,py+1,'#efba8877',2);
  }else if(t==='forest'){
   // Decorative foliage is always drawn beneath tanks and shells.
   for(let k=0;k<15;k++){const gx=px+4+noise(x,y,k)*40,gy=py+5+noise(y,x,k+5)*36,r=3+noise(x,y,k+9)*5;
    circle(c,gx+1,gy+2,r,'#101c1480');circle(c,gx,gy,r,['#415f3e','#597b48','#354f37','#71834d'][k%4]);circle(c,gx-1.5,gy-1.5,r*.45,'#9cae6330');
   }
  }else if(t==='water'||t==='ice'){
   // Historical replay terrain only; new maps never contain either type.
   c.fillStyle=t==='water'?'#315d6b':'#91b1b2';c.fillRect(px,py,CELL,CELL);
  }else if(t==='ground'&&initialMap?.[y]?.[x]==='brick'){
   circle(c,px+24,py+24,16,'#151a13aa');for(let k=0;k<9;k++){c.save();c.translate(px+8+noise(x,y,k)*32,py+8+noise(y,x,k)*32);c.rotate(noise(x,y,k)*5);box(c,-3,-2,5+k%3,3+k%2,.5,k%2?'#956449':'#ba8257');c.restore();}
  }
 }
 terrainKey=key;return terrainCache;
}
function headquarters(c,b){
 const x=b.x*CELL+24,y=b.y*CELL+24,color=colors[b.id];c.save();c.translate(x,y);
 c.shadowColor='#0009';c.shadowBlur=6;c.shadowOffsetY=3;box(c,-22,-22,44,44,5,'#1c2925','#63746a');c.shadowBlur=0;c.shadowOffsetY=0;
 box(c,-18,-18,36,36,4,'#34463c',color);box(c,-15,-15,30,30,2,'#17271f');
 c.shadowColor=color;c.shadowBlur=12;line(c,-13,15,13,15,color,2);c.shadowBlur=0;
 c.fillStyle=color;c.beginPath();c.moveTo(0,-12);c.lineTo(5,-7);c.lineTo(14,-10);c.lineTo(9,2);c.lineTo(3,5);c.lineTo(3,11);c.lineTo(-3,11);c.lineTo(-3,5);c.lineTo(-9,2);c.lineTo(-14,-10);c.lineTo(-5,-7);c.closePath();c.fill();
 circle(c,0,-4,2,'#f8d67d');for(const a of [-19,19])for(const b of [-19,19])circle(c,a,b,1,'#acb6a2');c.restore();
}
// Position and rotation depend only on the turn phase, never on other tanks firing.
export function tankPose(p,g,phase,previous){
 const effect=g.effects.find(e=>e.type==='move'&&e.id===p.id),smooth=phase*phase*(3-2*phase);
 const x=(effect?effect.from.x+(p.x-effect.from.x)*smooth:p.x)*CELL+24,y=(effect?effect.from.y+(p.y-effect.from.y)*smooth:p.y)*CELL+24;
 let rotation=p.dir*Math.PI/2;
 if(previous&&p.lastAction==='turn'){const start=previous.players[p.id].dir;let d=(p.dir-start+4)%4;if(d>2)d-=4;rotation=(start+d*smooth)*Math.PI/2;}
 return {x,y,rotation};
}
function tank(c,p,g,phase,previous){
 const {x,y,rotation}=tankPose(p,g,phase,previous),effect=g.effects.find(e=>e.type==='move'&&e.id===p.id);
 if(!p.alive){c.save();c.translate(x,y);c.rotate(p.dir*Math.PI/2);box(c,-19,-19,38,38,7,'#151b16');box(c,-12,-15,25,30,4,'#3d4034','#5c5641');box(c,-8,-6,17,15,3,'#292d23');line(c,0,-7,3,-22,'#3e4136',6);for(let i=0;i<5;i++)circle(c,-12+noise(p.id,i)*24,-12+noise(i,p.id)*24,3,'#171b14');c.restore();return;}
 c.save();c.translate(x,y);c.rotate(rotation);
 c.shadowColor='#000a';c.shadowBlur=7;c.shadowOffsetY=4;box(c,-21,-20,42,42,6,'#0c1410');c.shadowBlur=0;c.shadowOffsetY=0;
 for(const side of [-1,1]){const tx=side<0?-21:12;box(c,tx,-21,9,43,3,'#161d1a','#56615a');
  for(let k=0;k<9;k++){const ty=-19+k*4.5+(effect?Math.sin(phase*Math.PI*10)*.6:0);box(c,tx+1,ty,7,3,1,'#4a544b');line(c,tx+2,ty,tx+7,ty,'#a2ab9070');}
 }
 const hull=c.createLinearGradient(-14,-17,14,20);hull.addColorStop(0,colors[p.id]);hull.addColorStop(.35,dark[p.id%dark.length]);hull.addColorStop(1,'#253c33');box(c,-14,-18,28,37,4,hull,'#15251d');
 box(c,-11,8,22,8,2,'#172c24');for(let k=0;k<5;k++)line(c,-8+k*4,9,-8+k*4,15,'#698572',1.3);
 line(c,-11,-15,-11,5,'#ffffff60',2);line(c,12,-14,12,13,'#07190f88',2);
 for(const tx of [-10,10]){circle(c,tx,-13,1.4,'#d4debb');circle(c,tx,5,1,'#15291e');}
 // Rigid barrel and turret. Only the entire assembly rotates.
 box(c,-4,-22,8,20,2,'#18271f','#839d84');box(c,-2,-21,4,18,1,colors[p.id]);box(c,-5,-24,10,6,1,'#303f34','#a4b29c');box(c,-3,-24,6,2,0,'#101c15');
 c.shadowColor='#0008';c.shadowBlur=4;c.shadowOffsetY=2;
 const tur=c.createLinearGradient(-12,-10,12,10);tur.addColorStop(0,colors[p.id]);tur.addColorStop(.55,dark[p.id%dark.length]);tur.addColorStop(1,'#1e352b');box(c,-12,-11,24,23,7,tur,'#111f18');c.shadowBlur=0;c.shadowOffsetY=0;
 circle(c,1,1,6,'#16291f');circle(c,0,0,5,'#677c64');circle(c,0,0,3.7,dark[p.id%dark.length]);line(c,-3,0,3,0,'#afc397',1);
 box(c,-10,-7,3,9,1,'#e2edc077');box(c,7,3,3,4,.5,'#c4d7a488');line(c,6,7,12,11,'#16271f',1.2);
 c.restore();
 box(c,x-18,y+26,36,6,2,'#08110caa');for(let h=0;h<3;h++)box(c,x-16+h*11,y+28,9,2,1,h<p.hp?colors[p.id]:'#445148');
}
function particles(c,x,y,phase,kind,seed){
 const t=Math.max(0,Math.min(1,phase));if(t>=1)return;
 const radius=kind==='explosion'?40:kind==='brick'?24:18;
 const glow=c.createRadialGradient(x,y,0,x,y,radius*(.5+t));glow.addColorStop(0,kind==='steel'?'#e9f0be88':'#ffd47bba');glow.addColorStop(.4,'#ef8e3222');glow.addColorStop(1,'#ff992200');c.fillStyle=glow;c.fillRect(x-radius*2,y-radius*2,radius*4,radius*4);
 for(let k=0;k<(kind==='explosion'?26:14);k++){const angle=noise(seed,k)*Math.PI*2,d=radius*t*(.3+noise(k,seed)),px=x+Math.cos(angle)*d,py=y+Math.sin(angle)*d+t*t*12,size=(kind==='brick'?4:3)*(1-t)+1;c.globalAlpha=1-t;
  if(kind==='brick'){c.save();c.translate(px,py);c.rotate(angle+t*3);box(c,-size,-size,size*2,size*1.5,1,k%2?'#c38b62':'#72513b');c.restore();}
  else{line(c,px,py,px-Math.cos(angle)*5,py-Math.sin(angle)*5,k%3?'#ffc56b':'#fff1bc',1.5);}
 }c.globalAlpha=1;
 if(kind==='explosion'){for(let k=0;k<6;k++){const sx=x+(noise(seed,k)-.5)*30,sy=y-t*20+(noise(k,seed)-.5)*25;circle(c,sx,sy,5+t*16,`rgba(50,56,43,${(1-t)*.5})`);}}
}
export function shotGeometry(shot){
 const deltaX=shot.x-shot.from.x,deltaY=shot.y-shot.from.y;
 // Historical effects can contain a target ID in `id`. Never use it to aim.
 const direction=Number.isInteger(shot.direction)?shot.direction:Math.abs(deltaX)>Math.abs(deltaY)?(deltaX>0?1:3):(deltaY>0?2:0);
 const [dx,dy]=VECTORS[direction],solid=shot.kind==='steel'||shot.kind==='brick';
 const sx=shot.from.x*CELL+24+dx*24,sy=shot.from.y*CELL+24+dy*24;
 const ex=dx?shot.x*CELL+24-(solid?dx*CELL/2:0):sx,ey=dy?shot.y*CELL+24-(solid?dy*CELL/2:0):sy;
 return {dx,dy,sx,sy,ex,ey};
}
export function drawBattle(c,g,{phase=1,previous=null,focus=null,showMuzzleFlash=false,hideMuzzleFlash=false}={}){
 const SIZE=g.map.length;
 const shots=g.effects.filter(e=>e.type==='shot');
 const n=SIZE*CELL,view=cameraView(g,focus,{phase});c.save();c.setTransform(c.canvas.width/view.width,0,0,c.canvas.height/view.height,-view.x*c.canvas.width/view.width,-view.y*c.canvas.height/view.height);c.clearRect(0,0,n,n);c.drawImage(terrain(g),0,0,n,n);
 for(const b of g.bases)if(b.hp&&b.active)headquarters(c,b);
 for(const p of g.players)tank(c,p,g,phase,previous);
 for(let i=0;i<shots.length;i++){
  const start=shots.length>1?i/(shots.length-1)*.45:0,e=shots[i],t=Math.max(0,Math.min(1,(phase-start)/(1-start)));
  const {dx,dy,sx,sy,ex,ey}=shotGeometry(e);
  if(t>0&&t<.65){const travel=Math.min(1,t/.6),x=sx+(ex-sx)*travel,y=sy+(ey-sy)*travel;
   line(c,sx,sy,x,y,'#ffce6b22',3);line(c,x-dx*14,y-dy*14,x,y,'#fce6a0',2.5);circle(c,x,y,2,'#fff8dc');
  }
  if(!hideMuzzleFlash&&!g.done&&g.players[e.id]?.alive&&(showMuzzleFlash||t>0&&t<.2)){c.save();c.translate(sx,sy);c.rotate(Math.atan2(dy,dx));c.fillStyle='#ffdf84';c.beginPath();c.moveTo(0,-4);c.lineTo(14,0);c.lineTo(0,4);c.fill();c.restore();}
  if(t>=.6)particles(c,ex,ey,(t-.6)/.4,e.kind,g.tick*7+i);
 }
 for(const e of g.effects)if(e.type==='explosion')particles(c,e.x*CELL+24,e.y*CELL+24,phase,'explosion',e.x*31+e.y);
 const vx=view.x+view.width/2,vy=view.y+view.height/2,vignette=c.createRadialGradient(vx,vy,view.width*.3,vx,vy,view.width*.75);vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,'#020a0750');c.fillStyle=vignette;c.fillRect(0,0,n,n);c.restore();
}
