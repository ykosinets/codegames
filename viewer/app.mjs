import {gameRules} from './rules.mjs';
import {drawBattle} from '../multiplayer/tanks-renderer.mjs';
import {playerColor} from '../multiplayer/common.mjs';
const $=id=>document.getElementById(id),canvas=$('arena'),ctx=canvas.getContext('2d');
document.body.classList.add('projector');document.body.dataset.view='client';document.body.dataset.kind='tanks';
let frames=[],cursor=0,playing=false,start=0,state,polling=false,loading=0,loadedSession,teamIds=[],rules={considerComplexity:false},clockOffset=0;
const pace=()=>650/Number($('speed').value),cookie='codegames_playback_speed',speeds=['0.5','1','2','4'];
try{const saved=document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1);if(speeds.includes(saved))$('speed').value=saved;}catch{}
function renderPlayers(){
 const frame=frames[cursor],done=!!frame&&cursor===frames.length-1&&!playing;
 const participants=frame?frame.players.map((p,i)=>({...p,id:teamIds[i],name:frame.names[i],colorIndex:i})):[];
 for(const team of state?.teams||[])if(!participants.some(p=>p.id===team.id))participants.push({...team,waiting:true,colorIndex:participants.length});
 $('players').replaceChildren(...participants.map(player=>{
  const card=document.createElement('div'),name=document.createElement('strong'),status=document.createElement('span'),stats=state?.teams.find(t=>t.id===player.id);
  card.className='player'+(!player.waiting&&player.alive===false?' out':'');card.style.setProperty('--player',playerColor('tanks',player.colorIndex));name.textContent=name.title=player.name;
  status.textContent=player.waiting?(frame?'Not in this round':'Waiting for next session'):player.alive===false?'Eliminated':player.hp+' HP';card.append(name,status);
  if(stats){const record=document.createElement('div');record.className='player-record';record.title=stats.wins+' W / '+stats.draws+' D / '+stats.losses+' L';record.setAttribute('aria-label',record.title);for(const [key,label]of [['wins','Wins'],['draws','Draws'],['losses','Losses']]){const dot=document.createElement('span');dot.className=key;dot.textContent=stats[key];dot.title=label+': '+stats[key];record.append(dot);}card.append(record);}
  if(done&&frame.done&&frame.winner===player.colorIndex&&!player.waiting){card.classList.add('winner');const fireworks=document.createElement('div');fireworks.className='fireworks';fireworks.setAttribute('aria-hidden','true');for(let i=0;i<3;i++)fireworks.append(document.createElement('span'));card.append(fireworks);}return card;
 }));
}
function update(){
 const frame=frames[cursor],done=!!frame&&cursor===frames.length-1&&!playing;
 $('seek').max=Math.max(0,frames.length-1);$('seek').value=cursor;$('position').textContent=cursor+' / '+Math.max(0,frames.length-1);
 for(const id of ['play','previous','next','end','replay','speed'])$(id).disabled=!frames.length;
 $('previous').disabled=!cursor;$('next').disabled=!frames.length||cursor===frames.length-1;$('end').disabled=$('next').disabled;
 $('play').textContent=playing?'Ⅱ':'▶';$('play').setAttribute('aria-label',playing?'Pause battle':'Play battle');renderPlayers();
 $('overlay').hidden=!!frame&&!done;$('overlayReplay').hidden=!done;
 $('message').textContent=frame?(frame.winner===null?'Draw':frame.names[frame.winner]+' wins'):state?.running?'Preparing battles…':state?.lastError||'Waiting for teams to fork the example repository';
 clock();
}
function seek(value){playing=false;cursor=Math.max(0,Math.min(frames.length-1,value));start=performance.now();update();}
function replay(){if(!frames.length)return;cursor=0;playing=true;start=performance.now();update();}
$('play').onclick=()=>{if(cursor===frames.length-1)return replay();playing=!playing;start=performance.now();update();};
$('previous').onclick=()=>seek(cursor-1);$('next').onclick=()=>seek(cursor+1);$('end').onclick=()=>seek(frames.length-1);$('seek').oninput=()=>seek(Number($('seek').value));$('replay').onclick=$('overlayReplay').onclick=replay;
$('speed').onchange=()=>{start=performance.now();try{document.cookie=cookie+'='+$('speed').value+'; Max-Age=31536000; Path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');}catch{}};
$('rulesButton').onclick=()=>{
 playing=false;update();const content=gameRules('tanks',{...frames[cursor],...rules,considerComplexity:state?.rules?.considerComplexity!==false&&rules.considerComplexity!==false});$('rulesTitle').textContent=content.title;$('rulesIntro').textContent=content.intro;
 $('rulesList').replaceChildren(...content.items.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));$('rulesDialog').showModal();
};
$('closeRules').onclick=()=>$('rulesDialog').close();$('rulesDialog').addEventListener('close',()=>$('rulesButton').focus());
$('rulesDialog').addEventListener('click',event=>{if(event.target!==$('rulesDialog'))return;const r=$('rulesDialog').getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$('rulesDialog').close();});
function clock(){if(!state)return;const done=!frames.length||cursor===frames.length-1&&!playing,seconds=Math.max(0,Math.ceil((state.nextRoundAt-Date.now()-clockOffset)/1000));$('eventCountdown').hidden=!done||!!state.running;$('eventCountdown').textContent=String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');}
async function loadRound(id,{autoplay=false}={}){
 const session=state?.rounds.at(-1),match=session?.matches.find(m=>m.id===id)||session?.matches.at(-1);if(!match)return;
 const request=++loading;$('battleSelect').disabled=true;
 try{const response=await fetch('/viewer/api/event/replay?'+new URLSearchParams({event:state.id,round:session.id,battle:match.id}),{cache:'no-store'}),data=await response.json();if(request!==loading)return;if(!response.ok)throw new Error(data.error||'Unable to load round');
  frames=data.frames;cursor=0;rules=data.rules||state.rules;loadedSession=session.id;teamIds=match.teamIds;playing=autoplay;start=performance.now();
  $('battleSelect').replaceChildren(...session.matches.map((m,i)=>{const option=document.createElement('option');option.value=m.id;option.textContent=String(i+1);return option;}));$('battleSelect').value=match.id;$('battleSelection').hidden=session.matches.length<2;$('battleStatus').hidden=true;update();
 }catch(e){$('battleStatus').textContent=e.message;$('battleStatus').hidden=false;}finally{if(request===loading)$('battleSelect').disabled=false;}
}
$('battleSelect').onchange=()=>loadRound($('battleSelect').value);
async function refresh(){if(polling)return;polling=true;try{
 const response=await fetch('/viewer/api/event',{cache:'no-store'}),data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to load teams');
 const changed=JSON.stringify(state?.teams)!==JSON.stringify(data.teams);state=data;clockOffset=data.serverNow-Date.now();
 const latest=data.rounds.at(-1);if(latest&&latest.id!==loadedSession)await loadRound(undefined,{autoplay:true});else if(!frames.length){rules=data.rules||rules;update();}else {if(changed)renderPlayers();clock();}
 }catch(e){$('battleStatus').textContent=e.message;$('battleStatus').hidden=false;}finally{polling=false;}}
function draw(now){
 if(frames.length&&!document.hidden){if(playing&&now-start>=pace()){if(cursor<frames.length-1)cursor++;else playing=false;start=now;update();}
  const frame=frames[cursor],dimension=Math.min(2048,frame.map.length*48);if(canvas.width!==dimension||canvas.height!==dimension)canvas.width=canvas.height=dimension;
  ctx.setTransform(1,0,0,1,0,0);drawBattle(ctx,frame,{phase:playing&&!matchMedia('(prefers-reduced-motion: reduce)').matches?Math.min(1,(now-start)/Math.min(550,pace())):1,previous:frames[cursor-1],showMuzzleFlash:!playing,hideMuzzleFlash:cursor===frames.length-1});
 }requestAnimationFrame(draw);
}
update();refresh();setInterval(refresh,3000);setInterval(clock,250);requestAnimationFrame(draw);
