import {gameRules} from './rules.mjs';
import {drawBattle as drawTanks} from '../multiplayer/tanks-renderer.mjs';
import {drawBattle as drawSnake} from '../multiplayer/snake-renderer.mjs';
import {drawDoom} from '../multiplayer/doom-renderer.mjs';
import {drawFight} from '../fighting/renderer.mjs';
import {playerColor} from '../multiplayer/common.mjs';
const $=id=>document.getElementById(id),canvas=$('arena'),ctx=canvas.getContext('2d');
document.body.dataset.view=location.pathname==='/admin/watch.html'?'admin':'client';
let frames=[],kind,cursor=0,playing=false,start=0,loadRequest=0,seriesId,selectedBattle,rulesSettings={};
const pace=()=>650/Number($('speed').value);
const speedCookie='codegames_playback_speed',allowedSpeeds=['0.5','1','2','4'];
try{const saved=document.cookie.split(';').map(part=>part.trim()).find(part=>part.startsWith(speedCookie+'='))?.slice(speedCookie.length+1);if(allowedSpeeds.includes(saved))$('speed').value=saved;}catch{}

function update(){
 const frame=frames[cursor],done=cursor===frames.length-1&&!playing;
 $('seek').max=Math.max(0,frames.length-1);$('seek').value=cursor;$('position').textContent=cursor+' / '+Math.max(0,frames.length-1);
 for(const id of ['play','previous','next','end','replay','speed'])$(id).disabled=!frames.length;
 $('previous').disabled=!cursor;$('next').disabled=done;$('end').disabled=done;$('play').textContent=playing?'Ⅱ':'▶';$('play').setAttribute('aria-label',playing?'Pause battle':'Play battle');
 if(!frame)return;
 $('players').replaceChildren(...frame.players.map((player,i)=>{const card=document.createElement('div');card.className='player'+(player.alive===false||player.hp===0?' out':'');card.style.setProperty('--player',playerColor(kind,i));const name=document.createElement('strong');name.textContent=frame.names[i];const status=document.createElement('span');status.textContent=player.alive===false||player.hp===0?'Eliminated':player.body?player.body.length+' cells':player.hp!==undefined?player.hp+' HP':player.alive?'In play':'Eliminated';card.append(name,status);if(done&&frame.done&&frame.winner===i){card.classList.add('winner');const fireworks=document.createElement('div');fireworks.className='fireworks';fireworks.setAttribute('aria-hidden','true');for(let burst=0;burst<3;burst++)fireworks.append(document.createElement('span'));card.append(fireworks);}return card;}));
 $('overlay').hidden=!done;$('overlayReplay').hidden=!done;
 $('message').textContent=frame.done?(frame.winner===null?'Draw':frame.names[frame.winner]+' wins'):'Battle finished';
}
function seek(value){playing=false;cursor=Math.max(0,Math.min(frames.length-1,value));start=performance.now();update();}
function replay(){if(!frames.length)return;cursor=0;playing=true;start=performance.now();update();}
$('play').onclick=()=>{if(cursor===frames.length-1)return replay();playing=!playing;start=performance.now();update();};
$('previous').onclick=()=>seek(cursor-1);$('next').onclick=()=>seek(cursor+1);$('end').onclick=()=>seek(frames.length-1);$('seek').oninput=()=>seek(+$('seek').value);$('replay').onclick=$('overlayReplay').onclick=replay;$('speed').onchange=()=>{start=performance.now();try{document.cookie=speedCookie+'='+$('speed').value+'; Max-Age=31536000; Path=/; SameSite=Lax'+(location.protocol==='https:'?'; Secure':'');}catch{}};
$('rulesButton').onclick=()=>{
 playing=false;update();
 const rules=gameRules(kind,{...frames[cursor],...rulesSettings});$('rulesTitle').textContent=rules.title;$('rulesIntro').textContent=rules.intro;
 $('rulesList').replaceChildren(...rules.items.map(text=>{const item=document.createElement('li');item.textContent=text;return item;}));
 $('rulesDialog').showModal();
};
$('closeRules').onclick=()=>$('rulesDialog').close();
$('rulesDialog').addEventListener('close',()=>$('rulesButton').focus());
$('rulesDialog').addEventListener('click',event=>{
 if(event.target!==$('rulesDialog'))return;
 const bounds=$('rulesDialog').getBoundingClientRect();
 if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)$('rulesDialog').close();
});
function draw(now){
 if(frames.length&&!document.hidden){
  if(playing&&now-start>=pace()){if(cursor<frames.length-1)cursor++;else playing=false;start=now;update();}
  const frame=frames[cursor],dimension=kind==='fight'?1200:kind==='capture'?Math.min(1600,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2)/2)*2):Math.min(2048,frame.map.length*48),height=kind==='fight'?700:dimension;
  if(canvas.width!==dimension||canvas.height!==height){canvas.width=dimension;canvas.height=height;canvas.style.aspectRatio=dimension+'/'+height;}
  ctx.setTransform(1,0,0,1,0,0);const phase=playing&&!matchMedia('(prefers-reduced-motion: reduce)').matches?Math.min(1,(now-start)/Math.min(550,pace())):1,options={width:dimension,height,phase,showMuzzleFlash:!playing,hideMuzzleFlash:cursor===frames.length-1,previous:frames[cursor-1],idleTime:now/1000};
  if(kind==='tanks')drawTanks(ctx,frame,options);else if(kind==='snake')drawSnake(ctx,frame,options);else if(kind==='fight')drawFight(ctx,frame,options);else drawDoom(ctx,frame,options);
 }
 requestAnimationFrame(draw);
}
async function load(selection){
 const request=++loadRequest,isAdmin=document.body.dataset.view==='admin';
 playing=false;start=performance.now();update();$('battleSelect').disabled=true;$('battleStatus').hidden=true;
 try{
  const replay=new URLSearchParams(location.search).get('replay');
  const endpoint=isAdmin?'/admin/api/replay?replay='+encodeURIComponent(replay||''):'/viewer/api/latest'+(selection?'?'+new URLSearchParams(selection):'');
  const response=await fetch(endpoint,{cache:'no-store'}),data=await response.json();if(request!==loadRequest)return;
  if(response.status===409&&!isAdmin)return load();
  if(!response.ok)throw new Error(data.error||'Unable to load battle');
  frames=data.frames;kind=data.kind;rulesSettings=data.rules||{};cursor=0;seriesId=data.series?.id;selectedBattle=data.series?.selectedBattle;
  $('battleSelect').replaceChildren(...(data.series?.battles||[]).map(battle=>{const option=document.createElement('option');option.value=battle.id;option.textContent=battle.label;return option;}));
  $('battleSelect').value=selectedBattle??'';$('battleSelection').hidden=isAdmin||!data.series?.showSelector;
  document.body.dataset.kind=kind;update();if(frames.length)$('overlay').hidden=true;else{$('overlay').hidden=false;$('message').textContent=data.message;setTimeout(()=>load(),60000);}
 }catch(error){if(request!==loadRequest)return;$('battleSelect').value=selectedBattle??'';$('battleStatus').textContent=error.message;$('battleStatus').hidden=false;if(!frames.length){$('overlay').hidden=false;$('message').textContent=error.message;}}
 finally{if(request===loadRequest)$('battleSelect').disabled=false;}
}
$('battleSelect').onchange=()=>load({series:seriesId,battle:$('battleSelect').value});
update();load();requestAnimationFrame(draw);
