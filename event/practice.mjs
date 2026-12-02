import {create,games,assess,snapshot} from '../multiplayer/engines.mjs';
import {examples} from '../tanks-three/examples.mjs';
import {drawBattle} from '../multiplayer/tanks-renderer.mjs';
const $=id=>document.getElementById(id),canvas=$('practiceArena'),ctx=canvas.getContext('2d');let frames=[],cursor=0,pool=[],epoch=0,playing=false,last=0;
try{$('strategy').value=localStorage.getItem('battle-code-team-strategy')||examples[0];}catch{$('strategy').value=examples[0];}
$('strategy').oninput=()=>{try{localStorage.setItem('battle-code-team-strategy',$('strategy').value);}catch{}};
class Bot{
 constructor(){this.worker=new Worker('/event/worker.js');this.pending=null;this.worker.onmessage=({data})=>{if(!this.pending)return;const p=this.pending;this.pending=null;clearTimeout(p.timer);data.ok?p.resolve(data):p.reject(new Error(data.error));};this.worker.onerror=()=>this.close('Worker failed');}
 request(data,timeout){return new Promise((resolve,reject)=>{if(this.closed)return reject(new Error('Strategy stopped'));const timer=setTimeout(()=>this.close('Decision exceeded 100 ms'),timeout);this.pending={resolve,reject,timer};this.worker.postMessage(data);});}
 close(message='Test stopped'){this.closed=true;this.worker.terminate();if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(new Error(message));this.pending=null;}}
}
function render(){const g=frames[cursor];if(g){drawBattle(ctx,g,{width:canvas.width,height:canvas.height,phase:1,showMuzzleFlash:!playing,hideMuzzleFlash:cursor===frames.length-1,previous:frames[cursor-1]});}$('seek').max=Math.max(0,frames.length-1);$('seek').value=cursor;$('position').textContent=cursor+' / '+Math.max(0,frames.length-1);$('previous').disabled=cursor===0;$('next').disabled=cursor===frames.length-1||!frames.length;$('play').disabled=frames.length<2;$('play').textContent=playing?'Pause replay':'Play replay';}
function close(){for(const bot of pool)bot.close();pool=[];}
async function test(){
 const token=++epoch;close();playing=false;let game;
 try{
  assess($('strategy').value);const seed=Number($('seed').value);if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw new Error('Seed must be an unsigned 32-bit integer');
  const sources=[$('strategy').value,examples[1],examples[2],examples[0]],names=['Your team','Example interceptor','Example hunter','Example raider'];
  game=create('tanks',seed,names,sources,0,undefined,undefined,undefined,false);frames=[snapshot(game)];cursor=0;render();$('names').textContent=names.join(' · ');$('test').disabled=true;$('stop').disabled=false;
  pool=sources.map(()=>new Bot());const errors=names.map(()=>null),initial=await Promise.allSettled(pool.map((b,i)=>b.request({type:'init',game:'tanks',source:sources[i],seed:seed+i*7919},5000)));initial.forEach((r,i)=>{if(r.status==='rejected')errors[i]=r.reason.message;});
  while(!game.done&&token===epoch){const outcomes=await Promise.allSettled(pool.map((b,i)=>!game.players[i].alive||errors[i]?Promise.resolve(null):b.request({type:'tick',state:games.tanks.engine.view(game,i)},100)));if(token!==epoch)return;
   const actions=outcomes.map((r,i)=>{if(r.status==='rejected'){errors[i]=r.reason.message;pool[i].close();}return errors[i]?{type:'forfeit',reason:errors[i]}:r.value?.action||{type:'wait'};});games.tanks.engine.step(game,actions);frames.push(snapshot(game));if(game.tick%8===0||game.done){cursor=frames.length-1;render();$('testResult').textContent='Simulating · turn '+game.tick;await new Promise(resolve=>setTimeout(resolve,0));}
  }
  if(token!==epoch)return;$('testResult').textContent=(errors[0]?'Your strategy failed: '+errors[0]+'\n':'')+(game.winner===null?'Draw':names[game.winner]+' wins')+' · '+game.tick+' turns. Try several seeds before submitting.';
 }catch(e){if(token===epoch)$('testResult').textContent=e.message;}finally{if(token===epoch){close();$('test').disabled=false;$('stop').disabled=true;render();}}
}
$('test').onclick=test;$('stop').onclick=()=>{epoch++;close();$('test').disabled=false;$('stop').disabled=true;$('testResult').textContent='Test stopped.';};
$('download').onclick=()=>{try{assess($('strategy').value);const url=URL.createObjectURL(new Blob([$('strategy').value],{type:'text/javascript'})),a=document.createElement('a');a.href=url;a.download='strategy.js';a.click();URL.revokeObjectURL(url);}catch(e){$('testResult').textContent=e.message;}};
$('example').onclick=()=>{if($('test').disabled)return;$('strategy').value=examples[0];$('strategy').oninput();};$('newSeed').onclick=()=>$('seed').value=crypto.getRandomValues(new Uint32Array(1))[0];
$('seek').oninput=()=>{playing=false;cursor=+$('seek').value;render();};$('previous').onclick=()=>{playing=false;cursor=Math.max(0,cursor-1);render();};$('next').onclick=()=>{playing=false;cursor=Math.min(frames.length-1,cursor+1);render();};$('play').onclick=()=>{if(cursor===frames.length-1)cursor=0;playing=!playing;last=performance.now();render();};
function animate(now){if(playing&&now-last>=400){if(cursor<frames.length-1)cursor++;else playing=false;last=now;render();}requestAnimationFrame(animate);}render();requestAnimationFrame(animate);addEventListener('pagehide',()=>{epoch++;close();});
