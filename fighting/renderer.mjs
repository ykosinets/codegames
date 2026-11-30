import * as THREE from './vendor/three.module.js';
import {BONES,poseFighter,actionEnvelope} from './rig.mjs';
import {drawRobotFallback} from './renderer-2d.mjs';
const robotViews=new WeakMap();
const robotColors=[0x00d9b5,0xff5200];
const up=new THREE.Vector3(0,1,0);
function roundedArmor(w,h,d,r=2){const s=new THREE.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);const g=new THREE.ExtrudeGeometry(s,{depth:d,bevelEnabled:true,bevelSegments:2,steps:1,bevelSize:.7,bevelThickness:.7,curveSegments:3});g.translate(0,0,-d/2);return g;}
function add(parent,geometry,material,x=0,y=0,z=0){const mesh=new THREE.Mesh(geometry,material);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;parent.add(mesh);return mesh;}
function material(color,metalness=.55,roughness=.34){return new THREE.MeshStandardMaterial({color,metalness,roughness});}
function glowMaterial(color,intensity=2){return new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:intensity,metalness:.15,roughness:.3});}
function bone(parent,length,width,depth,armor,dark,accent){const group=new THREE.Group();parent.add(group);add(group,new THREE.CylinderGeometry(width*.28,width*.28,length,8),dark);add(group,roundedArmor(width,length-8,depth,2),armor);for(const y of [-length/2,length/2]){const joint=add(group,new THREE.CylinderGeometry(width*.52,width*.52,depth+2,16),dark,0,y,0);joint.rotation.x=Math.PI/2;const ring=add(group,new THREE.TorusGeometry(width*.36,1.1,5,18),accent,0,y,(depth+3)/2);ring.castShadow=false;}return group;}
function setBone(group,a,b,z){const start=new THREE.Vector3(a.x,-a.y,z),finish=new THREE.Vector3(b.x,-b.y,z);group.position.copy(start).add(finish).multiplyScalar(.5);group.quaternion.setFromUnitVectors(up,finish.sub(start).normalize());}
export function buildRobot(id){
 const root=new THREE.Group(),motion=new THREE.Group();root.add(motion);
 const armor=material(id===0?0xa5bac9:0xb7b1bf,.65,.28),dark=material(0x152430,.6,.4),steel=material(0x536b7a,.8,.25),accent=glowMaterial(robotColors[id],1.8),black=material(0x07151f,.35,.3);
 const arms=[0,1].map(i=>({upper:bone(motion,BONES.upperArm,14,16,armor,dark,accent),lower:bone(motion,BONES.forearm,12,14,armor,dark,accent),hand:new THREE.Group()}));
 for(const arm of arms){motion.add(arm.hand);add(arm.hand,roundedArmor(21,18,24,5),steel);add(arm.hand,roundedArmor(15,9,2,2),accent,0,2,13);for(let f=0;f<3;f++)add(arm.hand,new THREE.BoxGeometry(3,5,2),black,-5+f*5,-5,13);}
 const legs=[0,1].map(()=>({upper:bone(motion,BONES.thigh,17,19,armor,dark,accent),lower:bone(motion,BONES.shin,13,16,steel,dark,accent),foot:new THREE.Group()}));
 for(const leg of legs){motion.add(leg.foot);add(leg.foot,roundedArmor(28,11,24,3),dark,5,0,0);add(leg.foot,new THREE.BoxGeometry(23,2,25),steel,5,-5,0);add(leg.foot,new THREE.BoxGeometry(15,2,2),accent,7,2,13);}
 const torso=new THREE.Group();motion.add(torso);
 add(torso,roundedArmor(33,45,23,5),armor);for(const z of [-13,13]){add(torso,roundedArmor(25,32,3,4),dark,0,2,z);const reactor=add(torso,new THREE.TorusGeometry(7.3,1.7,8,24),steel,0,5,z*1.16);const core=add(torso,new THREE.CircleGeometry(5.8,24),accent,0,5,z*1.2);if(z<0){reactor.rotation.y=Math.PI;core.rotation.y=Math.PI;}for(let n=0;n<3;n++)add(torso,new THREE.BoxGeometry(14,1.4,1),steel,0,-8-n*4,z*1.16);}
 for(const x of [-18,18]){add(torso,roundedArmor(9,18,29,3),steel,x,14,0);add(torso,new THREE.BoxGeometry(2,11,25),accent,x*1.13,15,0);}
 const pelvis=new THREE.Group();motion.add(pelvis);add(pelvis,roundedArmor(35,17,25,3),dark);add(pelvis,new THREE.BoxGeometry(34,3,27),accent,0,6,0);add(pelvis,roundedArmor(14,12,28,2),steel,0,-1,0);
 const head=new THREE.Group();motion.add(head);add(head,roundedArmor(29,30,25,5),armor);add(head,roundedArmor(30,10,27,2),black,0,4,0);
 for(const z of [-14,14]){add(head,new THREE.BoxGeometry(27,4,1.5),accent,0,5,z);for(let n=0;n<3;n++)add(head,new THREE.BoxGeometry(3,5,1.3),dark,-6+n*6,-8,z);}
 add(head,new THREE.BoxGeometry(1.5,4,26),accent,15.5,5,0);for(const x of [-16,16]){const ear=add(head,new THREE.CylinderGeometry(5,5,3,12),dark,x,0,0);ear.rotation.z=Math.PI/2;}
 add(head,new THREE.CylinderGeometry(2,2,11,8),steel,-8,21,0);add(head,new THREE.SphereGeometry(3,8,8),accent,-8,27,0);
 const neck=add(motion,new THREE.CylinderGeometry(5,5,13,12),steel);
 return {root,motion,arms,legs,torso,pelvis,head,neck,accent};
}
export function updateRobot(bot,pose,id,slot,attackTogether){
 const face=slot===0?1:-1,advance=attackTogether?pose.root.x*.55:pose.root.x;
 bot.root.position.set((slot===0?-64:64)+face*advance,pose.root.y,0);bot.root.rotation.y=slot===0?0:Math.PI;bot.motion.rotation.z=-pose.root.rotation;
 const arms=[pose.frontArm,pose.backArm],legs=[pose.frontLeg,pose.backLeg];
 bot.arms.forEach((arm,i)=>{const p=arms[i],z=i===0?12:-12;setBone(arm.upper,p[0],p[1],z);setBone(arm.lower,p[1],p[2],z);arm.hand.position.set(p[2].x,-p[2].y,z);arm.hand.rotation.z=-Math.atan2(p[2].y-p[1].y,p[2].x-p[1].x);});
 bot.legs.forEach((leg,i)=>{const p=legs[i],z=i===0?8:-8;setBone(leg.upper,p[0],p[1],z);setBone(leg.lower,p[1],p[2],z);leg.foot.position.set(p[2].x,-p[2].y-2,z);leg.foot.rotation.z=-(Math.atan2(p[2].y-p[1].y,p[2].x-p[1].x)-Math.PI/2)*.3;});
 const lean=Math.atan2(pose.shoulder.x-pose.hip.x,pose.hip.y-pose.shoulder.y);bot.torso.position.set((pose.hip.x+pose.shoulder.x)/2,-(pose.hip.y+pose.shoulder.y)/2,0);bot.torso.rotation.z=-lean;bot.pelvis.position.set(pose.hip.x,-pose.hip.y,0);bot.head.position.set(pose.head.x,-pose.head.y,0);bot.head.rotation.z=-lean*.35;bot.neck.position.set(pose.shoulder.x,-pose.shoulder.y+8,0);
}
function textureLabel(){const c=document.createElement('canvas');c.width=1024;c.height=512;const x=c.getContext('2d');x.fillStyle='#21313f';x.fillRect(0,0,1024,512);x.strokeStyle='#344c5d';x.lineWidth=2;for(let i=0;i<1024;i+=64){x.beginPath();x.moveTo(i,0);x.lineTo(i,512);x.stroke();}for(let i=0;i<512;i+=64){x.beginPath();x.moveTo(0,i);x.lineTo(1024,i);x.stroke();}x.strokeStyle='#7f9eab';x.lineWidth=4;x.strokeRect(25,25,974,462);x.strokeStyle='#597687';x.lineWidth=3;x.beginPath();x.ellipse(512,256,230,170,0,0,Math.PI*2);x.stroke();x.fillStyle='#aac8cb';x.textAlign='center';x.font='900 68px sans-serif';x.fillText('CODEFIGHT',512,260);x.font='22px monospace';x.fillStyle='#6e939e';x.fillText('ROBOT COMBAT LEAGUE',512,300);const texture=new THREE.CanvasTexture(c);texture.colorSpace=THREE.SRGBColorSpace;return texture;}
function createView(ctx){
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:false,powerPreference:'high-performance',preserveDrawingBuffer:false});renderer.setPixelRatio(Math.min(devicePixelRatio||1,1.6));renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFSoftShadowMap;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.15;renderer.outputColorSpace=THREE.SRGBColorSpace;
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x090e18);scene.fog=new THREE.Fog(0x090e18,450,950);const camera=new THREE.PerspectiveCamera(38,1,1,1200);camera.position.set(115,145,365);camera.lookAt(0,84,0);
 scene.add(new THREE.HemisphereLight(0xd8f2ff,0x182129,2.1));const key=new THREE.DirectionalLight(0xffffff,3.5);key.position.set(-100,310,190);key.castShadow=true;key.shadow.mapSize.set(1024,1024);Object.assign(key.shadow.camera,{left:-240,right:240,top:240,bottom:-170,near:1,far:700});key.shadow.bias=-.0008;scene.add(key);
 for(const [color,x] of [[0x55efcf,-210],[0xff925e,210]]){const l=new THREE.PointLight(color,9000,550,2);l.position.set(x,100,-60);scene.add(l);}
 const floorMat=material(0x17232e,.3,.65);add(scene,new THREE.BoxGeometry(400,12,250),floorMat,0,-11,0);const mat=new THREE.MeshStandardMaterial({map:textureLabel(),roughness:.6,metalness:.25});const canvas=add(scene,new THREE.PlaneGeometry(390,240),mat,0,-4.9,0);canvas.rotation.x=-Math.PI/2;canvas.receiveShadow=true;canvas.castShadow=false;
 const edgeDark=material(0x0c1722,.7,.3),rail=material(0x8495a3,.7,.3);
 for(const x of [-193,193])for(const z of [-117,117]){add(scene,new THREE.CylinderGeometry(5,7,90,12),edgeDark,x,30,z);add(scene,roundedArmor(17,49,17,4),material(x<0?0x245c54:0x794430,.4,.4),x,26,z);}
 for(const y of [22,45,68])for(const z of [-117,117]){const rope=add(scene,new THREE.CylinderGeometry(1.15,1.15,386,10),rail,0,y,z);rope.rotation.z=Math.PI/2;}
 for(const y of [22,45,68])for(const x of [-193,193]){const rope=add(scene,new THREE.CylinderGeometry(1.15,1.15,234,10),rail,x,y,0);rope.rotation.x=Math.PI/2;}
 for(const x of [-195,195]){const strip=add(scene,new THREE.BoxGeometry(3,2,245),glowMaterial(x<0?0x38dabc:0xef864e,1.5),x,-3,0);strip.castShadow=false;}
 // Industrial spectators: server towers and indicator lights, no human figures.
 for(let i=0;i<20;i++){const x=-410+i*43,z=-230-(i%3)*28,height=20+(i*17)%65;add(scene,new THREE.BoxGeometry(27,height,25),edgeDark,x,height/2-12,z);for(let j=0;j<3;j++)add(scene,new THREE.BoxGeometry(17,1.6,1),glowMaterial(i%2?0xff914d:0x68dccd,.8),x,height*.5-j*7,z+13);}
 const arch=new THREE.Mesh(new THREE.TorusGeometry(145,2,8,80,Math.PI),glowMaterial(0x2d6676,1));arch.position.set(0,20,-230);scene.add(arch);
 const robots=[buildRobot(0),buildRobot(1)];robots.forEach(r=>scene.add(r.root));
 const sparks=Array.from({length:28},(_,i)=>{const p=add(scene,new THREE.SphereGeometry(i%3?1.5:2.3,5,5),new THREE.MeshBasicMaterial({color:i%3?0xffb365:0xfff0bc}));p.visible=false;return p;});
 ctx.canvas.dataset.robotRenderer='webgl';return {renderer,scene,camera,robots,sparks,width:0,height:0};
}
function pointOnScreen(v,view,w,h){const p=v.clone().project(view.camera);return {x:(p.x*.5+.5)*w,y:(-.5*p.y+.5)*h};}
export function drawFight(ctx,g,{width:w,height:h,phase=1,idleTime=0}){
 let view=robotViews.get(ctx);if(view===undefined){try{view=createView(ctx);}catch{view=null;ctx.canvas.dataset.robotRenderer='canvas';}robotViews.set(ctx,view);}
 if(!view){drawRobotFallback(ctx,g,{width:w,height:h,phase,idleTime});return;}
 const {renderer,scene,camera,robots,sparks}=view;
 if(view.width!==w||view.height!==h){view.width=w;view.height=h;renderer.setSize(w,h,false);camera.aspect=w/h;camera.fov=w/h<1.4?45:38;camera.updateProjectionMatrix();}
 const amount=actionEnvelope(phase),both=g.players.every(p=>['punch','kick'].includes(p.lastAction));
 for(const p of g.players){const hit=g.effects.some(e=>['attack','counter'].includes(e.type)&&e.target===p.id&&e.damage>0),pose=poseFighter(p.lastAction||'ready',phase,{hurt:hit?amount:0,knockedOut:!p.hp,idle:idleTime});updateRobot(robots[p.id],pose,p.id,g.swapped?1-p.id:p.id,both);robots[p.id].accent.emissiveIntensity=p.lastAction==='rest'?2+amount*2:1.8;}
 scene.updateMatrixWorld(true);
 const impact=g.effects.find(e=>e.type==='attack'&&e.damage>0),burst=impact&&amount>.05;
 for(let i=0;i<sparks.length;i++){const p=sparks[i];p.visible=!!burst;if(!burst)continue;const center=robots[impact.target].root.position,angle=i*2.399;const spread=(9+(i%5)*5)*amount;p.position.set(center.x+Math.cos(angle)*spread,110+Math.sin(angle)*spread,16+(i%4)*4*amount);}
 renderer.render(scene,camera);ctx.drawImage(renderer.domElement,0,0,w,h);
 const cssColors=['#73f6d1','#ff9b67'];ctx.textAlign='center';ctx.font='600 11px system-ui, sans-serif';ctx.fillStyle='#8fa5ba';ctx.fillText('ROBOT COMBAT LEAGUE  /  TURN '+String(g.tick).padStart(3,'0'),w/2,25);
 for(const p of g.players){const bot=robots[p.id],position=pointOnScreen(new THREE.Vector3(bot.root.position.x,193,bot.root.position.z),view,w,h);const x=Math.max(55,Math.min(w-55,position.x));ctx.fillStyle='#08121ddd';ctx.fillRect(x-52,38,104,24);ctx.font='bold 12px sans-serif';ctx.fillStyle=cssColors[p.id];ctx.fillText(g.names[p.id].slice(0,14),x,54);
  const hit=g.effects.find(e=>['attack','counter'].includes(e.type)&&e.target===p.id&&e.damage>0),heal=g.effects.find(e=>e.type==='heal'&&e.id===p.id&&e.amount>0);if(amount>.03&&(hit||heal)){const q=pointOnScreen(new THREE.Vector3(bot.root.position.x+(p.id===0?-38:38),148,35),view,w,h);ctx.font='900 18px sans-serif';ctx.fillStyle=hit?(hit.critical?'#ffe6a5':'#fff3df'):'#99ffc4';ctx.fillText(hit?(hit.critical?'CRIT ':'−')+hit.damage:'+'+heal.amount+' HP',Math.max(40,Math.min(w-40,q.x)),q.y-amount*12);}
 }
 ctx.textAlign='left';
}
