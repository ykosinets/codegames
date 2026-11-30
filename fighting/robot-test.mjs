import assert from 'node:assert/strict';
import {BONES,poseFighter} from './rig.mjs';
import {buildRobot,updateRobot} from './renderer.mjs';
const bots=[buildRobot(0),buildRobot(1)];let samples=0;
for(const bot of bots)for(const action of ['ready','punch','kick','block','dodge','rest'])for(let phase=0;phase<=100;phase++)for(const slot of [0,1]){
 const pose=poseFighter(action,phase/100,{hurt:.5,knockedOut:phase%2===0});updateRobot(bot,pose,0,slot,true);
 for(const part of [...bot.arms,...bot.legs])for(const group of [part.upper,part.lower]){assert.equal(group.scale.x,1);assert.equal(group.scale.y,1);assert.equal(group.scale.z,1);assert.ok(Math.abs(group.quaternion.length()-1)<1e-10);}
 for(const arm of bot.arms){assert.equal(arm.upper.children[0].geometry.parameters.height,BONES.upperArm);assert.equal(arm.lower.children[0].geometry.parameters.height,BONES.forearm);}
 for(const leg of bot.legs){assert.equal(leg.upper.children[0].geometry.parameters.height,BONES.thigh);assert.equal(leg.lower.children[0].geometry.parameters.height,BONES.shin);}
 samples++;
}
console.log('PASS: '+samples+' 3D robot poses; constant mesh lengths, unit scale and normalized joint rotations in both corners.');
