import {examples} from '../tanks-three/examples.mjs';
const $=id=>document.getElementById(id);let state,selected,dirty=false,polling=false,pending=false;
const message=text=>$('status').textContent=text;
async function api(action,payload){const response=await fetch('/admin/api/event'+(action?'/'+action:''),{cache:'no-store',...(payload?{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':state.csrf},body:JSON.stringify(payload)}:{})});const data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed');return data;}
function team(){return state?.teams.find(t=>t.id===selected);}
function validate(){$('validation').textContent=team()?.strategyError||'';}
function edit(){const t=team();if(!t)return;$('teamName').value=t.name;$('source').value=t.source;$('repository').value=t.repository;$('commit').textContent=t.commit?'Frozen commit: '+t.commit:'Not fetched yet';$('editorTitle').textContent=t.name+' · strategy';validate();}
function capture(){const t=team();if(t){t.name=$('teamName').value;t.repository=$('repository').value;}state.title=$('title').value;state.mapsPerRound=+$('maps').value;state.roundLimit=+$('roundLimit').value;state.intervalMinutes=+$('interval').value;}
function eventPayload(){capture();return {title:state.title,teams:state.teams,mapsPerRound:state.mapsPerRound,roundLimit:state.roundLimit,intervalMinutes:state.intervalMinutes};}
function controls(){const locked=!!state?.running||pending;for(const id of ['save','run','check','countdown','pause','add','newEvent','teamName','repository','remove','title','maps','roundLimit','interval'])$(id).disabled=locked;$('cancel').hidden=!state?.running;$('check').disabled=locked||dirty||!!state?.clockEnabled;$('run').disabled=locked||dirty||state?.rounds.length>=state?.roundLimit;$('add').disabled=locked||state?.rounds.length>0;$('remove').disabled=locked||state?.rounds.length>0||state?.teams.length<=2;$('export').disabled=!state||locked;}
function render(){
 $('title').value=state.title;$('maps').value=state.mapsPerRound;$('interval').value=state.intervalMinutes;$('roundLimit').value=state.roundLimit;
 if(!state.teams.some(t=>t.id===selected))selected=state.teams[0]?.id;
 $('teams').replaceChildren(...state.teams.map(t=>{const b=document.createElement('button');b.textContent=t.name;b.className=t.id===selected?'selected':'';b.onclick=()=>{capture();selected=t.id;render();};return b;}));edit();
 $('standings').replaceChildren(table(state.summary.teams));$('rounds').replaceChildren(...state.summary.rounds.map(r=>{const p=document.createElement('p');p.textContent='Round '+r.number+' · '+r.matches.length+' battles · '+r.matches.filter(m=>m.winner!==null).length+' wins';return p;}));
 if(state.running)message(state.running.phase+' · Round '+state.running.round+' · '+state.running.completed+' / '+state.running.total+' battles completed. Keep this page or the projector open to follow progress.');else if(state.lastError)message(state.lastError);else if(!state.summary.runnerOnline)message('The round runner is offline. Ask the administrator to check the event service before starting the timer.');else if(state.nextRoundAt)message('Next round at '+new Date(state.nextRoundAt).toLocaleTimeString()+'. Teams must push to main before the timer reaches zero.');controls();
}
function table(teams){const table=document.createElement('table'),head=table.createTHead().insertRow();for(const text of ['Team','Points','Battles']){const th=document.createElement('th');th.textContent=text;head.append(th);}const body=table.createTBody();for(const t of teams){const row=body.insertRow();for(const value of [t.name,t.points,t.matches])row.insertCell().textContent=value;}return table;}
async function refresh(){if(polling||pending||dirty)return;polling=true;try{const csrf=state?.csrf,data=await api();if(dirty||pending)return;state=data;state.csrf??=csrf;render();}catch(e){message(e.message);}finally{polling=false;}}
function changed(){capture();dirty=true;message('Unsaved changes. Save teams & settings before running.');controls();}
for(const id of ['title','maps','roundLimit','teamName','repository','interval'])$(id).oninput=()=>{changed();if(id==='source')validate();};
async function save(){capture();state=await api('save',{event:eventPayload(),revision:state.revision});state.csrf=csrf;dirty=false;render();message('Saved. Ready for the next round.');}
let csrf;
async function action(task){if(pending)return;pending=true;csrf=state.csrf;controls();try{await task();}catch(e){message(e.message);}finally{pending=false;controls();}}
$('save').onclick=()=>action(save);
$('run').onclick=()=>action(async()=>{state=await api('run',{revision:state.revision});state.csrf=csrf;render();});
$('cancel').onclick=()=>action(async()=>{await api('cancel',{});message('Cancelling round. No points will be awarded for an incomplete round.');});
$('refresh').onclick=()=>{if(dirty){message('Save your edits before refreshing.');return;}message('');refresh();};
$('add').onclick=()=>{capture();const id=crypto.randomUUID();state.teams.push({id,name:'Team '+(state.teams.length+1),source:examples[state.teams.length%examples.length],repository:'https://github.com/ykosinets/battle-code-strategy'});selected=id;dirty=true;render();message('New team added. Save before running.');};
$('remove').onclick=()=>{if(state.rounds.length||state.teams.length<=2)return;state.teams=state.teams.filter(t=>t.id!==selected);dirty=true;render();message('Team removed. Save before running.');};
$('check').onclick=()=>action(async()=>{state=await api('check',{revision:state.revision});state.csrf=csrf;render();const failed=state.teams.filter(t=>t.strategyError);message(failed.length?'Fix strategy errors for: '+failed.map(t=>t.name).join(', '):'All repositories fetched successfully. main and strategy.js are ready. No points were awarded.');});
$('countdown').onclick=()=>action(async()=>{if(dirty)await save();state=await api('countdown',{revision:state.revision});state.csrf=csrf;render();});
$('pause').onclick=()=>action(async()=>{state=await api('pause',{revision:state.revision});state.csrf=csrf;render();message('Event timer paused.');});
$('newEvent').onclick=()=>{if(!confirm('Start a new event with these teams and reset the scoreboard? The previous event will remain archived on the server.'))return;action(async()=>{capture();state=await api('new',{event:eventPayload(),revision:state.revision});state.csrf=csrf;dirty=false;render();message('New event ready.');});};
$('export').onclick=()=>{capture();const {csrf,revision,summary,running,...saved}=state;const url=URL.createObjectURL(new Blob([JSON.stringify(saved,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='battle-code-event.json';a.click();URL.revokeObjectURL(url);};
addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});refresh();setInterval(refresh,2000);
