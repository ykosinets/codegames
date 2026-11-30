import assert from 'node:assert/strict';
import {BONES,poseFighter} from './rig.mjs';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
let poses=0;
for(const action of ['ready','punch','kick','block','dodge','rest'])for(let step=0;step<=100;step++)for(const hurt of [0,.5,1])for(const knockedOut of [false,true]){
 const p=poseFighter(action,step/100,{hurt,knockedOut,idle:.7});
 for(const [limb,a,b] of [[p.frontArm,BONES.upperArm,BONES.forearm],[p.backArm,BONES.upperArm,BONES.forearm],[p.frontLeg,BONES.thigh,BONES.shin],[p.backLeg,BONES.thigh,BONES.shin]]){
  assert.ok(Math.abs(distance(limb[0],limb[1])-a)<1e-10,action+' first bone stretched');assert.ok(Math.abs(distance(limb[1],limb[2])-b)<1e-10,action+' second bone stretched');assert.ok(limb.every(point=>Number.isFinite(point.x)&&Number.isFinite(point.y)));
 }
 assert.ok(Math.abs(distance(p.hip,p.shoulder)-BONES.spine)<1e-10);poses++;
}
console.log('PASS: '+poses+' poses; fixed upper arms, forearms, thighs, shins and spine for every action, hit reaction and knockout.');
