// Forward kinematics: animation rotates joints; no bone is scaled or stretched.
export const BONES=Object.freeze({upperArm:27,forearm:25,thigh:36,shin:34,spine:48});
const mix=(a,b,t)=>a+(b-a)*t;
const end=(p,length,angle)=>({x:p.x+Math.cos(angle)*length,y:p.y+Math.sin(angle)*length});
const smooth=t=>{t=Math.max(0,Math.min(1,t));return t*t*(3-2*t);};
export function actionEnvelope(phase){return phase<.32?smooth(phase/.32):phase<.46?1:1-smooth((phase-.46)/.54);}
export function poseFighter(action='ready',phase=0,{hurt=0,knockedOut=false,idle=0}={}){
 const amount=actionEnvelope(Math.max(0,Math.min(1,phase)));
 const base={lean:.025,frontArm:[.55,-1.35],backArm:[.85,-1.8],frontLeg:[1.12,1.92],backLeg:[1.65,1.95],dx:0,dy:0};
 const keys={
  punch:{lean:.16,frontArm:[-.12,-.06],backArm:[.35,-1.8],dx:30},
  kick:{lean:-.20,frontArm:[-.5,-1.7],backArm:[2.2,2.7],frontLeg:[-.36,-.08],dx:22},
  block:{lean:-.08,frontArm:[-.5,-1.65],backArm:[-.75,-1.8],dx:-4},
  dodge:{lean:-.29,frontArm:[.35,-1.65],backArm:[.95,-1.8],frontLeg:[1,2.15],backLeg:[1.15,2.25],dx:-22,dy:10},
  rest:{lean:-.04,frontArm:[1,.55],backArm:[2.05,1],dy:3}
 };
 const key=keys[action]||{},values={};
 for(const name of ['frontArm','backArm','frontLeg','backLeg'])values[name]=base[name].map((angle,i)=>mix(angle,key[name]?.[i]??angle,amount));
 const lean=mix(base.lean,key.lean??base.lean,amount)-hurt*.12;
 const hip={x:0,y:-68},shoulder={x:hip.x+Math.sin(lean)*BONES.spine,y:hip.y-Math.cos(lean)*BONES.spine};
 const limb=(origin,angles,a,b)=>{const joint=end(origin,a,angles[0]);return [origin,joint,end(joint,b,angles[1])];};
 const frontArm=limb({x:shoulder.x+9,y:shoulder.y+1},values.frontArm,BONES.upperArm,BONES.forearm),backArm=limb({x:shoulder.x-8,y:shoulder.y+2},values.backArm,BONES.upperArm,BONES.forearm);
 const frontLeg=limb({x:hip.x+8,y:hip.y},values.frontLeg,BONES.thigh,BONES.shin),backLeg=limb({x:hip.x-8,y:hip.y},values.backLeg,BONES.thigh,BONES.shin);
 return {amount,hip,shoulder,head:{x:shoulder.x+Math.sin(lean)*27,y:shoulder.y-Math.cos(lean)*27},frontArm,backArm,frontLeg,backLeg,root:{x:(key.dx??0)*amount-hurt*8,y:(key.dy??0)*amount+Math.sin(idle*2.8)*.8,rotation:knockedOut?-1.36:0},knockedOut};
}
