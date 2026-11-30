import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
export const DEFAULT_SETTINGS={activeGame:'tanks',intervalMinutes:60,maxPlayersPerSession:8,winsToWin:3,considerComplexity:true,notificationLeadSeconds:30};
export function validateSettings(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).some(key=>!Object.hasOwn(DEFAULT_SETTINGS,key)))throw new Error('Unknown setting');
 const settings={...DEFAULT_SETTINGS,...value};
 if(!['capture','tanks','snake','fight'].includes(settings.activeGame))throw new Error('Choose a supported game');
 if(!Number.isInteger(settings.intervalMinutes)||settings.intervalMinutes<1||settings.intervalMinutes>10080)throw new Error('Interval must be 1–10080 minutes');
 if(!Number.isSafeInteger(settings.maxPlayersPerSession)||settings.maxPlayersPerSession<2)throw new Error('A session needs at least two players');
 if(!Number.isInteger(settings.winsToWin)||settings.winsToWin<1||settings.winsToWin>100)throw new Error('Series wins must be 1–100');
 if(typeof settings.considerComplexity!=='boolean')throw new Error('Complexity setting must be a boolean');
 if(!Number.isSafeInteger(settings.notificationLeadSeconds)||settings.notificationLeadSeconds<1||settings.notificationLeadSeconds>=settings.intervalMinutes*60)throw new Error('Notification lead time must be at least 1 second and shorter than the run interval');
 return settings;
}
export async function loadSettings(config){
 try{return validateSettings(JSON.parse(await readFile(join(config.stateDirectory,'settings.json'),'utf8')));}
 catch(error){if(error.code!=='ENOENT')throw error;return validateSettings(config.league||{});}
}
export async function saveSettings(config,value){
 const settings=validateSettings(value);await mkdir(config.stateDirectory,{recursive:true});
 const path=join(config.stateDirectory,'settings.json'),temporary=path+'.'+randomBytes(5).toString('hex')+'.tmp';
 await writeFile(temporary,JSON.stringify(settings,null,2)+'\n',{mode:0o600});await rename(temporary,path);
 return settings;
}
export function scheduledSlot(intervalMinutes,now=Date.now()){
 const date=new Date(Math.floor(now/(intervalMinutes*60000))*intervalMinutes*60000);
 return date.toISOString().slice(0,16).replaceAll('-','').replace(':','')+'Z';
}
export function balancedGroups(players,maximum){
 if(maximum<2||!Number.isSafeInteger(maximum))throw new Error('Invalid session limit');
 const count=Math.ceil(players.length/maximum),groups=[];
 for(let i=0,offset=0;i<count;i++){
  const size=Math.floor(players.length/count)+(i<players.length%count?1:0);
  groups.push(players.slice(offset,offset+size));offset+=size;
 }
 return groups;
}
