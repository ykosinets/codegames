const $=id=>document.getElementById(id);let state,dirty=false,pending=false,polling=false,renderedTeams;
async function api(payload){
 const response=await fetch('/admin/api/event'+(payload?'/save':''),{cache:'no-store',...(payload?{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':state.csrf},body:JSON.stringify(payload)}:{})});
 const data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed');return data;
}
function render(){
 if(!dirty){$('roundLimit').value=state.roundLimit;$('randomMaps').checked=state.randomMaps;}
 const teamVersion=JSON.stringify(state.teams);
 if(teamVersion!==renderedTeams){
 renderedTeams=teamVersion;
 $('teams').replaceChildren(...state.teams.map(team=>{
  const card=document.createElement('section'),heading=document.createElement('h2'),link=document.createElement('a');heading.textContent=team.name;
  link.href=team.repository;link.textContent=team.repository;link.target='_blank';link.rel='noopener';card.append(heading,link);
  const details=document.createElement('details'),summary=document.createElement('summary'),commit=document.createElement('p'),source=document.createElement('textarea');
  summary.textContent='Last fetched code and commit';commit.textContent=team.commit||'Not fetched yet';source.readOnly=true;source.spellcheck=false;source.value=team.source||'';source.setAttribute('aria-label',team.name+' last fetched strategy');details.append(summary,commit,source);card.append(details);
  if(team.strategyError){const warning=document.createElement('p');warning.textContent=team.strategyError;card.append(warning);}return card;
 }));
 if(!state.teams.length){const text=document.createElement('p');text.textContent='No public forks discovered yet.';$('teams').append(text);}
 }
 if(!dirty)$('status').textContent=state.running?state.running.phase+' · '+state.running.completed+' / '+state.running.total:!state.summary.runnerOnline?'The battle runner is offline.':state.lastError||'Next session: '+new Date(state.nextRoundAt).toLocaleTimeString();
}
async function refresh(){if(polling||pending)return;polling=true;try{state=await api();render();}catch(e){$('status').textContent=e.message;}finally{polling=false;}}
for(const id of ['roundLimit','randomMaps'])$(id).oninput=()=>{dirty=true;$('status').textContent='Unsaved settings.';};
$('save').onclick=async()=>{
 if(pending)return;pending=true;$('save').disabled=true;
 try{const csrf=state.csrf;state=await api({revision:state.revision,event:{roundLimit:Number($('roundLimit').value),randomMaps:$('randomMaps').checked}});state.csrf=csrf;dirty=false;render();$('status').textContent='Saved. Applies to the next session.';}
 catch(e){$('status').textContent=e.message;}finally{pending=false;$('save').disabled=false;}
};
refresh();setInterval(refresh,3000);
