import {RoundQueue} from './round-queue.mjs';
import {gameRules} from './rules.mjs';
import {drawBattle} from '../multiplayer/tanks-renderer.mjs';
import {playerColor} from '../multiplayer/common.mjs';
const $=id=>document.getElementById(id),canvas=$('arena'),ctx=canvas.getContext('2d');
document.body.classList.add('projector');document.body.dataset.view='client';document.body.dataset.kind='tanks';
let frames=[],cursor=0,playing=false,start=0,state,polling=false,loading=0,activeBattle,teamIds=[],rules={considerComplexity:false},clockOffset=0;
const queue=new RoundQueue();let intro=null,introElapsed=0,finishAt=0,advance=false,manual=false,replayLoading=false;
const pace=()=>650/Number($('speed').value),cookie='codegames_playback_speed',speeds=['0.5','1','2','4'];
try{const saved=document.cookie.split(';').map(s=>s.trim()).find(s=>s.startsWith(cookie+'='))?.slice(cookie.length+1);if(speeds.includes(saved))$('speed').value=saved;}catch{}
function renderPlayers(){
 const frame=frames[cursor],done=!!frame&&cursor===frames.length-1&&!playing&&!intro;
 const participants=frame?frame.players.map((p,i)=>({...p,id:teamIds[i],name:frame.names[i],colorIndex:i})):[];
 for(const team of state?.teams||[])if(!participants.some(p=>p.id===team.id))participants.push({...team,waiting:true,colorIndex:participants.length});
 $('players').replaceChildren(...participants.map(player=>{
  const card=document.createElement('div'),name=document.createElement('strong'),status=document.createElement('span'),stats=state?.teams.find(t=>t.id===player.id);
  card.className='player'+(!player.waiting&&player.alive===false?' out':'');card.style.setProperty('--player',playerColor('tanks',player.colorIndex));name.textContent=name.title=player.name;
  status.textContent=player.waiting?(frame?'Not in this battle':'Waiting for next round'):player.alive===false?'Eliminated':player.hp+' HP';card.append(name,status);
  if(stats){const record=document.createElement('div');record.className='player-record';record.title=stats.wins+' W / '+stats.draws+' D / '+stats.losses+' L';record.setAttribute('aria-label',record.title);for(const [key,label]of [['wins','Wins'],['draws','Draws'],['losses','Losses']]){const dot=document.createElement('span');dot.className=key;dot.textContent=stats[key];dot.title=label+': '+stats[key];record.append(dot);}card.append(record);}
  if(done&&frame.done&&frame.winner===player.colorIndex&&!player.waiting){card.classList.add('winner');const fireworks=document.createElement('div');fireworks.className='fireworks';fireworks.setAttribute('aria-hidden','true');for(let i=0;i<3;i++)fireworks.append(document.createElement('span'));card.append(fireworks);}return card;
 }));
}
function update(){
 const frame=frames[cursor],done=!!frame&&cursor===frames.length-1&&!playing&&!intro;
 $('seek').max=Math.max(0,frames.length-1);$('seek').value=cursor;$('position').textContent=cursor+' / '+Math.max(0,frames.length-1);
 for(const id of ['play','previous','next','end','replay','speed'])$(id).disabled=!frames.length;
 $('previous').disabled=!cursor;$('next').disabled=!frames.length||cursor===frames.length-1;$('end').disabled=$('next').disabled;
 $('play').textContent=playing?'Ⅱ':'▶';$('play').setAttribute('aria-label',playing?'Pause battle':'Play battle');renderPlayers();
 $('overlay').hidden=!!intro||!!frame&&!done;$('overlayReplay').hidden=!done;
 $('message').textContent=frame?(frame.winner===null?'Draw':frame.names[frame.winner]+' wins'):state?.running?'Preparing battles…':state?.lastError||(state?.status==='complete'?'Event complete':state?.status==='idle'?'Waiting for host to start the event':'Waiting for the next round');
 clock();
}
function seek(value){manual=true;intro=null;$('battleIntro').hidden=true;advance=false;finishAt=0;playing=false;cursor=Math.max(0,Math.min(frames.length-1,value));start=performance.now();update();}
function replay(){if(!frames.length)return;cursor=0;beginIntro();}
function beginIntro(){manual=false;intro=true;introElapsed=0;playing=true;advance=true;finishAt=0;start=performance.now();$('battleIntro').hidden=false;$('battleIntro').textContent='3';update();}
$('play').onclick=()=>{if(!intro&&cursor===frames.length-1)return replay();playing=!playing;advance=playing;manual=!playing;finishAt=0;start=performance.now();update();};
$('previous').onclick=()=>seek(cursor-1);$('next').onclick=()=>seek(cursor+1);$('end').onclick=()=>seek(frames.length-1);$('seek').oninput=()=>seek(Number($('seek').value));$('replay').onclick=$('overlayReplay').onclick=replay;
$('speed').onchange=()=>{start=performance.now();try{document.cookie=cookie+'='+$('speed').value+'; Max-Age=31536000; Path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');}catch{}};
$('rulesButton').onclick=()=>{
 manual=frames.length>0;advance=false;finishAt=0;playing=false;update();const content=gameRules('tanks',{...frames[cursor],...rules,considerComplexity:state?.rules?.considerComplexity!==false&&rules.considerComplexity!==false});$('rulesTitle').textContent=content.title;$('rulesIntro').textContent=content.intro;
 $('rulesList').replaceChildren(...content.items.map(text=>{const li=document.createElement('li');li.textContent=text;return li;}));$('rulesDialog').showModal();
};
$('closeRules').onclick=()=>$('rulesDialog').close();$('rulesDialog').addEventListener('close',()=>$('rulesButton').focus());
$('rulesDialog').addEventListener('click',event=>{if(event.target!==$('rulesDialog'))return;const r=$('rulesDialog').getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)$('rulesDialog').close();});
function clock(){
 if(!state)return;const done=!frames.length||cursor===frames.length-1&&!playing&&!intro;
 const seconds=Math.max(0,Math.ceil((state.status==='paused'?state.remainingMs:state.nextRoundAt-Date.now()-clockOffset)/1000));
 $('eventCountdown').hidden=!done||!!state.running||!!finishAt||queue.pending.length>0;
 $('eventCountdown').textContent=state.status==='idle'?'Waiting for start':state.status==='complete'?'Event complete':state.status==='resetting'?'Resetting…':(state.status==='paused'?'Paused · ':'')+String(Math.floor(seconds/60)).padStart(2,'0')+':'+String(seconds%60).padStart(2,'0');
}
function clearPlayback(){manual=false;replayLoading=false;loading++;frames=[];cursor=0;playing=false;intro=null;finishAt=0;advance=false;activeBattle=null;$('battleStatus').hidden=true;$('battleIntro').hidden=true;ctx.clearRect(0,0,canvas.width,canvas.height);}
function roundOptions(){const selected=activeBattle?.roundId;$('battleSelect').replaceChildren(...state.rounds.map(round=>{const option=document.createElement('option');option.value=round.id;option.textContent=String(round.number);return option;}));if(selected)$('battleSelect').value=selected;$('battleSelection').hidden=!state.rounds.length;}
async function nextBattle(){
 if(replayLoading)return;
 const item=queue.next();if(!item){finishAt=0;advance=false;clock();return;}
 const request=++loading;replayLoading=true;playing=false;intro=null;finishAt=0;$('battleIntro').hidden=true;$('battleSelect').disabled=true;
 try{const response=await fetch('/viewer/api/event/replay?'+new URLSearchParams({event:state.id,round:item.roundId,battle:item.match.id}),{cache:'no-store'}),data=await response.json();if(request!==loading)return;if(!response.ok)throw new Error(data.error||'Unable to load battle');
  frames=data.frames;cursor=0;rules=data.rules||state.rules;activeBattle=item;teamIds=item.match.teamIds;roundOptions();
  $('sequencePosition').textContent='Round '+item.number+' · Battle '+(item.index+1)+' / '+item.total;$('battleStatus').hidden=true;beginIntro();
 }catch(e){if(request!==loading)return;$('battleStatus').textContent=e.message;$('battleStatus').hidden=false;queue.pending.unshift(item);advance=false;}
 finally{if(request===loading){replayLoading=false;$('battleSelect').disabled=false;}}
}
$('battleSelect').onchange=()=>{const round=state.rounds.find(r=>r.id===$('battleSelect').value);if(round){clearPlayback();queue.select(round);nextBattle();}};
async function refresh(){if(polling)return;polling=true;try{
 const response=await fetch('/viewer/api/event',{cache:'no-store'}),data=await response.json();if(!response.ok)throw new Error(data.error||'Unable to load teams');
 const changed=JSON.stringify(state?.teams)!==JSON.stringify(data.teams);state=data;clockOffset=data.serverNow-Date.now();
 if(queue.sync(data)){clearPlayback();$('sequencePosition').textContent='';}roundOptions();
 if(!manual&&!replayLoading&&queue.pending.length&&(!frames.length||cursor===frames.length-1&&!playing&&!intro&&!finishAt))await nextBattle();
 else if(!frames.length){rules=data.rules||rules;update();}else{if(changed)renderPlayers();clock();}
 }catch(e){$('battleStatus').textContent=e.message;$('battleStatus').hidden=false;}finally{polling=false;}}
let lastDraw=0;
function draw(now){
 const elapsed=lastDraw?Math.min(now-lastDraw,100):0;lastDraw=now;
 if(!document.hidden&&!$('rulesDialog').open){
  if(intro&&playing){introElapsed+=elapsed;const step=Math.floor(introElapsed/900),text=step<3?String(3-step):'Start!';if($('battleIntro').textContent!==text){$('battleIntro').textContent=text;$('battleIntro').style.animation='none';void $('battleIntro').offsetWidth;$('battleIntro').style.animation='';}
   if(introElapsed>=3600){intro=null;$('battleIntro').hidden=true;start=now;update();}
  }else if(playing&&frames.length&&now-start>=pace()){
   if(cursor<frames.length-1)cursor++;else{playing=false;if(advance&&queue.pending.length)finishAt=now+1800;}
   start=now;update();
  }
  if(finishAt&&now>=finishAt){finishAt=0;nextBattle();}
  if(frames.length){const frame=frames[cursor],dimension=Math.min(2048,frame.map.length*48);if(canvas.width!==dimension||canvas.height!==dimension)canvas.width=canvas.height=dimension;
   ctx.setTransform(1,0,0,1,0,0);drawBattle(ctx,frame,{phase:playing&&!intro&&!matchMedia('(prefers-reduced-motion: reduce)').matches?Math.min(1,(now-start)/Math.min(550,pace())):1,previous:frames[cursor-1],showMuzzleFlash:!playing&&!intro,hideMuzzleFlash:cursor===frames.length-1});
  }
 }else {start=now;if(finishAt)finishAt+=elapsed;}
 requestAnimationFrame(draw);
}
update();refresh();setInterval(refresh,3000);setInterval(clock,250);requestAnimationFrame(draw);
