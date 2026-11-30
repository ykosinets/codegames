let strategy,memory={};
self.onmessage=({data})=>{try{
 if(data.type==='init'){
  let seed=data.seed>>>0;Math.random=()=>{seed+=0x6D2B79F5;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};
  strategy=new Function('"use strict";\n'+data.source+'\n;return typeof strategy === "function" ? strategy : null;')();if(typeof strategy!=='function')throw new Error('Define function strategy(state)');memory={};self.postMessage({ok:true});
 }else{
  const json=JSON.stringify(memory);if(json.length>30000)throw new Error('Memory exceeds 30 KB');const memoryBefore=JSON.parse(json);
  const action=strategy({...data.state,memory});if(action&&typeof action.then==='function')throw new Error('Return an action synchronously');
  if(!['move','turn','shoot','wait'].includes(action?.type)||action.type==='turn'&&!['north','east','south','west'].includes(action.direction))throw new Error('Choose move, shoot, wait or turn with a compass direction');
  self.postMessage({ok:true,action:action.type==='turn'?{type:'turn',direction:action.direction}:{type:action.type},memoryBefore});
 }
}catch(e){self.postMessage({ok:false,error:String(e.message||e)});}};
