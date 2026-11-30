// This program runs inside a separate, restricted container for one participant.
import vm from 'node:vm';
import readline from 'node:readline';
let context;
const input=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
function respond(value){process.stdout.write(JSON.stringify(value)+'\n');}
for await(const line of input){
 try{
  if(Buffer.byteLength(line)>16*1024*1024)throw new Error('Observation exceeds 16 MB');
  const message=JSON.parse(line);
  if(message.type==='init'){
   if(typeof message.source!=='string'||Buffer.byteLength(message.source)>60000)throw new Error('Invalid source');
   context=vm.createContext(Object.create(null),{codeGeneration:{strings:false,wasm:false},microtaskMode:'afterEvaluate'});
   const bootstrap=`'use strict';let memory={};let seed=${message.seed>>>0};Math.random=()=>{seed+=0x6D2B79F5;let t=Math.imul(seed^seed>>>15,1|seed);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};\nlet strategy=(function(){\n${message.source}\n;return typeof strategy==='function'?strategy:null;})();\n;if(typeof strategy!=='function')throw new Error('Define function strategy(state)');`;
   vm.runInContext(bootstrap,context,{timeout:100});respond({ok:true});
  }else if(message.type==='tick'&&context){
   // JSON is the only value crossing into the context. No host objects are exposed.
   const state=JSON.stringify(message.state);
   const expression=`(()=>{const memoryJSON=JSON.stringify(memory);if(memoryJSON.length>30000)throw new Error('Memory exceeds 30 KB');const memoryBefore=JSON.parse(memoryJSON);const action=strategy({...JSON.parse(${JSON.stringify(state)}),memory});if(action?.then)throw new Error('Return a synchronous action');const result=JSON.stringify({action,memoryBefore});if(result.length>64000)throw new Error('Response exceeds 64 KB');return result;})()`;
   const result=JSON.parse(vm.runInContext(expression,context,{timeout:100}));
   respond({ok:true,...result});
  }else throw new Error('Initialize the bot first');
 }catch(error){respond({ok:false,error:String(error.message).slice(0,500)});}
}
