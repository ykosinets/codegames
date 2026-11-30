import {traceSnakeCurve,curvedSegments} from './snake-curves.mjs';
import {wallMask,drawWallSprite} from './wall-sprites.mjs';
import {color,cameraView} from './common.mjs';
import {blastCells} from './snake-engine.mjs';
import forestTexture from './forest-texture.mjs';
const CELL=48;
let forestImage;
function round(c,x,y,w,h,r,fill,stroke){
 c.beginPath();c.roundRect(x,y,w,h,r);
 if(fill){c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.stroke();}
}
function circle(c,x,y,r,fill){
 c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
}
function noise(x,y,k=0){
 const n=Math.sin(x*127.1+y*311.7+k*74.7)*43758.5453;
 return n-Math.floor(n);
}
function ceramicBlock(c,x,y,width,height,depth,{accent=null,seed=0}={}){
 c.save();c.lineWidth=.8;
 c.shadowColor='#233e5550';c.shadowBlur=7;c.shadowOffsetX=3;c.shadowOffsetY=6;
 round(c,x,y+depth,width,height,3,'#7f99a9');
 c.shadowBlur=0;c.shadowOffsetX=0;c.shadowOffsetY=0;
 const face=c.createLinearGradient(x,y,x+width,y+height);
 face.addColorStop(0,'#f0f6f5');face.addColorStop(1,'#bacdd5');
 round(c,x,y,width,height,3,face,'#a2b8c4');
 c.strokeStyle='#ffffffb0';c.beginPath();c.moveTo(x+3,y+height-2);c.lineTo(x+3,y+2);c.lineTo(x+width-3,y+2);c.stroke();
 c.strokeStyle='#7e9baa66';c.beginPath();c.moveTo(x+width*.65,y+2);c.lineTo(x+width*.65,y+height*.34);c.lineTo(x+width-2,y+height*.34);c.stroke();
 if(seed>.5){
  c.strokeStyle='#6f8b9a55';c.beginPath();c.moveTo(x+width*.2,y+height);c.lineTo(x+width*.3,y+height*.67);c.lineTo(x+width*.26,y+height*.51);c.stroke();
 }
 if(accent){
  c.shadowColor=accent;c.shadowBlur=10;
  round(c,x+width*.32,y+height-6,width*.36,3,1,accent);c.shadowBlur=0;
 }
 c.restore();
}
let cached,key='';
function terrain(g,style){
 if(style==='watercolor'&&!forestImage){
  forestImage=new Image();
  forestImage.onload=()=>{key='';};
  forestImage.src=forestTexture;
 }
 const next=style+g.seed+g.map.length+g.map.flat().join(',');
 if(cached&&key===next)return cached;
 const size=g.map.length*CELL,pixels=Math.min(2048,size);
 cached=document.createElement('canvas');cached.width=cached.height=pixels;
 const c=cached.getContext('2d');c.scale(pixels/size,pixels/size);
 const paper=style==='watercolor';
 c.fillStyle=paper?'#c5b47e':'#a6bdca';c.fillRect(0,0,size,size);
 if(!paper){
  const haze=c.createLinearGradient(0,0,size,size);haze.addColorStop(0,'#e1ecef');haze.addColorStop(1,'#91aebf');c.fillStyle=haze;c.fillRect(0,0,size,size);
 }
 if(paper&&forestImage.complete&&forestImage.naturalWidth)c.drawImage(forestImage,0,0,size,size);
 for(let y=0;y<g.map.length;y++)for(let x=0;x<g.map.length;x++){
  const px=x*CELL,py=y*CELL;
  if(!paper){
   c.fillStyle=(x+y)%2?'#e0ece92a':'#859fac0c';c.fillRect(px,py,48,48);
   c.strokeStyle='#6d8c9e32';c.lineWidth=.7;c.strokeRect(px+.5,py+.5,47,47);
   if(noise(x,y)>.84){c.strokeStyle='#63849544';c.beginPath();c.moveTo(px+9,py+32);c.lineTo(px+21,py+32);c.lineTo(px+21,py+39);c.stroke();}
  }
  if(g.map[y][x]!=='wall')continue;
  drawWallSprite(c,px,py,wallMask(g.map,x,y),style);
 }
 if(paper){
  c.globalAlpha=.1;
  for(let i=0;i<g.map.length*g.map.length*14;i++){
   c.fillStyle=i%2?'#e7ddbf':'#102c39';
   c.fillRect(noise(i,1)*size,noise(i,2)*size,1.4,1.4);
  }
  c.globalAlpha=1;
 }
 key=next;return cached;
}
export function drawStyledSnake(c,g,{phase=1,focus=null,style='future'}={}){
 const paper=style==='watercolor',view=cameraView(g,focus,{phase}),extent=g.map.length*CELL;
 c.save();c.setTransform(c.canvas.width/view.width,0,0,c.canvas.height/view.height,-view.x*c.canvas.width/view.width,-view.y*c.canvas.height/view.height);
 c.drawImage(terrain(g,style),0,0,extent,extent);
 for(const b of g.bombs)if(b.explodeAt-g.tick<=1){
  c.fillStyle=paper?'#ffd99a44':color(b.owner)+'18';
  for(const cell of blastCells(g,b))round(c,cell.x*48+4,cell.y*48+4,40,40,paper?12:3,c.fillStyle);
 }
 for(const p of g.players){
  const accent=color(p.id),motion=g.effects.find(e=>e.type==='move'&&e.id===p.id),t=phase*phase*(3-2*phase);
  const body=p.body.map((s,i)=>{const from=motion?.from[i]??s;return {x:(from.x+(s.x-from.x)*t)*48+24,y:(from.y+(s.y-from.y)*t)*48+24};});
  c.save();c.globalAlpha=p.alive?1:.28;c.lineCap='round';c.lineJoin='round';
  const path=()=>traceSnakeCurve(c,body);
  if(paper){
   c.shadowColor='#26382955';c.shadowBlur=3;c.shadowOffsetY=3;
   c.lineWidth=31;c.strokeStyle='#293b32';path();c.stroke();c.shadowBlur=0;c.shadowOffsetY=0;
   c.lineWidth=27;c.strokeStyle=accent;path();c.stroke();
   c.save();c.translate(-3,-3);c.lineWidth=9;c.strokeStyle='#fff5cb45';path();c.stroke();c.restore();
   const tail=body.at(-1),before=body.at(-2);
   c.strokeStyle='#293b32';c.lineWidth=8;c.beginPath();c.moveTo(tail.x,tail.y);c.lineTo(tail.x+(tail.x-before.x)*.3,tail.y+(tail.y-before.y)*.3);c.stroke();
  }else{
   c.lineWidth=16;c.strokeStyle='#708f9e';path();c.stroke();
   c.lineWidth=7;c.strokeStyle='#dce9ee';path();c.stroke();
  }
  const segments=curvedSegments(body);
  for(let i=segments.length-1;i>=0;i--){
   const s=segments[i],head=i===0;
   if(paper){
    if(head){
     c.lineWidth=1.7;
     c.beginPath();c.ellipse(s.x,s.y,18,17,-.1,0,Math.PI*2);c.fillStyle=accent;c.fill();c.strokeStyle='#293b32';c.stroke();
     circle(c,s.x-5,s.y-5,10,'#fff5cb22');
    }
    for(let k=0;k<14;k++){
     const xx=s.x+(noise(i,p.id,k)*2-1)*10,yy=s.y+(noise(p.id,i,k+30)*2-1)*10;
     c.lineWidth=.7;c.strokeStyle=k%2?'#263e333d':'#fff5ce66';
     c.beginPath();c.moveTo(xx-2,yy+2);c.lineTo(xx+3,yy-2);c.stroke();
    }
   }else{
    const width=head?35:29,height=head?31:26;
    ceramicBlock(c,s.x-width/2,s.y-height/2-3,width,height,5,{accent});
    c.fillStyle=accent;c.fillRect(s.x-width/2+3,s.y-height/2,4,height-4);
   }
  }
  if(p.alive){
   c.translate(body[0].x,body[0].y);c.rotate(p.dir*Math.PI/2);
   if(paper){
    for(const x of [-7,7]){circle(c,x,-6,5,'#fff6de');circle(c,x,-8,2.5,'#29414a');}
    c.strokeStyle='#29414a';c.lineWidth=1.5;c.beginPath();c.arc(0,1,5,0,Math.PI);c.stroke();
   }else{
    round(c,-12,-11,24,9,3,'#395365','#8ba7b3');
    c.shadowColor=accent;c.shadowBlur=8;round(c,-9,-9,18,3,1,accent);c.shadowBlur=0;
   }
  }c.restore();
 }
 for(const b of g.bombs){
  const x=b.x*48+24,y=b.y*48+24,accent=color(b.owner);
  c.save();
  if(paper){
   circle(c,x,y+2,15,'#2a4653');circle(c,x-4,y-3,8,'#74889666');
   c.strokeStyle='#e9c389';c.lineWidth=2;c.beginPath();c.moveTo(x,y-13);c.quadraticCurveTo(x+5,y-24,x+12,y-19);c.stroke();circle(c,x+12,y-19,3,'#ffe6b2');
  }else{
   ceramicBlock(c,x-15,y-16,30,27,5,{accent:'#f6a4e2'});
   c.shadowColor='#e88ad0';c.shadowBlur=14;circle(c,x,y-2,9,'#714f83');c.shadowBlur=0;
  }
  c.fillStyle=paper?'#fff1d6':'#fff1fc';c.font='bold 14px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(String(Math.max(0,b.explodeAt-g.tick)),x,y+1);c.restore();
 }
 for(const effect of g.effects.filter(e=>e.type==='blast')){
  const accent=color(effect.owner);
  for(const cell of effect.cells){
   c.save();c.globalAlpha=1-phase*.8;
   const x=cell.x*48+24,y=cell.y*48+24;
   if(paper){circle(c,x,y,21,accent+'bb');circle(c,x-3,y-2,14,accent);}
   else{c.shadowColor=accent;c.shadowBlur=18;c.lineWidth=2;round(c,x-20,y-20,40,40,5,accent+'78',accent);}
   c.restore();
  }
 }
 c.restore();
}
