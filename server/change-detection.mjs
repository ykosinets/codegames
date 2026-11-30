import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import {join} from 'node:path';
function canonical(value){
 if(Array.isArray(value))return value.map(canonical);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
 return value;
}
export function runFingerprint(config,settings,players,engineRelease=null){
 const bot=config.bot||{};
 const inputs={version:1,repository:config.repository,branch:config.branch,settings,demoFallback:!!config.demoFallback,engineRelease,
  bot:{command:bot.command,args:bot.args||[],startupMs:bot.startupMs??10000,decisionMs:bot.decisionMs??250},
  players:players.map(player=>({name:player.name,source:player.source,example:!!player.example})).sort((a,b)=>a.name.localeCompare(b.name))};
 return 'v1:'+createHash('sha256').update(JSON.stringify(canonical(inputs))).digest('hex');
}
export async function latestPublishedRun(runs){
 const entries=(await readdir(runs,{withFileTypes:true})).filter(entry=>entry.isDirectory()&&/^\d{8}T\d{4}Z$/.test(entry.name)).sort((a,b)=>b.name.localeCompare(a.name));
 if(!entries.length)return null;
 return JSON.parse(await readFile(join(runs,entries[0].name,'manifest.json'),'utf8'));
}
