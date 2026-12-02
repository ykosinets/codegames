import {playerColor} from '../multiplayer/common.mjs';
const $=id=>document.getElementById(id),fields=['intervalMinutes','maxPlayersPerSession','winsToWin','considerComplexity'];
let state,dirty=false,polling=false,pending=false,teamVersion,history=[],logRequest=0;
async function api(path,options){const response=await fetch('/admin/api/'+path,{cache:'no-store',...options}),data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed');return data;}
function render(){
 if(!dirty)for(const key of fields){const input=$(key);if(input.type==='checkbox')input.checked=state.settings[key];else input.value=state.settings[key];}
 const version=JSON.stringify(state.teams);if(version!==teamVersion){teamVersion=version;
 $('teams').replaceChildren(...state.teams.map(team=>{
  const card=document.createElement('section'),heading=document.createElement('h2'),link=document.createElement('a');heading.textContent=team.name;link.href=team.repository;link.textContent=team.repository;link.target='_blank';link.rel='noopener';card.append(heading,link);
  const details=document.createElement('details'),summary=document.createElement('summary'),commit=document.createElement('p'),source=document.createElement('textarea');summary.textContent='Last fetched code and commit';commit.textContent=team.commit||'Not fetched yet';source.readOnly=true;source.spellcheck=false;source.value=team.source||'';source.setAttribute('aria-label',team.name+' last fetched strategy');details.append(summary,commit,source);card.append(details);
  if(team.strategyError){const warning=document.createElement('p');warning.textContent=team.strategyError;card.append(warning);}return card;
 }));if(!state.teams.length)$('teams').textContent='No public forks discovered yet.';}
 if(!dirty)$('status').textContent=state.running?state.running.phase+' · '+state.running.completed+' rounds completed':!state.summary.runnerOnline?'The battle runner is offline.':state.lastError||'Next session: '+new Date(state.nextRoundAt).toLocaleTimeString();
}
async function refresh(){if(polling||pending)return;polling=true;try{state=await api('status');render();}catch(e){$('status').textContent=e.message;}finally{polling=false;}}
for(const key of fields)$(key).oninput=()=>{dirty=true;$('status').textContent='Unsaved settings.';};
$('settings').onsubmit=async event=>{event.preventDefault();if(pending||!state)return;pending=true;$('saveSettings').disabled=true;
 const settings=Object.fromEntries(fields.map(key=>[key,$(key).type==='checkbox'?$(key).checked:Number($(key).value)]));
 try{state=await api('settings',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':state.csrf},body:JSON.stringify({revision:state.revision,settings})});dirty=false;render();$('status').textContent='Saved. Applies to the next session.';}catch(e){$('status').textContent=e.message;}finally{pending=false;$('saveSettings').disabled=false;}
};
function options(select,entries){select.replaceChildren(...entries.map(([value,text])=>{const option=document.createElement('option');option.value=value;option.textContent=text;return option;}));}
async function loadLog(){const request=++logRequest,session=$('sessions').value,battle=$('rounds').value;if(!session||!battle){$('log').textContent='No recorded rounds.';return;}
 try{const record=history.find(s=>s.id===session),round=record?.matches.find(m=>m.id===battle),query=record?.legacy?{replay:round.file}:{session,battle};const data=await api('log?'+new URLSearchParams(query));if(request!==logRequest)return;const rows=[];for(const turn of data.turns)for(const event of turn.events){const row=document.createElement('div');row.className='event-row';row.textContent='Turn '+turn.tick+' · '+(data.names[event.id]||'Arena')+' · '+event.text;if(Number.isInteger(event.id))row.style.color=playerColor('tanks',event.id);rows.push(row);}$('log').replaceChildren(...rows);if(!rows.length)$('log').textContent=data.reason||'No recorded events.';}catch(e){if(request===logRequest)$('log').textContent=e.message;}
}
function rounds(){const session=history.find(s=>s.id===$('sessions').value);options($('rounds'),(session?.matches||[]).map((m,i)=>[m.id,'Round '+(i+1)]));loadLog();}
$('history').ontoggle=async()=>{if(!$('history').open)return;try{const current=(await api('history')).sessions,legacy=(state.index?.runs||[]).flatMap(run=>{const matches=run.games?.tanks?.matches||[];return matches.length?[{id:'legacy:'+run.slot,legacy:true,finishedAt:run.finishedAt||run.startedAt,label:run.slot,matches:matches.map((m,i)=>({id:String(i),file:m.replay}))}]:[];});history=[...current,...legacy];options($('sessions'),history.map(s=>[s.id,s.finishedAt?new Date(s.finishedAt).toLocaleString():s.label]));rounds();}catch(e){$('log').textContent=e.message;}};
$('sessions').onchange=rounds;$('rounds').onchange=loadLog;refresh();setInterval(refresh,3000);
