import {traceSnakeCurve,curvedSegments} from './snake-curves.mjs';
import {wallMask,drawWallSprite} from './wall-sprites.mjs';
import {palette,cameraView} from './common.mjs';
import {SIZE,blastCells} from './snake-engine.mjs';
const C=48;export const renderSize=g=>Math.min(2048,g.map.length*C);
const colors=palette;
const dark=id=>'#'+colors[id].slice(1).match(/../g).map(channel=>Math.round(parseInt(channel,16)*.43).toString(16).padStart(2,'0')).join('');
let cache,cacheKey='';
const hash=(x,y,k=0)=>{let n=Math.imul(x+17,374761393)^Math.imul(y+3,668265263)^Math.imul(k+1,1274126177);return ((Math.imul(n^(n>>>13),1274126177)^(n>>>16))>>>0)/4294967296;};
function rounded(c,x,y,w,h,r,fill,stroke){c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.lineWidth=1;c.strokeStyle=stroke;c.stroke();}}
function dot(c,x,y,r,color){c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();}
function board(g){const SIZE=g.map.length;const key=g.seed+':'+g.map.length+':'+g.map.flat().join();if(cache&&key===cacheKey)return cache;const pixels=renderSize(g);if(!cache||cache.width!==pixels){cache=document.createElement('canvas');cache.width=cache.height=pixels;}const c=cache.getContext('2d');c.setTransform(pixels/(SIZE*C),0,0,pixels/(SIZE*C),0,0);
 for(let y=0;y<SIZE;y++)for(let x=0;x<SIZE;x++){
  const px=x*C,py=y*C,t=g.map[y][x];c.fillStyle=(x+y)%2?'#151f30':'#172235';c.fillRect(px,py,C,C);c.strokeStyle='#819fc008';c.strokeRect(px+.5,py+.5,C-1,C-1);
  if(t==='wall')drawWallSprite(c,px,py,wallMask(g.map,x,y));

 }cacheKey=key;return cache;}
function snake(c,p,g,phase){
 const movement=g.effects.find(e=>e.type==='move'&&e.id===p.id),ease=phase*phase*(3-2*phase),body=p.body.map((s,i)=>{const from=movement?.from[i]??s;return {x:(from.x+(s.x-from.x)*ease)*C+24,y:(from.y+(s.y-from.y)*ease)*C+24};});
 c.save();c.globalAlpha=p.alive?1:.2;const color=colors[p.id];
 c.shadowColor=p.alive?color:'#000';c.shadowBlur=p.alive?13:0;c.lineWidth=27;c.lineCap='round';c.lineJoin='round';c.strokeStyle=dark(p.id);traceSnakeCurve(c,body);c.stroke();c.shadowBlur=0;
 const segments=curvedSegments(body);
 for(let i=segments.length-1;i>=0;i--){const s=segments[i],size=i===0?33:Math.max(23,30-i*1.1),gr=c.createLinearGradient(s.x-size/2,s.y-size/2,s.x+size/2,s.y+size/2);gr.addColorStop(0,color);gr.addColorStop(.4,dark(p.id));gr.addColorStop(1,'#142d34');rounded(c,s.x-size/2,s.y-size/2,size,size,i===0?11:8,gr,color+'aa');if(i>0){rounded(c,s.x-6,s.y-3,12,6,3,color+'44');dot(c,s.x-7,s.y-7,2,'#ffffff44');}}
 if(p.alive){const h=body[0];c.save();c.translate(h.x,h.y);c.rotate(p.dir*Math.PI/2);for(const x of [-7,7]){rounded(c,x-3,-10,6,8,3,'#e9fff3');dot(c,x,-8,1.8,'#11263b');}rounded(c,-3,-17,6,3,1,color);c.restore();}
 c.restore();
}
export function drawBattle(c,g,{phase=1,focus=null}={}){const SIZE=g.map.length;
 const n=SIZE*C,view=cameraView(g,focus,{phase});c.save();c.setTransform(c.canvas.width/view.width,0,0,c.canvas.height/view.height,-view.x*c.canvas.width/view.width,-view.y*c.canvas.height/view.height);c.clearRect(0,0,n,n);c.drawImage(board(g),0,0,n,n);
 for(const b of g.bombs){const due=b.explodeAt-g.tick;if(due<=1){for(const s of blastCells(g,b)){c.fillStyle=colors[b.owner]+'16';c.fillRect(s.x*C+3,s.y*C+3,C-6,C-6);c.strokeStyle=colors[b.owner]+'44';c.lineWidth=1;c.strokeRect(s.x*C+5,s.y*C+5,C-10,C-10);}}}
 // Bodies render first; bombs on vacated tail cells stay readable above the floor.
 for(const p of g.players)snake(c,p,g,phase);
 for(const b of g.bombs){const x=b.x*C+24,y=b.y*C+24,due=b.explodeAt-g.tick;colorBomb(c,x,y,colors[b.owner],due);}
 for(const blast of g.effects.filter(e=>e.type==='blast')){
  const accent=colors[blast.owner],alpha=Math.max(0,1-phase);for(const cell of blast.cells){const x=cell.x*C+24,y=cell.y*C+24;c.save();c.globalAlpha=.3+alpha*.7;c.shadowColor=accent;c.shadowBlur=20;rounded(c,x-19,y-19,38,38,9,accent+'aa',accent);c.shadowBlur=0;rounded(c,x-10,y-10,20,20,5,accent);c.restore();for(let k=0;k<4;k++){const a=hash(cell.x,cell.y,k)*Math.PI*2,d=phase*30;dot(c,x+Math.cos(a)*d,y+Math.sin(a)*d,2,accent);}}
 }
 const vx=view.x+view.width/2,vy=view.y+view.height/2,v=c.createRadialGradient(vx,vy,view.width*.3,vx,vy,view.width*.72);v.addColorStop(0,'#050b1800');v.addColorStop(1,'#050b1860');c.fillStyle=v;c.fillRect(0,0,n,n);c.restore();
}
function colorBomb(c,x,y,color,due){
 c.save();c.translate(x,y);c.shadowColor=color;c.shadowBlur=12;dot(c,0,2,17,'#101625');c.shadowBlur=0;const gr=c.createRadialGradient(-5,-6,1,0,0,17);gr.addColorStop(0,'#57647b');gr.addColorStop(.5,'#263247');gr.addColorStop(1,'#111b2b');dot(c,0,0,15,gr);c.strokeStyle=color;c.lineWidth=2;c.beginPath();c.arc(0,0,15,0,Math.PI*2);c.stroke();rounded(c,-4,-19,8,6,2,'#8791a6');c.strokeStyle='#ffdb88';c.lineWidth=2;c.beginPath();c.moveTo(1,-19);c.quadraticCurveTo(11,-25,13,-19);c.stroke();dot(c,13,-19,2.5,'#ffe79c');c.fillStyle='#eef4ff';c.font='bold 14px ui-monospace,monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(String(Math.max(0,due)),0,1);c.restore();
}
