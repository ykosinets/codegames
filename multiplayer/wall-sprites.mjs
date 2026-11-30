const CELL=48;
const atlases=new Map();
// Diagonals matter only when both adjoining cardinal neighbors are walls.
function normalizeMask(mask){
 let result=mask&15;
 for(const [diagonal,sides]of [[16,9],[32,3],[64,6],[128,12]]){
  if((mask&sides)===sides&&(mask&diagonal))result|=diagonal;
 }
 return result;
}
const variants=Array.from({length:256},(_,i)=>i).filter(mask=>normalizeMask(mask)===mask);
const spriteIndex=new Map(variants.map((mask,i)=>[mask,i]));
export function wallMask(map,x,y){
 const wall=(dx,dy)=>map[y+dy]?.[x+dx]==='wall';
 return normalizeMask((wall(0,-1)?1:0)|(wall(1,0)?2:0)|(wall(0,1)?4:0)|(wall(-1,0)?8:0)|
  (wall(-1,-1)?16:0)|(wall(1,-1)?32:0)|(wall(1,1)?64:0)|(wall(-1,1)?128:0));
}
export function wallSpriteCells(mask){
 const cells=new Set(['1,1']);
 if(mask&1)cells.add('1,0');
 if(mask&2)cells.add('2,1');
 if(mask&4)cells.add('1,2');
 if(mask&8)cells.add('0,1');
 if(mask&16)cells.add('0,0');
 if(mask&32)cells.add('2,0');
 if(mask&64)cells.add('2,2');
 if(mask&128)cells.add('0,2');
 return cells;
}
function paintSprite(c,mask,style){
 const paper=style==='watercolor',future=style==='future';
 const edges=[0,9,39,48],cells=wallSpriteCells(mask);
 const top=future?'#ecf4f4':paper?'#a6aa87':'#586b7e';
 const bottom=future?'#a6bfcd':paper?'#68745a':'#2a3c50';
 const gradient=c.createLinearGradient(0,0,48,48);
 gradient.addColorStop(0,top);gradient.addColorStop(1,bottom);
 c.beginPath();
 for(const cell of cells){
  const [x,y]=cell.split(',').map(Number);
  c.rect(edges[x],edges[y],edges[x+1]-edges[x],edges[y+1]-edges[y]);
 }
 c.fillStyle=gradient;c.fill();
 // Draw exposed edges only. Shared tile boundaries have no seam.
 c.beginPath();
 for(const cell of cells){
  const [x,y]=cell.split(',').map(Number),left=edges[x],right=edges[x+1],up=edges[y],down=edges[y+1];
  if(!cells.has(x+','+(y-1))&&!(y===0&&(mask&1))){c.moveTo(left,up);c.lineTo(right,up);}
  if(!cells.has((x+1)+','+y)&&!(x===2&&(mask&2))){c.moveTo(right,up);c.lineTo(right,down);}
  if(!cells.has(x+','+(y+1))&&!(y===2&&(mask&4))){c.moveTo(right,down);c.lineTo(left,down);}
  if(!cells.has((x-1)+','+y)&&!(x===0&&(mask&8))){c.moveTo(left,down);c.lineTo(left,up);}
 }
 c.lineWidth=paper?2:1.5;c.lineJoin='round';
 c.strokeStyle=future?'#7d9cafa0':paper?'#35452c':'#172b3f';
 c.shadowColor=future?'#3b617055':'#10231f55';c.shadowBlur=2;c.shadowOffsetY=3;c.stroke();
 c.shadowBlur=0;c.shadowOffsetY=0;c.stroke();
 if(paper){
  for(let k=0;k<18;k++){
   const x=12+(k*17%24),y=12+(k*13%24);
   c.strokeStyle=k%2?'#2d432933':'#e2dcb33f';c.lineWidth=.8;
   c.beginPath();c.moveTo(x,y);c.lineTo(x+4,y-3);c.stroke();
  }
  c.fillStyle='#637e4466';c.beginPath();c.ellipse(22,34,11,3,-.2,0,7);c.fill();
 }else{
  c.strokeStyle=future?'#f8ffffb0':'#b9d4e329';c.lineWidth=1;
  c.beginPath();c.moveTo(12,34);c.lineTo(12,12);c.lineTo(34,12);c.stroke();
  c.fillStyle=future?'#839fac55':'#94b8c955';c.fillRect(22,23,8,2);
 }
}
export function drawWallSprite(c,x,y,mask,style='classic'){
 let atlas=atlases.get(style);
 if(!atlas){
  atlas=document.createElement('canvas');atlas.width=CELL*8;atlas.height=CELL*Math.ceil(variants.length/8);
  const ctx=atlas.getContext('2d');
  for(let index=0;index<variants.length;index++){
   ctx.save();ctx.translate((index%8)*CELL,Math.floor(index/8)*CELL);
   paintSprite(ctx,variants[index],style);ctx.restore();
  }
  atlases.set(style,atlas);
 }
 const index=spriteIndex.get(normalizeMask(mask));
 c.drawImage(atlas,(index%8)*CELL,Math.floor(index/8)*CELL,CELL,CELL,x,y,CELL,CELL);
}
