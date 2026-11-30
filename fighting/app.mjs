import {validateRoster,buildSchedule,standings,resultFromDuel} from './tournament.mjs';
import {drawFight} from './renderer.mjs';
import {createGame,step,view,clone,snapshot,exportReplay,importReplay,RULES,pickNames,validNames,bestOfFive,PLAYER_NAMES} from './engine.mjs';
import {analyzeStrategy} from './complexity.mjs';
import {examples,previousExamples} from './examples.mjs';
const $=id=>document.getElementById(id),colors=['#73f6d1','#ff9b67'],names=pickNames(crypto.getRandomValues(new Uint32Array(1))[0]);
const canvas=$('arena'),ctx=canvas.getContext('2d');
let game,frames=[],cursor=0,sources=[],workers=[],running=false,busy=false,timer,epoch=0,needsReset=false,readOnly=false,inspectId=0,lastFrame=0,seriesActive=false,seriesEpoch=0,seriesWorkers=[],seriesResults=[],seriesFormat='bo5';
let fightMode='tournament',tournamentActive=false,tournamentEpoch=0,tournamentPool=[],tournamentRoster=[],tournamentSnapshot=[],tournamentSchedule=[],tournamentResults=[],tournamentCancelled=false,tournamentCurrentId=null,tournamentPreview=true;
const randomSeed=()=>{let seed=crypto.getRandomValues(new Uint32Array(1))[0]%1000000;if(seed===game?.seed)seed=(seed+1)%1000000;return seed;};
let replayPlaying=false,replayTimer;
const shown=()=>frames[cursor]||game;
function saveEditor(i){const el=$('code'+i);$('lines'+i).textContent=el.value.split('\n').map((_,n)=>n+1).join('\n');try{localStorage.setItem('codefight-strategy-'+i,el.value);$('saved'+i).textContent='saved';}catch{$('saved'+i).textContent='in memory';}renderPreview(i);}
for(let i=0;i<2;i++){
 try{const saved=localStorage.getItem('codefight-strategy-'+i);$('code'+i).value=!saved||saved===previousExamples[i]?examples[i]:saved;}catch{$('code'+i).value=examples[i];}
 saveEditor(i);$('code'+i).oninput=()=>saveEditor(i);$('code'+i).onscroll=()=>{$('lines'+i).scrollTop=$('code'+i).scrollTop;};
 $('code'+i).onkeydown=e=>{if(e.key==='Tab'){e.preventDefault();e.target.setRangeText('  ',e.target.selectionStart,e.target.selectionEnd,'end');saveEditor(i);}};
}
try{const stored=JSON.parse(localStorage.getItem('codegames-player-names'));if(validNames(stored))names.splice(0,2,...stored);}catch{}
[0,1].forEach(i=>$('name'+i).value=names[i]);
function showNames(values){document.querySelectorAll('[data-player-name]').forEach(el=>el.textContent=values[+el.dataset.playerName]);}
function applyNames(values){if(!validNames(values)){setError('Use two distinct names or GitHub usernames: letters, digits, spaces or hyphens; 1–39 characters.');return;}names.splice(0,2,...values);[0,1].forEach(i=>$('name'+i).value=names[i]);try{localStorage.setItem('codegames-player-names',JSON.stringify(names));}catch{}seriesResults=[];$('seriesWinner').textContent='';$('seriesSummary').textContent='';$('seriesRows').replaceChildren();reset();}
$('applyNames').onclick=()=>applyNames([0,1].map(i=>$('name'+i).value.trim().replace(/^@/,'')));
$('randomNames').onclick=()=>applyNames(pickNames(crypto.getRandomValues(new Uint32Array(1))[0]));
document.querySelectorAll('[data-reset]').forEach(b=>b.onclick=()=>{const i=+b.dataset.reset;$('code'+i).value=examples[i];saveEditor(i);});
function terminate(pool){pool.forEach(w=>{w.cancel?.();w.terminate();});pool.length=0;}
function pause(){running=false;clearTimeout(timer);replayPlaying=false;clearTimeout(replayTimer);}
function setError(message){$('error').textContent=message;$('error').hidden=!message;}
function assess(code){return code.map(source=>{try{return {ok:true,analysis:analyzeStrategy(source)};}catch(error){return {ok:false,error:error.message,analysis:null};}});}
function renderPreview(i){const result=assess([$('code'+i).value])[0],el=$('preview'+i);el.classList.toggle('invalid',!result.ok);el.textContent=result.ok?'✦ '+(result.analysis.critChance*100).toFixed(1)+'% critical chance · score '+result.analysis.score+'\n'+result.analysis.nodes+' nodes · '+result.analysis.branches+(result.analysis.branches===1?' decision · ':' decisions · ')+result.analysis.loops+' loops':'Code check: '+result.error;}
function reset(seed=randomSeed()){
 epoch++;pause();terminate(workers);busy=false;needsReset=false;readOnly=false;setError('');sources=[0,1].map(i=>$('code'+i).value);const rated=assess(sources);game=createGame(seed,{names,analyses:rated.map(r=>r.analysis)});frames=[snapshot(game)];cursor=0;lastFrame=performance.now();update();
}
function controls(){
 $('playReplay').textContent=replayPlaying?'Ⅱ':'▶';
 $('playReplay').setAttribute('aria-label',replayPlaying?'Pause replay':'Play replay');
 $('playReplay').disabled=frames.length<2||tournamentActive||seriesActive;
 $('run').textContent=readOnly?'Recorded replay':running?'Ⅱ  Pause':game.done||needsReset?'↺  Play again':game.tick?'▶  Resume':'▶  Run fight';
 $('applyNames').disabled=seriesActive||tournamentActive||busy;$('randomNames').disabled=seriesActive||tournamentActive||busy;[0,1].forEach(i=>$('name'+i).disabled=seriesActive||busy);$('seriesFormat').disabled=seriesActive;
 $('run').disabled=seriesActive||tournamentActive||readOnly||(busy&&!running);$('step').disabled=seriesActive||tournamentActive||readOnly||busy||running||game.done;
 $('run').classList.toggle('pause',running);$('newFight').disabled=seriesActive||tournamentActive;$('restart').disabled=seriesActive||tournamentActive;$('runSeries').disabled=seriesActive||tournamentActive||busy;$('cancelSeries').hidden=!seriesActive;
 $('liveLabel').textContent=cursor<frames.length-1?'REPLAY':readOnly?'RECORDED':game.done?'FINISHED':running?'LIVE':game.tick?'PAUSED':'READY';
 $('liveLabel').classList.toggle('running',running);$('timeline').max=frames.length-1;$('timeline').value=cursor;$('timelineLabel').textContent=cursor+' / '+(frames.length-1);
 $('prevTurn').disabled=cursor===0;$('nextTurn').disabled=cursor===frames.length-1;$('replayMode').textContent=tournamentActive?'Tournament duel · roster and source are frozen':tournamentPreview&&fightMode==='tournament'?'Tournament preview · start the round robin to fight':readOnly?(game.version<3?'Legacy replay · previous combat rules':'Recorded fight · sources are not executed'):'';
 $('duelMode').disabled=seriesActive||tournamentActive||busy;$('tournamentMode').disabled=seriesActive||tournamentActive||busy;
 $('runTournament').disabled=seriesActive||tournamentActive||busy;$('addEntrant').disabled=seriesActive||tournamentActive;
 document.querySelectorAll('#entrants input,#entrants textarea,#entrants button').forEach(el=>el.disabled=seriesActive||tournamentActive);if(tournamentRoster.length<=2)document.querySelectorAll('[data-remove-entrant]').forEach(el=>el.disabled=true);
 $('cancelTournament').hidden=!tournamentActive;$('exportReplay').disabled=tournamentActive||busy;$('importReplay').disabled=tournamentActive;
 document.body.classList.toggle('tournament-active',tournamentActive);
 if(tournamentActive)$('liveLabel').textContent='TOURNAMENT';else if(tournamentPreview&&fightMode==='tournament')$('liveLabel').textContent='READY';
}
function update(){
 const g=shown();showNames(g.names);$('tick').textContent=String(g.tick).padStart(3,'0');$('seedLabel').textContent='#'+String(g.seed).padStart(6,'0');
 g.players.forEach((p,i)=>{$('hp'+i).textContent=p.hp+' HP';$('bar'+i).style.width=p.hp+'%';$('action'+i).textContent=p.lastAction||'Ready';$('damage'+i).textContent='Damage '+p.damage+' · Crits '+p.criticals;$('crit'+i).textContent=p.analysis?'✦ '+(p.analysis.critChance*100).toFixed(1)+'% crit · complexity '+p.analysis.score:'✦ Invalid source';});
 $('readyOverlay').hidden=g.tick>0||readOnly;$('resultOverlay').hidden=!g.done;
 if(g.done){$('resultTitle').textContent=g.winner===null?'Draw':g.names[g.winner]+' wins';$('resultTitle').style.color=g.winner===null?'#e8edf5':colors[g.winner];$('resultDescription').textContent=g.tick+' turns · '+g.reason+' · '+g.players.map(p=>p.hp).join(' : ')+' HP';}
 renderLog();renderInspector();controls();draw(performance.now());
}
function renderLog(){const el=$('log');el.replaceChildren();const events=frames.slice(0,cursor+1).flatMap(f=>f.events).slice(-250);$('logCount').textContent=events.length+' recent events';if(!events.length){el.textContent='›_ Your experiment’s story will appear here';return;}for(const e of events){const row=document.createElement('div');row.className='log-row';const time=document.createElement('time');time.textContent=String(e.tick).padStart(3,'0');const who=document.createElement('b');who.textContent=shown().names[e.id];who.style.color=colors[e.id];const text=document.createElement('span');text.textContent=e.text;row.append(time,who,text);el.append(row);}el.scrollTop=el.scrollHeight;}
function renderInspector(){const record=shown().decisions[inspectId];$('inspect0').classList.toggle('selected',inspectId===0);$('inspect1').classList.toggle('selected',inspectId===1);$('decisionSource').textContent=JSON.stringify(shown().players[inspectId].analysis,null,2)+'\n\n'+(sources[inspectId]||'No source recorded.');if(!record){$('decisionSummary').textContent=shown().errors?.filter(Boolean).join('\n')||'Step through a turn to inspect a decision.';$('decisionState').textContent='No decisions yet.';return;}$('decisionSummary').textContent=shown().names[inspectId]+' · '+(record.accepted?'Accepted':'Rejected')+'\n'+JSON.stringify(record.action)+'\n'+record.outcome.join('\n')+'\n'+shown().effects.filter(e=>e.type==='attack'&&e.id===inspectId).map(e=>'Crit roll '+e.critRoll.toFixed(4)+' < chance '+e.critChance.toFixed(4)+' · evade roll '+e.evasionRoll.toFixed(4)).join('\n')+(shown().errors?'\n'+shown().errors.filter(Boolean).join('\n'):'');$('decisionSummary').classList.toggle('rejected',!record.accepted);$('decisionState').textContent=JSON.stringify(record.state,null,2);}
function request(w,data,timeout,id,label=names[id]){return new Promise((resolve,reject)=>{const cleanup=()=>{clearTimeout(t);w.cancel=null;w.onmessage=null;w.onerror=null;};const t=setTimeout(()=>{cleanup();w.terminate();reject(new Error(label+': time limit exceeded ('+timeout+' ms)'));},timeout);w.cancel=()=>{cleanup();reject(new Error('Cancelled'));};w.onmessage=({data})=>{cleanup();data.ok?resolve(data):reject(new Error(label+': '+data.error));};w.onerror=e=>{e.preventDefault();cleanup();reject(new Error(label+': '+e.message));};w.postMessage(data);});}
function makeWorkers(){return [0,1].map(()=>new Worker('./strategy-worker.mjs',{type:'module'}));}
async function initPool(pool,code,seed,labels=names){const rated=assess(code);return Promise.allSettled(pool.map((w,i)=>rated[i].ok?request(w,{type:'init',source:code[i],seed:seed+i*7919},2500,i,labels[i]):Promise.reject(new Error(labels[i]+': '+rated[i].error))));}
async function decisions(pool,g){return Promise.allSettled(pool.map((w,i)=>request(w,{type:'tick',state:view(g,i)},120,i,g.names[i])));}
function apply(g,results){step(g,results.map(r=>r.value.action));g.decisions.forEach((d,i)=>d.state.memory=results[i].value.memoryBefore);}
function forfeit(g,results){g.done=true;g.reason='strategy error';g.winner=results.every(r=>r.status==='rejected')?null:results[0].status==='rejected'?1:0;g.errors=results.map(r=>r.status==='rejected'?r.reason.message:null);}
async function advance(){
 if(busy||game.done||readOnly||seriesActive||tournamentActive)return;const token=epoch;busy=true;cursor=frames.length-1;controls();
 try{
  if(!workers.length){sources=[0,1].map(i=>$('code'+i).value);const rated=assess(sources);game.players.forEach((p,i)=>p.analysis=rated[i].analysis);frames[0]=snapshot(game);workers=makeWorkers();const initialized=await initPool(workers,sources,game.seed);if(token!==epoch)return;const error=initialized.find(r=>r.status==='rejected');if(error)throw error.reason;}
  const results=await decisions(workers,game);if(token!==epoch)return;const error=results.find(r=>r.status==='rejected');if(error)throw error.reason;
  apply(game,results);frames.push(snapshot(game));cursor=frames.length-1;lastFrame=performance.now();if(game.done){pause();terminate(workers);}
 }catch(e){if(token!==epoch)return;pause();needsReset=true;terminate(workers);setError(e.message);}
 finally{if(token===epoch){busy=false;update();if(running)timer=setTimeout(advance,+$('speed').value);}}
}
$('run').onclick=()=>{if(running){pause();controls();return;}if(game.done||needsReset)reset();cursor=frames.length-1;running=true;controls();if(!busy)advance();};
$('step').onclick=()=>{if(needsReset)reset(game.seed);advance();};$('restart').onclick=()=>reset(game.seed);$('newFight').onclick=()=>reset(randomSeed());
function seek(value){pause();cursor=Math.max(0,Math.min(frames.length-1,+value));update();}
$('playReplay').onclick=()=>{
 if(replayPlaying){pause();controls();return;}
 pause();
 if(cursor===frames.length-1)cursor=0;
 replayPlaying=true;
 function playFrame(){
  if(!replayPlaying)return;
  lastFrame=performance.now();
  update();
  replayTimer=setTimeout(()=>{
   if(cursor>=frames.length-1){pause();update();return;}
   cursor++;playFrame();
  },+$('speed').value);
 }
 playFrame();
};
function replayRow(row,replay,disabled){
 if(disabled)return;
 row.classList.add('replay-row');
 row.tabIndex=0;
 row.setAttribute('aria-label','Watch '+row.textContent);
 const open=()=>{loadReplay(replay);$('arena').scrollIntoView({block:'center',behavior:'smooth'});};
 row.onclick=event=>{if(!event.target.closest('button,a,input'))open();};
 row.onkeydown=event=>{if(event.target===row&&(event.key==='Enter'||event.key===' ')){event.preventDefault();open();}};
}
$('timeline').oninput=e=>seek(e.target.value);$('prevTurn').onclick=()=>seek(cursor-1);$('nextTurn').onclick=()=>seek(cursor+1);$('liveTurn').onclick=()=>seek(frames.length-1);
$('inspect0').onclick=()=>{inspectId=0;renderInspector();};$('inspect1').onclick=()=>{inspectId=1;renderInspector();};
$('clearLog').onclick=()=>{$('log').replaceChildren();};
function download(filename,data){const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=filename;a.click();$('replayMode').textContent='Replay prepared: '+filename;setTimeout(()=>URL.revokeObjectURL(url),1000);}
$('exportReplay').onclick=()=>download('codefight-'+game.seed+'.json',exportReplay(game,sources,frames));
function loadReplay(data){tournamentPreview=false;const loaded=importReplay(data);epoch++;pause();terminate(workers);busy=false;needsReset=false;readOnly=true;game=loaded.game;frames=loaded.frames;sources=loaded.sources;cursor=0;setError('');update();}
$('importReplay').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{if(seriesActive||tournamentActive)throw new Error('Wait for the active run to finish or cancel it first');if(file.size>15000000)throw new Error('Replay exceeds 15 MB');loadReplay(JSON.parse(await file.text()));}catch(error){setError('Replay: '+error.message);}finally{e.target.value='';}};
function renderSeries(){
 const stats=[0,1].map(id=>({wins:seriesResults.filter(r=>r.game.winner===id).length,damage:seriesResults.reduce((n,r)=>n+r.game.players[id].damage,0),invalid:seriesResults.reduce((n,r)=>n+r.game.players[id].invalid,0),crits:seriesResults.reduce((n,r)=>n+r.game.players[id].criticals,0)}));
 $('seriesSummary').textContent=stats.map((s,i)=>(seriesResults[0]?.game.names[i]||names[i])+': '+s.wins+' wins · '+s.damage+' damage · '+s.crits+' crits · '+s.invalid+' invalid').join('\n')+'\nDraws: '+seriesResults.filter(r=>r.game.winner===null).length;
 $('seriesRows').replaceChildren();seriesResults.forEach((r,index)=>{const tr=document.createElement('tr');const g=r.game;const values=[(index+1)+' / #'+g.seed+' / '+(g.swapped?'swapped':'normal'),(g.winner===null?'Draw':g.names[g.winner])+' · '+g.reason,g.tick,g.players.map(p=>p.damage).join('/'),g.players.map(p=>p.criticals).join('/')];for(const value of values){const td=document.createElement('td');td.textContent=value;tr.append(td);}const td=document.createElement('td');const watch=document.createElement('button');watch.textContent='Watch';watch.disabled=seriesActive;watch.onclick=()=>loadReplay(seriesResults[index].replay);const save=document.createElement('button');save.textContent='Save';save.onclick=()=>download('benchmark-'+g.seed+'-'+(g.swapped?'swapped':'normal')+'.json',r.replay);td.append(watch,save);tr.append(td);replayRow(tr,r.replay,seriesActive);$('seriesRows').append(tr);});
}
function seriesStanding(){
 if(seriesFormat!=='bo5')return;
 const standing=bestOfFive(seriesResults.map(r=>r.game));const identities=seriesResults[0]?.game.names||names;
 $('seriesWinner').textContent=standing.done?identities[standing.winner]+' wins best of 5 · '+standing.wins.join(' : '):'Best of 5 · '+identities[0]+' '+standing.wins[0]+' : '+standing.wins[1]+' '+identities[1];
}
$('seriesFormat').onchange=()=>{const paired=$('seriesFormat').value==='paired';document.querySelectorAll('.paired-setting').forEach(el=>el.hidden=!paired);$('runSeries').textContent=paired?'Run paired benchmark':'Play best of 5';$('seriesProgress').textContent=paired?'Every seed is played twice with swapped corners.':'Fresh random fight seed every round. First to 3 wins; draws are replayed.';};
$('runSeries').onclick=async()=>{
 if(seriesActive||tournamentActive||busy)return;pause();seriesActive=true;const token=++seriesEpoch;seriesResults=[];seriesFormat=$('seriesFormat').value;const code=[0,1].map(i=>$('code'+i).value),identities=[...names],start=+$('seriesSeed').value,count=+$('seriesCount').value,paired=seriesFormat==='paired',limit=paired?count*2:20,used=new Set();
 if(paired&&(!Number.isInteger(start)||start<0||start>999999)){seriesActive=false;setError('First seed must be an integer from 0 to 999999');controls();return;}
 controls();setError('');$('seriesWinner').textContent='';renderSeries();seriesStanding();
 try{
  for(let n=0;n<limit;n++){
   if(token!==seriesEpoch||(!paired&&bestOfFive(seriesResults.map(r=>r.game)).done))break;
   let seed=paired?(start+Math.floor(n/2))%1000000:randomSeed();if(!paired){while(used.has(seed))seed=(seed+1)%1000000;used.add(seed);}
   const g=createGame(seed,{swapped:n%2===1,names:identities,analyses:assess(code).map(r=>r.analysis)}),recorded=[snapshot(g)];seriesWorkers=makeWorkers();const initial=await initPool(seriesWorkers,code,g.seed);if(token!==seriesEpoch)break;
   if(initial.some(r=>r.status==='rejected'))forfeit(g,initial);
   while(!g.done&&token===seriesEpoch){const results=await decisions(seriesWorkers,g);if(token!==seriesEpoch)break;if(results.some(r=>r.status==='rejected')){forfeit(g,results);break;}apply(g,results);recorded.push(snapshot(g));if(g.tick%10===0)$('seriesProgress').textContent=(paired?'Match ':'Best of 5 · match ')+(n+1)+' · fresh seed '+g.seed+' · turn '+g.tick;}
   terminate(seriesWorkers);if(token!==seriesEpoch)break;
   const replay=exportReplay(g,code,recorded);seriesResults.push({game:g,replay});renderSeries();seriesStanding();$('seriesProgress').textContent='Completed '+(n+1)+' matches'+(paired?' · paired starts':' · unique fight seeds');
  }
 }catch(e){setError('Series: '+e.message);}
 finally{terminate(seriesWorkers);seriesActive=false;const standing=bestOfFive(seriesResults.map(r=>r.game));$('seriesProgress').textContent=(token!==seriesEpoch?'Cancelled. ':!paired&&!standing.done?'No series winner: safety limit reached. ':'Finished. ')+seriesResults.length+' matches recorded. '+(paired?'Paired seeds and corners.':'New seed each fight; draws do not count.');renderSeries();seriesStanding();controls();}
};
$('cancelSeries').onclick=()=>{seriesEpoch++;terminate(seriesWorkers);};
$('helpButton').onclick=()=>$('help').showModal();$('closeHelp').onclick=()=>$('help').close();
const tournamentExamples=[...examples,`function strategy(state) {
  // Guard: block pressure, then counter with a punch.
  if (state.self.hp < 40) return { type: 'rest' };
  return { type: state.enemy.lastAction === 'kick' ? 'block' : 'punch' };
}`];
function validTournamentNames(roster){validateRoster(roster);if(!roster.every(p=>/^[a-z0-9][a-z0-9 -]{0,38}$/i.test(p.name)))throw new Error('Names must be 1–39 characters: letters, digits, spaces or hyphens.');}
function nextTournamentName(){for(let i=0;;i++){const name=PLAYER_NAMES[i%PLAYER_NAMES.length]+(i<PLAYER_NAMES.length?'':' '+(Math.floor(i/PLAYER_NAMES.length)+1));if(!tournamentRoster.some(p=>p.name.toLowerCase()===name.toLowerCase()))return name;}}
function persistTournament(){try{localStorage.setItem('codefight-tournament-roster',JSON.stringify(tournamentRoster));}catch{}}
function initializeTournament(){
 try{const saved=JSON.parse(localStorage.getItem('codefight-tournament-roster'));validTournamentNames(saved);if(saved.every(p=>typeof p.source==='string'))tournamentRoster=saved;}catch{}
 if(!tournamentRoster.length){tournamentRoster=names.map((name,i)=>({id:crypto.randomUUID(),name,source:$('code'+i).value}));tournamentRoster.push({id:crypto.randomUUID(),name:nextTournamentName(),source:tournamentExamples[2]});}
 fightMode='tournament';
 persistTournament();renderEntrants();clearTournament();
}
function clearTournament(){tournamentSnapshot=clone(tournamentRoster);tournamentSchedule=buildSchedule(tournamentSnapshot);tournamentResults=[];tournamentCancelled=false;tournamentCurrentId=null;renderTournament();$('tournamentProgress').textContent='Ready · every pair fights once · win 1 point · draw or loss 0 points.';}
function entrantRating(source){try{const a=analyzeStrategy(source);return '✦ '+(a.critChance*100).toFixed(1)+'% critical chance · complexity '+a.score;}catch(e){return 'Invalid source · '+e.message;}}
function renderEntrants(){
 $('entrants').replaceChildren();tournamentRoster.forEach((p,i)=>{
  const card=document.createElement('article');card.className='entrant';const head=document.createElement('div');head.className='entrant-head';const name=document.createElement('input');name.value=p.name;name.maxLength=39;name.setAttribute('aria-label','Tournament player '+(i+1)+' name');name.onchange=()=>{const before=p.name;p.name=name.value.trim().replace(/^@/,'');try{validTournamentNames(tournamentRoster);}catch(e){p.name=before;name.value=before;setError(e.message);return;}persistTournament();clearTournament();if(fightMode==='tournament')previewTournament();};
  const example=document.createElement('button');example.textContent='Example';example.onclick=()=>{p.source=tournamentExamples[i%tournamentExamples.length];persistTournament();renderEntrants();clearTournament();previewTournament();};const remove=document.createElement('button');remove.textContent='Remove';remove.setAttribute('aria-label','Remove tournament player '+(i+1));remove.dataset.removeEntrant=p.id;remove.disabled=tournamentRoster.length<=2;remove.onclick=()=>{if(tournamentActive||tournamentRoster.length<=2)return;tournamentRoster.splice(i,1);persistTournament();renderEntrants();clearTournament();previewTournament();};head.append(name);
  const editor=document.createElement('textarea');editor.value=p.source;editor.spellcheck=false;editor.setAttribute('aria-label','Tournament player '+(i+1)+' JavaScript strategy');const rating=document.createElement('div');rating.className='entrant-rating';rating.textContent=entrantRating(p.source);editor.oninput=()=>{p.source=editor.value;rating.textContent=entrantRating(p.source);rating.classList.toggle('invalid',!assess([p.source])[0].ok);persistTournament();clearTournament();};editor.onkeydown=e=>{if(e.key==='Tab'){e.preventDefault();editor.setRangeText('  ',editor.selectionStart,editor.selectionEnd,'end');editor.oninput();}};const foot=document.createElement('footer');foot.className='entrant-footer';foot.append(remove,example);card.append(head,editor,rating,foot);$('entrants').append(card);
 });
}
function previewTournament(){epoch++;pause();terminate(workers);busy=false;needsReset=false;tournamentPreview=true;readOnly=true;setError('');const pair=tournamentRoster.slice(0,2);sources=pair.map(p=>p.source);game=createGame(randomSeed(),{names:pair.map(p=>p.name),analyses:assess(sources).map(r=>r.analysis)});frames=[snapshot(game)];cursor=0;lastFrame=0;update();}
function setFightMode(){
 fightMode='tournament';
 for(const id of ['duelIdentity','newFight','duelEditors','duelSeriesPanel','duelControls'])$(id).hidden=true;
 $('tournamentEditors').hidden=false;
 $('tournamentPanel').hidden=false;
 previewTournament();
}
$('addEntrant').onclick=()=>{if(tournamentActive||seriesActive)return;tournamentRoster.push({id:crypto.randomUUID(),name:nextTournamentName(),source:tournamentExamples[tournamentRoster.length%tournamentExamples.length]});persistTournament();renderEntrants();clearTournament();previewTournament();};
function renderTournament(){
 const simple=tournamentSnapshot.length===2;
 $('tournamentPanel').classList.toggle('simple-tournament',simple);
 $('standingsTitle').textContent=simple?'Fight result':'Round-robin standings';
 $('runTournament').textContent=simple?'Run fight':'Run tournament';
 $('tournamentMatches').hidden=simple;
 const stats=standings(tournamentSnapshot,tournamentSchedule,tournamentResults,{cancelled:tournamentCancelled}),byId=new Map(tournamentSnapshot.map(p=>[p.id,p])),completed=new Map(tournamentResults.map(r=>[r.matchId,r]));
 $('tournamentCount').textContent=tournamentSnapshot.length+' players · '+stats.total+(stats.total===1?' duel':' duels');$('standingsRows').replaceChildren();for(const row of stats.rows){const tr=document.createElement('tr');if(tournamentResults.length&&row.rank===1)tr.className='leader';for(const value of [row.rank,row.name,row.played,row.wins,row.draws,row.losses,row.points]){const td=document.createElement('td');td.textContent=value;tr.append(td);}$('standingsRows').append(tr);}
 if(simple&&tournamentResults.length){
  for(const row of $('standingsRows').children)replayRow(row,tournamentResults[0].replay,tournamentActive);
 }
 const winnerNames=stats.winnerIds.map(id=>byId.get(id).name);$('tournamentWinner').textContent=stats.done?(winnerNames.length===1?winnerNames[0]+' wins the tournament · '+stats.rows[0].points+' points':'Joint winners: '+winnerNames.join(', ')+' · '+stats.rows[0].points+' points each'):tournamentCancelled?'Cancelled · incomplete tournament · no champion':'';
 $('tournamentRows').replaceChildren();for(const match of tournamentSchedule){const result=completed.get(match.id),tr=document.createElement('tr');for(const value of [match.round,byId.get(match.leftId).name+' vs '+byId.get(match.rightId).name,result?(result.winnerId===null?'Draw':byId.get(result.winnerId).name+' wins')+' · '+result.game.reason:match.id===tournamentCurrentId?'In progress':'Pending']){const td=document.createElement('td');td.textContent=value;tr.append(td);}if(result)replayRow(tr,result.replay,tournamentActive);$('tournamentRows').append(tr);}
}
$('runTournament').onclick=async()=>{
 if(tournamentActive||seriesActive||busy)return;const start=+$('tournamentSeed').value;if(!Number.isInteger(start)||start<0||start>4294967295){setError('Tournament seed must be an integer from 0 to 4294967295.');return;}try{validTournamentNames(tournamentRoster);}catch(e){setError(e.message);return;}
 epoch++;pause();terminate(workers);busy=false;needsReset=false;readOnly=true;tournamentPreview=false;tournamentSnapshot=clone(tournamentRoster);tournamentSchedule=buildSchedule(tournamentSnapshot);tournamentResults=[];tournamentCancelled=false;tournamentActive=true;const token=++tournamentEpoch,byId=new Map(tournamentSnapshot.map(p=>[p.id,p]));renderTournament();setError('');controls();
 try{
  for(let i=0;i<tournamentSchedule.length;i++){
   if(token!==tournamentEpoch)break;const match=tournamentSchedule[i],pair=[byId.get(match.leftId),byId.get(match.rightId)],pairCode=pair.map(p=>p.source),pairNames=pair.map(p=>p.name),g=createGame((start+Math.imul(i,7919))>>>0,{names:pairNames,analyses:assess(pairCode).map(r=>r.analysis)}),recorded=[snapshot(g)];tournamentCurrentId=match.id;game=g;frames=recorded;sources=pairCode;cursor=0;lastFrame=0;renderTournament();update();$('tournamentProgress').textContent='Round '+match.round+' · '+pairNames.join(' vs ')+' · '+tournamentResults.length+' / '+tournamentSchedule.length+' completed';
   tournamentPool=makeWorkers();const initial=await initPool(tournamentPool,pairCode,g.seed,pairNames);if(token!==tournamentEpoch)break;if(initial.some(r=>r.status==='rejected'))forfeit(g,initial);
   while(!g.done&&token===tournamentEpoch){const outcomes=await decisions(tournamentPool,g);if(token!==tournamentEpoch)break;if(outcomes.some(r=>r.status==='rejected')){forfeit(g,outcomes);break;}apply(g,outcomes);recorded.push(snapshot(g));if(g.tick%10===0||g.done){cursor=recorded.length-1;lastFrame=performance.now();update();$('tournamentProgress').textContent='Round '+match.round+' · '+pairNames.join(' vs ')+' · turn '+g.tick+' · '+tournamentResults.length+' / '+tournamentSchedule.length+' completed';}}
   terminate(tournamentPool);if(token!==tournamentEpoch)break;const replay=exportReplay(g,pairCode,recorded);if(g.reason==='strategy error')frames=importReplay(replay).frames;tournamentResults.push({...resultFromDuel(match,g.winner),game:snapshot(g),replay});tournamentCurrentId=null;cursor=recorded.length-1;renderTournament();update();
  }
 }catch(e){tournamentCancelled=true;setError('Tournament: '+e.message);}
 finally{terminate(tournamentPool);tournamentCancelled=tournamentCancelled||token!==tournamentEpoch;tournamentActive=false;tournamentCurrentId=null;readOnly=true;tournamentPreview=false;cursor=frames.length-1;renderTournament();$('tournamentProgress').textContent=(tournamentCancelled?'Cancelled. ':tournamentResults.length===tournamentSchedule.length?'All pairs played. ':'Interrupted. ')+tournamentResults.length+' / '+tournamentSchedule.length+' duels completed · win 1 point · draw or loss 0 points.';update();}
};
$('cancelTournament').onclick=()=>{tournamentEpoch++;tournamentCancelled=true;terminate(tournamentPool);};

function draw(now){
 if(!game)return;
 const width=canvas.clientWidth,height=canvas.clientHeight,dpr=Math.min(devicePixelRatio||1,2);
 if(canvas.width!==Math.round(width*dpr)||canvas.height!==Math.round(height*dpr)){canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);}
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
 const animated=running||replayPlaying||tournamentActive;
 const phase=reduced||!animated?0.4:Math.min(1,(now-lastFrame)/Math.min(700,+$('speed').value));
 drawFight(ctx,shown(),{width,height,phase,idleTime:(running||replayPlaying)&&!reduced?now/1000:0});
}
function animate(now){draw(now);requestAnimationFrame(animate);}initializeTournament();reset();setFightMode(fightMode);requestAnimationFrame(animate);
window.addEventListener('pagehide',()=>{pause();seriesEpoch++;tournamentEpoch++;terminate(workers);terminate(seriesWorkers);terminate(tournamentPool);});

async function openScheduledReplay(){
 const path=new URLSearchParams(location.search).get('replay');
 if(!path)return;
 try{
  if(!/^\/runs\/\d{8}T\d{4}Z\/(capture|tanks|snake|fight)\/match-\d+\.json$/.test(path))throw new Error('Invalid replay URL');
  const response=await fetch(path,{cache:'no-store'});
  if(!response.ok)throw new Error('Replay unavailable');
  const text=await response.text();if(text.length>15000000)throw new Error('Replay exceeds 15 MB');
  loadReplay(JSON.parse(text));
  document.body.dataset.replay='true';
  const back=document.createElement('a');back.href='/league/';back.className='league-back';back.textContent='Back to hourly league';document.body.prepend(back);
 }catch(error){setError('Scheduled replay: '+error.message);}
}
openScheduledReplay();
