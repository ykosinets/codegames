const titles={tanks:'Battle Code',capture:'Capture Arena',snake:'Snake Bomb',fight:'CodeFight'};
const storageKey='codegames_battle_reminder';
// The server supplies the next UTC boundary and its clock, never private run data.
export function reminderFor(schedule,now){
 if(!schedule||!Object.hasOwn(titles,schedule.activeGame)||!Number.isSafeInteger(schedule.nextRunAt)||!Number.isSafeInteger(schedule.notificationLeadSeconds)||schedule.notificationLeadSeconds<1)return null;
 const remaining=schedule.nextRunAt-now;
 if(remaining<=0||remaining>schedule.notificationLeadSeconds*1000)return null;
 return {key:String(schedule.nextRunAt),title:titles[schedule.activeGame]+' · upcoming battle',body:'Next scheduled battle check in '+Math.ceil(remaining/1000)+' seconds. A new battle runs only if strategies or settings changed.'};
}
export function setupBattleNotifications({button,status,environment=window}){
 const NotificationApi=environment.Notification,supported=environment.isSecureContext&&typeof NotificationApi==='function';
 let schedule,offset=0,syncedAt=0,fetching=false,sending=false,lastNotified=null,requesting=false;
 function updatePermission(){
  const permission=supported?NotificationApi.permission:'unsupported';
  button.disabled=requesting||permission!=='default';
  button.textContent=permission==='granted'?'Notifications on':'Enable notifications';
  button.title=permission==='denied'?"Allow notifications in your browser’s site settings.":'Receive a reminder before the scheduled battle check.';
  if(permission==='unsupported')status.textContent='Notifications are unavailable in this browser or connection.';
  else if(permission==='denied')status.textContent='Notifications blocked. Allow them in your browser’s site settings.';
  else if(permission==='default')status.textContent='Get a reminder before the next scheduled battle check.';
  return permission;
 }
 async function check(){
  if(!supported||NotificationApi.permission!=='granted'||sending||environment.Date.now()-syncedAt>45000)return;
  const reminder=reminderFor(schedule,environment.Date.now()+offset);if(!reminder||lastNotified===reminder.key)return;
  sending=true;
  const send=()=>{
   // Recheck inside the cross-tab lock: permission, schedule or time may have changed.
   if(NotificationApi.permission!=='granted'||reminderFor(schedule,environment.Date.now()+offset)?.key!==reminder.key)return;
   try{if(environment.localStorage.getItem(storageKey)===reminder.key){lastNotified=reminder.key;return;}}catch{}
   try{
    const notification=new NotificationApi(reminder.title,{body:reminder.body,tag:'codegames-battle-'+reminder.key});
    notification.onclick=()=>{environment.focus();notification.close();};
    lastNotified=reminder.key;
    try{environment.localStorage.setItem(storageKey,reminder.key);}catch{}
    status.textContent=reminder.body;
   }catch{status.textContent='This browser could not display a notification. Keep the battle viewer open.';}
  };
  try{if(environment.navigator.locks)await environment.navigator.locks.request('codegames-battle-reminder',send);else send();}catch{send();}finally{sending=false;}
 }
 async function sync(){
  if(updatePermission()!=='granted'||fetching)return;
  fetching=true;
  try{
   const before=environment.Date.now(),response=await environment.fetch('/viewer/api/schedule',{cache:'no-store'});
   if(!response.ok)throw new Error('Schedule unavailable');
   const data=await response.json(),after=environment.Date.now();
   if(!Number.isSafeInteger(data.serverNow)||!Number.isSafeInteger(data.nextRunAt)||!Number.isSafeInteger(data.notificationLeadSeconds))throw new Error('Invalid schedule');
   schedule=data;offset=data.serverNow-(before+after)/2;syncedAt=after;
   if(lastNotified!==String(data.nextRunAt))status.textContent='Reminder: '+data.notificationLeadSeconds+' seconds before the next scheduled check. Keep this page open.';
   await check();
  }catch{schedule=null;status.textContent='Battle schedule unavailable. Retrying shortly.';}finally{fetching=false;}
 }
 button.onclick=async()=>{
  if(!supported||NotificationApi.permission!=='default'||requesting)return;
  requesting=true;button.disabled=true;
  try{await NotificationApi.requestPermission();}catch{status.textContent='Notification permission could not be requested.';}finally{requesting=false;}
  if(updatePermission()==='granted')await sync();
 };
 const refresh=()=>{void sync();};
 updatePermission();refresh();
 const syncTimer=environment.setInterval(refresh,15000),checkTimer=environment.setInterval(()=>{void check();},1000);
 environment.addEventListener('focus',refresh);
 environment.document.addEventListener('visibilitychange',refresh);
 return ()=>{environment.clearInterval(syncTimer);environment.clearInterval(checkTimer);environment.removeEventListener('focus',refresh);environment.document.removeEventListener('visibilitychange',refresh);button.onclick=null;};
}
