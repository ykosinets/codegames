import {playerColor} from '../multiplayer/common.mjs';
const $=id=>document.getElementById(id),form=$('settings');let state,logRequest=0;
const titles={capture:'Capture Arena',tanks:'Battle Code',snake:'Snake Bomb',fight:'CodeFight'};
async function api(path,options){const response=await fetch('/admin/api/'+path,options),data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed');return data;}
function options(select,entries){select.replaceChildren(...entries.map(([value,text])=>{const node=document.createElement('option');node.value=value;node.textContent=text;return node;}));}
async function loadLog(){
 const request=++logRequest,container=$('log'),file=$('matches').value;
 container.textContent=file?'Loading battle log…':'No recorded battles.';
 if(!file)return;
 try{
  const log=await api('log?replay='+encodeURIComponent(file));if(request!==logRequest)return;
  const rows=[];
  const addRow=(text,id)=>{const row=document.createElement('div');row.className='event-row';row.textContent=text;if(Number.isInteger(id)&&id>=0&&id<log.names.length)row.style.color=playerColor(log.kind,id);rows.push(row);};
  for(const turn of log.turns)for(const event of turn.events)addRow('Turn '+turn.tick+' · '+(log.names[event.id]||'Arena')+' · '+event.text,event.id);
  if(!rows.length)log.errors.forEach((error,id)=>{if(error)addRow((log.names[id]||'Arena')+' · '+error,id);});
  if(!rows.length)addRow(log.reason||'No recorded events.');
  container.replaceChildren(...rows);
 }catch(error){if(request===logRequest)container.textContent=error.message;}
}
function matches(){const run=state.index.runs[+$('runs').value];$('summary').textContent=run?JSON.stringify(run.games,null,2):'No runs yet';options($('matches'),Object.entries(run?.games||{}).flatMap(([kind,game])=>game.matches?.map((match,i)=>[match.replay,titles[kind]+' · Match '+(i+1)])||[]));loadLog();}
async function refresh(){try{state=await api('status');for(const [key,value]of Object.entries(state.settings)){const field=form.elements[key];if(field.type==='checkbox')field.checked=value;else field.value=value;}options($('runs'),state.index.runs.map((run,i)=>[i,run.slot]));matches();$('status').textContent='';}catch(error){$('status').textContent=error.message;}}
form.onsubmit=async event=>{event.preventDefault();const settings=Object.fromEntries(Object.keys(state.settings).map(key=>[key,form.elements[key].type==='checkbox'?form.elements[key].checked:key==='activeGame'?form.elements[key].value:Number(form.elements[key].value)]));try{const saved=await api('settings',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':state.csrf},body:JSON.stringify({settings,revision:state.revision})});state={...state,...saved};$('status').textContent='Settings saved. They apply to the next slot.';}catch(error){$('status').textContent=error.message;}};
$('runs').onchange=matches;$('matches').onchange=loadLog;$('refresh').onclick=refresh;refresh();
