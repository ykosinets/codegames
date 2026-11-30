import {poseFighter,actionEnvelope} from './rig.mjs';
const palettes=[{accent:'#73f6d1',dark:'#286457',skin:'#b1c8d4',shade:'#304855',glove:'#51dbb7',shorts:'#162d37'},{accent:'#ff9b67',dark:'#8e4933',skin:'#b8becd',shade:'#393e51',glove:'#f17b49',shorts:'#30212d'}];
function path(ctx,points,fill,stroke=null,width=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
function ellipse(ctx,x,y,rx,ry,fill){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();}
function segment(ctx,a,b,width,fill,highlight){ctx.lineCap='round';ctx.lineJoin='round';ctx.strokeStyle='#0a1119';ctx.lineWidth=width+3;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();const grad=ctx.createLinearGradient(a.x-width,a.y,b.x+width,b.y);grad.addColorStop(0,fill);grad.addColorStop(.55,highlight);grad.addColorStop(1,fill);ctx.strokeStyle=grad;ctx.lineWidth=width;ctx.stroke();}
function glove(ctx,arm,palette,rear=false){const [a,b,c]=arm,angle=Math.atan2(c.y-b.y,c.x-b.x);ctx.save();ctx.translate(c.x,c.y);ctx.rotate(angle);ctx.fillStyle='#d4ddd6';ctx.fillRect(-12,-6,8,12);ellipse(ctx,2,0,12,10,rear?palette.dark:palette.glove);ellipse(ctx,5,-3,7,4,rear?'#ffffff12':'#ffffff30');ctx.strokeStyle='#12212a';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(-2,7);ctx.lineTo(7,7);ctx.stroke();ctx.restore();}
function leg(ctx,points,palette,rear){segment(ctx,points[0],points[1],15,rear?palette.shade:palette.skin,palette.skin);segment(ctx,points[1],points[2],11,palette.shade,rear?palette.shade:palette.skin);const [a,b,c]=points;ctx.save();ctx.translate(c.x,c.y);const angle=Math.atan2(c.y-b.y,c.x-b.x)-Math.PI/2;ctx.rotate(angle*.45);path(ctx,[{x:-7,y:-9},{x:6,y:-9},{x:9,y:-1},{x:18,y:2},{x:18,y:7},{x:-8,y:7}],rear?'#111c28':'#172534','#080e17',1.5);ctx.fillStyle=palette.accent;ctx.fillRect(-5,-7,10,3);ctx.fillStyle='#657486';ctx.fillRect(-7,5,25,2);ctx.restore();}
function arm(ctx,points,palette,rear){segment(ctx,points[0],points[1],12,rear?palette.shade:palette.skin,palette.skin);segment(ctx,points[1],points[2],10,palette.shade,rear?palette.shade:palette.skin);glove(ctx,points,palette,rear);}
function fighter(ctx,pose,palette){
 arm(ctx,pose.backArm,palette,true);leg(ctx,pose.backLeg,palette,true);leg(ctx,pose.frontLeg,palette,false);
 const s=pose.shoulder,h=pose.hip;
 const armor=ctx.createLinearGradient(s.x-18,s.y,h.x+18,h.y);armor.addColorStop(0,'#cad8df');armor.addColorStop(.35,'#688491');armor.addColorStop(.65,'#a6bac6');armor.addColorStop(1,'#354c5b');
 path(ctx,[{x:s.x-19,y:s.y-4},{x:s.x+19,y:s.y-4},{x:h.x+16,y:h.y-2},{x:h.x-16,y:h.y-2}],armor,'#111e2a',2);
 path(ctx,[{x:s.x-14,y:s.y+3},{x:s.x+13,y:s.y+3},{x:h.x+10,y:h.y-15},{x:h.x-10,y:h.y-15}],palette.shorts,'#1c3441',2);
 ellipse(ctx,s.x,s.y+21,8,8,'#0b1d28');ellipse(ctx,s.x,s.y+21,5,5,palette.accent);
 for(const x of [-13,13]){ellipse(ctx,s.x+x,s.y+6,2,2,'#dce9f0');ellipse(ctx,h.x+x,h.y-8,2,2,'#b6c6cf');}
 ctx.fillStyle='#182d3a';ctx.fillRect(-18,h.y-8,36,20);ctx.fillStyle=palette.accent;ctx.fillRect(-17,h.y-7,34,3);ctx.fillStyle='#78909e';ctx.fillRect(-6,h.y-4,12,11);
 segment(ctx,{x:s.x,y:s.y-4},{x:pose.head.x,y:pose.head.y+13},10,'#1a2d39','#647b8c');
 const head=pose.head;path(ctx,[{x:head.x-16,y:head.y-16},{x:head.x+10,y:head.y-19},{x:head.x+18,y:head.y-10},{x:head.x+18,y:head.y+13},{x:head.x+9,y:head.y+19},{x:head.x-13,y:head.y+16},{x:head.x-18,y:head.y+8}],armor,'#142735',2);
 ctx.fillStyle='#0b1823';ctx.fillRect(head.x-12,head.y-7,29,13);ctx.shadowColor=palette.accent;ctx.shadowBlur=8;ctx.fillStyle=palette.accent;ctx.fillRect(head.x-10,head.y-4,26,5);ctx.shadowBlur=0;ctx.fillStyle='#2c4555';for(let i=0;i<3;i++)ctx.fillRect(head.x+1+i*4,head.y+11,2,5);
 arm(ctx,pose.frontArm,palette,false);
 for(const limb of [pose.frontArm,pose.backArm,pose.frontLeg,pose.backLeg]){ellipse(ctx,limb[1].x,limb[1].y,6,6,'#1a2b38');ellipse(ctx,limb[1].x,limb[1].y,3,3,palette.accent);}
}
function star(ctx,x,y,r,color,rotation=0){ctx.save();ctx.translate(x,y);ctx.rotate(rotation);const pts=[];for(let i=0;i<16;i++){const rr=i%2?r*.35:r;pts.push({x:Math.cos(i*Math.PI/8)*rr,y:Math.sin(i*Math.PI/8)*rr});}path(ctx,pts,color);ctx.restore();}
function drawArena(ctx,w,h,scale){
 const bg=ctx.createLinearGradient(0,0,0,h);bg.addColorStop(0,'#080d17');bg.addColorStop(.65,'#152330');bg.addColorStop(1,'#0b141f');ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 // Static silhouettes and lights: deterministic scenery does not consume combat RNG.
 for(let i=0;i<34;i++){const x=((i*73+29)%997)/997*w,y=h*(.31+((i*37)%13)/180);ellipse(ctx,x,y,5*scale,6*scale,'#233344');ctx.fillStyle='#172635';ctx.fillRect(x-6*scale,y+4*scale,12*scale,14*scale);}
 for(const side of [.14,.86]){const beam=ctx.createLinearGradient(side*w,0,w*.5,h*.6);beam.addColorStop(0,'#c9ebff12');beam.addColorStop(1,'#c9ebff00');path(ctx,[{x:side*w-14,y:0},{x:side*w+14,y:0},{x:w*(side<.5?.7:.3),y:h*.82},{x:w*(side<.5?.15:.85),y:h*.82}],beam);ctx.fillStyle='#607991';ctx.fillRect(side*w-16,14,32,6);}
 const floor=ctx.createLinearGradient(0,h*.48,0,h*.95);floor.addColorStop(0,'#344957');floor.addColorStop(1,'#1b2e3d');
 path(ctx,[{x:w*.18,y:h*.49},{x:w*.82,y:h*.49},{x:w*.96,y:h*.92},{x:w*.04,y:h*.92}],floor,'#415768',2);
 ctx.save();ctx.globalAlpha=.12;ctx.strokeStyle='#8ca5b6';ctx.lineWidth=1;for(let i=1;i<8;i++){const y=h*(.49+i*.053);ctx.beginPath();ctx.moveTo(w*(.18-i*.017),y);ctx.lineTo(w*(.82+i*.017),y);ctx.stroke();}ctx.restore();
 ctx.strokeStyle='#9aabac33';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(w*.5,h*.81,95*scale,23*scale,0,0,Math.PI*2);ctx.stroke();
 ctx.save();ctx.translate(w*.5,h*.84);ctx.scale(1,.55);ctx.textAlign='center';ctx.font='900 '+Math.max(18,29*scale)+'px sans-serif';ctx.fillStyle='#b6cbce20';ctx.fillText('ROBOT LEAGUE',0,0);ctx.restore();
 for(let i=0;i<3;i++){const back=h*(.43+i*.045),front=h*(.78+i*.065);ctx.strokeStyle=['#768b9a','#475e70','#7c919e'][i];ctx.lineWidth=2.2*scale;ctx.beginPath();ctx.moveTo(w*.18,back);ctx.lineTo(w*.82,back);ctx.stroke();ctx.strokeStyle='#526e81';ctx.beginPath();ctx.moveTo(w*.18,back);ctx.lineTo(w*.04,front);ctx.moveTo(w*.82,back);ctx.lineTo(w*.96,front);ctx.stroke();}
 for(const [x,color] of [[w*.18,'#37675f'],[w*.82,'#79503d']]){ctx.fillStyle='#0c1823';ctx.fillRect(x-5*scale,h*.39,10*scale,h*.25);ctx.fillStyle=color;ctx.fillRect(x-9*scale,h*.42,18*scale,h*.15);}
}
export function drawRobotFallback(ctx,g,{width:w,height:h,phase=1,idleTime=0}){
 const scale=Math.min(w/470,h/360),floor=h*.80,amount=actionEnvelope(phase);drawArena(ctx,w,h,scale);
 const physical=id=>g.swapped?1-id:id,centers=[w/2-64*scale,w/2+64*scale];
 const incoming=id=>g.effects.find(e=>['attack','counter'].includes(e.type)&&e.target===id&&e.damage>0);
 ctx.textAlign='center';ctx.fillStyle='#a6b8c8';ctx.font='12px ui-monospace,monospace';ctx.fillText('TURN '+String(g.tick).padStart(3,'0'),w/2,29);
 ctx.fillStyle='#596e83';ctx.font='bold 11px ui-monospace,monospace';ctx.fillText('VS',w/2,h*.23);
 for(const p of g.players){
  const slot=physical(p.id),face=slot===0?1:-1,home=centers[slot],palette=palettes[p.id],hit=incoming(p.id),hurt=hit?amount:0;
  const pose=poseFighter(p.lastAction||'ready',phase,{hurt,knockedOut:p.hp===0,idle:idleTime});
  // A second attacking fighter closes the gap too: reduce the body step, never the bones.
  const bothAttacking=g.players.every(q=>['punch','kick'].includes(q.lastAction)),advance=bothAttacking?pose.root.x*.55:pose.root.x;
  ellipse(ctx,home,floor+6*scale,34*scale,8*scale,'#03090c88');
  ctx.save();ctx.translate(home+face*advance*scale,floor+pose.root.y*scale);ctx.scale(face*scale,scale);ctx.rotate(pose.root.rotation);if(!p.hp)ctx.globalAlpha=.8;fighter(ctx,pose,palette);ctx.restore();
  const nameY=Math.max(48,floor-192*scale);ctx.fillStyle='#08111bd9';ctx.fillRect(home-52*scale,nameY-14,104*scale,23);ctx.textAlign='center';ctx.fillStyle=palette.accent;ctx.font='bold '+Math.max(11,12*scale)+'px sans-serif';ctx.fillText(g.names[p.id].slice(0,14),home,nameY+1);
  ctx.fillStyle='#9aafbf';ctx.font='bold '+Math.max(10,10*scale)+'px ui-monospace';ctx.fillText((p.lastAction||'READY').toUpperCase(),home,floor+29*scale);
  if(hit&&amount>.02){const impactX=home-face*19*scale,impactY=floor-116*scale;star(ctx,impactX,impactY,(hit.critical?21:12)*scale*amount,hit.critical?'#ffe3a4ee':'#effaffbb',phase*.8);ctx.fillStyle=hit.critical?'#ffe1a0':'#f5faff';ctx.font='bold '+Math.max(15,19*scale)+'px sans-serif';ctx.fillText((hit.critical?'CRIT ':'−')+hit.damage,home-face*65*scale,floor-155*scale-14*amount);}
  const heal=g.effects.find(e=>e.type==='heal'&&e.id===p.id&&e.amount>0);if(heal&&amount>.02){ctx.fillStyle='#9ff2b5';ctx.font='bold '+Math.max(12,14*scale)+'px sans-serif';ctx.fillText('+'+heal.amount+' HP',home-face*50*scale,floor-103*scale-10*amount);for(let i=0;i<3;i++){const px=home-face*(31+i*9)*scale,py=floor-(83+i*18+amount*12)*scale;ctx.fillRect(px-3,py-1,6,2);ctx.fillRect(px-1,py-3,2,6);}}
  if(p.lastAction==='block'&&amount>.05){ctx.strokeStyle='#afd4f777';ctx.lineWidth=2;ctx.beginPath();ctx.arc(home+face*29*scale,floor-126*scale,22*scale,face===1?-1.3:Math.PI-1.3,face===1?1.3:Math.PI+1.3);ctx.stroke();}
  const evaded=g.effects.some(e=>e.type==='attack'&&e.target===p.id&&e.evaded);if(evaded&&amount>.02){ctx.fillStyle='#bad9fa';ctx.font='bold 11px ui-monospace';ctx.fillText('EVADED',home-face*44*scale,floor-150*scale);}
 }
 // Foreground ropes and padded posts frame the feet rather than obscuring faces.
 for(let i=1;i<3;i++){const y=h*(.78+i*.065);ctx.strokeStyle=i===1?'#7894a4':'#3c586d';ctx.lineWidth=2.5*scale;ctx.beginPath();ctx.moveTo(w*.04,y);ctx.lineTo(w*.96,y);ctx.stroke();}
 for(const [x,id] of [[w*.04,0],[w*.96,1]]){ctx.fillStyle='#0b1520';ctx.fillRect(x-5*scale,h*.69,10*scale,h*.27);ctx.fillStyle=palettes[id].dark;ctx.fillRect(x-9*scale,h*.76,18*scale,h*.16);ctx.fillStyle=palettes[id].accent+'66';ctx.fillRect(x-7*scale,h*.77,3*scale,h*.13);}
 const vignette=ctx.createRadialGradient(w/2,h*.57,Math.min(w,h)*.15,w/2,h*.5,Math.max(w,h)*.65);vignette.addColorStop(0,'#00000000');vignette.addColorStop(1,'#03071099');ctx.fillStyle=vignette;ctx.fillRect(0,0,w,h);ctx.textAlign='left';
}
