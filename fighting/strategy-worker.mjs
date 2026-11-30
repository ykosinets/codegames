let strategy,memory={};
self.onmessage=({data})=>{try{
 if(data.type==='init'){
  let seed=data.seed>>>0;Math.random=()=>{seed+=0x6D2B79F5;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};
  strategy=new Function('"use strict";\n'+data.source+'\n;return typeof strategy === "function" ? strategy : null;')();if(typeof strategy!=='function')throw new Error('Define function strategy(state)');memory={};self.postMessage({ok:true});
 }else{
  let memoryBefore;try{const json=JSON.stringify(memory);memoryBefore=json.length<=30000?JSON.parse(json):{note:'Memory exceeds inspector limit'};}catch{memoryBefore={note:'Memory cannot be serialized'};}
  const action=strategy({...data.state,memory});if(action&&typeof action.then==='function')throw new Error('Return an action synchronously');if(!['punch','kick','block','dodge','rest'].includes(action?.type))throw new Error('Choose punch, kick, block, dodge or rest');self.postMessage({ok:true,action:{type:action.type},memoryBefore});
 }
}catch(e){self.postMessage({ok:false,error:String(e.message||e)});}};
