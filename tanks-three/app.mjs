import {COUNT,SIZE,createGame,step,view,snapshot,pickNames,exportReplay,importReplay} from './engine.mjs';
import {analyzeStrategy} from './complexity.mjs';
import {examples,previousExamples} from './examples.mjs';
import {drawBattle} from './renderer.mjs';
const $=id=>document.getElementById(id),canvas=$('arena'),ctx=canvas.getContext('2d');canvas.width=canvas.height=SIZE*48;const IDS=Array.from({length:COUNT},(_,i)=>i);
const randomSeed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
let game,frames=[],cursor=0,sources=[],workers=[],running=false,busy=false,epoch=0,timer,lastFrame=0,readOnly=false,seriesActive=false,seriesToken=0,seriesPool=[],results=[];
const names=pickNames(randomSeed());
try{const saved=JSON.parse(localStorage.getItem('battlecode-three-names'));if(Array.isArray(saved)&&saved.length===COUNT&&new Set(saved).size===COUNT&&saved.every(n=>typeof n==='string'&&n.length>0&&n.length<=39))names.splice(0,COUNT,...saved);}catch{}
const assess=source=>{try{return analyzeStrategy(source);}catch{return null;}};
function error(text=''){$('error').textContent=text;$('error').hidden=!text;}
function pause(){running=false;clearTimeout(timer);}
function stop(pool){for(const w of pool){w?.cancel?.();w?.terminate();}pool.length=0;}
function shown(){return frames[cursor]||game;}
function save(i){const source=$('code'+i).value;try{localStorage.setItem('battlecode-three-strategy-'+i,source);$('saved'+i).textContent='saved locally';}catch{$('saved'+i).textContent='in memory';}
 try{const a=analyzeStrategy(source);$('preview'+i).textContent='FIRE SPEED ×'+a.speed.toFixed(3)+' · complexity '+a.score+' · '+a.nodes+' nodes';$('preview'+i).classList.remove('invalid');}catch(e){$('preview'+i).textContent=e.message;$('preview'+i).classList.add('invalid');}}
for(let i=0;i<COUNT;i++){
 try{const saved=localStorage.getItem('battlecode-three-strategy-'+i);$('code'+i).value=!saved||saved===previousExamples[i]?examples[i]:saved;}catch{$('code'+i).value=examples[i];}
 $('name'+i).value=names[i];save(i);
 $('code'+i).oninput=()=>{save(i);if(!seriesActive)reset(game.seed);};
 $('code'+i).onkeydown=e=>{if(e.key==='Tab'){e.preventDefault();e.target.setRangeText('  ',e.target.selectionStart,e.target.selectionEnd,'end');save(i);reset(game.seed);}};
 $('name'+i).onchange=()=>{const value=$('name'+i).value.trim().replace(/^@/,'');if(!value||value.length>39||names.some((n,j)=>j!==i&&n===value)){$('name'+i).value=names[i];error('Choose three different names, up to 39 characters.');return;}names[i]=value;try{localStorage.setItem('battlecode-three-names',JSON.stringify(names));}catch{}reset(game.seed);};
}
document.querySelectorAll('[data-example]').forEach(b=>b.onclick=()=>{const i=+b.dataset.example;$('code'+i).value=examples[i];save(i);reset(game.seed);});
function reset(seed=randomSeed()){
 epoch++;pause();stop(workers);busy=false;readOnly=false;error();sources=IDS.map(i=>$('code'+i).value);game=createGame(seed,{names,analyses:sources.map(assess)});frames=[snapshot(game)];cursor=0;lastFrame=performance.now();update();
}
function controls(){
 $('run').textContent=running?'Pause':game.done?'Play again':game.tick?'Resume battle':'Run battle';
 $('run').disabled=seriesActive||readOnly||busy&&!running;$('step').disabled=seriesActive||readOnly||busy||running||game.done;
 for(const id of ['restart','newMap','runSeries'])$(id).disabled=seriesActive||busy;
 $('cancelSeries').hidden=!seriesActive;
 document.querySelectorAll('textarea,.editor-head input,[data-example]').forEach(e=>e.disabled=seriesActive);
 $('status').textContent=cursor<frames.length-1?'REPLAY':readOnly?'RECORDED':seriesActive?'SERIES':game.done?'FINISHED':running?'LIVE':game.tick?'PAUSED':'READY';
 $('timeline').max=frames.length-1;$('timeline').value=cursor;$('timelineLabel').textContent=cursor+' / '+(frames.length-1);$('prev').disabled=cursor===0;$('next').disabled=cursor===frames.length-1;
 $('importReplay').disabled=seriesActive;$('exportReplay').disabled=seriesActive||busy;
}
function update(){
 const g=shown();$('seedLabel').textContent='#'+g.seed;$('tick').textContent=String(g.tick).padStart(3,'0');
 for(let i=0;i<COUNT;i++){document.querySelectorAll('[data-name="'+i+'"]').forEach(el=>el.textContent=g.names[i]);const p=g.players[i];$('speed'+i).textContent='FIRE ×'+p.speed.toFixed(3);$('hp'+i).textContent=Array.from({length:3},(_,j)=>j<p.hp?'▰':'▱').join(' ');$('base'+i).textContent=g.bases[i].active?'HQ ONLINE':g.bases[i].hp?'HQ DISABLED':'HQ DESTROYED';$('action'+i).textContent=p.alive?(p.lastAction||'Awaiting orders'):'Eliminated · '+p.eliminationReason;document.querySelector('.score.player'+i).classList.toggle('eliminated',!p.alive);}
 $('result').hidden=!g.done;if(g.done){$('resultTitle').textContent=g.winner===null?'Stalemate':g.names[g.winner]+' wins';$('resultDetail').textContent=g.reason+' · '+g.tick+' turns';}
 $('notice').textContent=readOnly?'Recorded replay · source code is not executed.':'Moves and turns resolve first. Higher fire speed shoots first. One action per turn.';
 $('shotOrder').textContent=g.initiative?'FIRE: '+g.initiative.map(i=>g.names[i]).join(' / '):'FIRE ORDER';
 $('log').replaceChildren();for(const e of frames.slice(0,cursor+1).flatMap(f=>f.events).slice(-100)){const row=document.createElement('div'),who=document.createElement('b');who.className='who'+e.id;who.textContent=g.names[e.id];row.append(String(e.tick).padStart(3,'0')+' ',who,' · '+e.text);$('log').append(row);}$('log').scrollTop=$('log').scrollHeight;
 inspect();controls();draw(performance.now());
}
function inspect(){const g=shown(),id=+$('inspect').value,d=g.decisions[id];$('decision').textContent=d?JSON.stringify({action:d.action,accepted:d.accepted,outcome:d.outcome,state:d.state},null,2):g.errors?.filter(Boolean).join('\n')||'Step through a turn to inspect decisions.';}
$('inspect').onchange=inspect;
function request(w,data,timeout,id){return new Promise((resolve,reject)=>{
 const cleanup=()=>{clearTimeout(t);w.onmessage=null;w.onerror=null;w.cancel=null;};
 const t=setTimeout(()=>{cleanup();w.terminate();reject(new Error(names[id]+': time limit exceeded ('+timeout+' ms)'));},timeout);
 w.cancel=()=>{cleanup();reject(new Error('Cancelled'));};w.onmessage=({data})=>{cleanup();data.ok?resolve(data):reject(new Error(names[id]+': '+data.error));};w.onerror=e=>{e.preventDefault();cleanup();reject(new Error(names[id]+': '+e.message));};w.postMessage(data);
});}
const makePool=()=>IDS.map(()=>new Worker('./strategy-worker.mjs',{type:'module'}));
async function init(pool,code,g){
 const initial=await Promise.allSettled(pool.map((w,i)=>g.players[i].analysis?request(w,{type:'init',source:code[i],seed:g.seed+i*7919},2500,i):Promise.reject(new Error(names[i]+': invalid strategy source'))));
 initial.forEach((r,i)=>{if(r.status==='rejected'&&pool[i]){pool[i].failure=r.reason;pool[i].terminate();}});
}
const decisions=(pool,g)=>Promise.allSettled(IDS.map(i=>!g.players[i].alive?Promise.resolve({action:{type:'wait'},memoryBefore:{}}):pool[i]?.failure?Promise.reject(pool[i].failure):request(pool[i],{type:'tick',state:view(g,i)},120,i)));
function apply(g,outcomes,pool){
 const failures=outcomes.filter(r=>r.status==='rejected');if(failures.length)error(failures.map(r=>r.reason.message).join('\n'));
 step(g,outcomes.map(r=>r.status==='fulfilled'?r.value.action:{type:'forfeit',reason:String(r.reason.message).slice(0,500)}));g.decisions.forEach((d,i)=>d.state.memory=outcomes[i].status==='fulfilled'?outcomes[i].value.memoryBefore:{});
 g.players.forEach((p,i)=>{if(!p.alive&&pool[i]){pool[i].terminate();pool[i]=null;}});
}
async function advance(){
 if(busy||game.done||readOnly||seriesActive)return;const token=epoch;busy=true;cursor=frames.length-1;controls();
 try{
  if(!workers.length){workers=makePool();await init(workers,sources,game);if(token!==epoch)return;}
  if(!game.done){const out=await decisions(workers,game);if(token!==epoch)return;apply(game,out,workers);frames.push(snapshot(game));}
  cursor=frames.length-1;lastFrame=performance.now();if(game.done){pause();stop(workers);}
 }finally{if(token===epoch){busy=false;update();if(running)timer=setTimeout(advance,+$('pace').value);}}
}
$('run').onclick=()=>{if(running){pause();controls();return;}if(game.done)reset();cursor=frames.length-1;running=true;controls();advance();};$('step').onclick=advance;
$('newMap').onclick=()=>reset();$('restart').onclick=()=>reset(game.seed);
function seek(n){pause();cursor=Math.max(0,Math.min(frames.length-1,+n));lastFrame=0;update();}
$('timeline').oninput=e=>seek(e.target.value);$('prev').onclick=()=>seek(cursor-1);$('next').onclick=()=>seek(cursor+1);
function load(record){epoch++;pause();stop(workers);busy=false;const loaded=importReplay(record);game=loaded.game;frames=loaded.frames;sources=loaded.sources;cursor=0;readOnly=true;error();update();}
$('exportReplay').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(exportReplay(game,sources,frames))],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='battle-code-three-'+game.seed+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);$('notice').textContent='Replay exported.';};
$('importReplay').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(file.size>15000000)throw new Error('Replay exceeds 15 MB');load(JSON.parse(await file.text()));}catch(err){error('Replay: '+err.message);}finally{e.target.value='';}};
function standing(){const wins=IDS.map(i=>results.filter(r=>r.game.winner===i).length);return {wins,done:wins.some(n=>n>=3),winner:wins.findIndex(n=>n>=3)};}
function showSeries(){const s=standing();$('standing').textContent=s.wins.join(' : ')+(s.done?' · '+names[s.winner]+' wins':'');$('seriesResults').replaceChildren();results.forEach((r,i)=>{const li=document.createElement('li');li.textContent=(r.game.winner===null?'Draw':r.game.names[r.game.winner]+' wins')+' · '+r.game.reason+' · #'+r.game.seed;const button=document.createElement('button');button.textContent='Replay';button.disabled=seriesActive;button.onclick=()=>load(r.replay);li.append(button);$('seriesResults').append(li);});}
$('runSeries').onclick=async()=>{
 if(seriesActive||busy)return;epoch++;pause();stop(workers);seriesActive=true;readOnly=false;const token=++seriesToken,code=IDS.map(i=>$('code'+i).value),identities=[...names],used=new Set();results=[];error();showSeries();controls();
 try{
  for(let n=0;n<20&&!standing().done&&token===seriesToken;n++){
   let seed=randomSeed();while(used.has(seed))seed=randomSeed();used.add(seed);
   game=createGame(seed,{names:identities,analyses:code.map(assess),rotation:n%COUNT});sources=code;frames=[snapshot(game)];cursor=0;seriesPool=makePool();await init(seriesPool,code,game);if(token!==seriesToken)break;
   while(!game.done&&token===seriesToken){const out=await decisions(seriesPool,game);if(token!==seriesToken)break;apply(game,out,seriesPool);frames.push(snapshot(game));if(game.tick%8===0||game.done){cursor=frames.length-1;lastFrame=0;update();$('seriesProgress').textContent='Match '+(n+1)+' · turn '+game.tick;}}
   stop(seriesPool);if(token!==seriesToken)break;cursor=frames.length-1;results.push({game:snapshot(game),replay:exportReplay(game,code,frames)});showSeries();
  }
 }catch(e){error(e.message);}
 finally{stop(seriesPool);seriesActive=false;readOnly=true;cursor=frames.length-1;showSeries();$('seriesProgress').textContent=(token!==seriesToken?'Cancelled. ':standing().done?'Series complete. ':'Draw limit reached; no series winner. ')+results.length+' matches recorded.';update();}
};
$('cancelSeries').onclick=()=>{seriesToken++;stop(seriesPool);};
$('helpButton').onclick=()=>$('help').showModal();$('closeHelp').onclick=()=>$('help').close();
function draw(now){if(!game)return;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches,phase=readOnly||cursor<frames.length-1||reduced||!lastFrame?1:Math.min(1,(now-lastFrame)/Math.min(550,+$('pace').value));drawBattle(ctx,shown(),{phase,previous:frames[cursor-1]});}
function animate(now){draw(now);requestAnimationFrame(animate);}reset();requestAnimationFrame(animate);
addEventListener('pagehide',()=>{epoch++;seriesToken++;pause();stop(workers);stop(seriesPool);});
