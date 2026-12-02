import {runFingerprint,latestPublishedRun} from './change-detection.mjs';
import {loadSettings,scheduledSlot} from './settings.mjs';
import {readFile,mkdir,writeFile,rename,rm,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {playLeague} from './matches.mjs';
import {loadStrategies} from './strategies.mjs';
export async function atomicJSON(path,value){
 const temporary=path+'.'+randomBytes(6).toString('hex')+'.tmp';
 await writeFile(temporary,JSON.stringify(value));await rename(temporary,path);
}
export async function rebuildIndex(published){
 const folder=join(published,'runs'),entries=await readdir(folder,{withFileTypes:true}),runs=[];
 for(const entry of entries){
  if(!entry.isDirectory()||!/^\d{8}T\d{4}Z$/.test(entry.name))continue;
  const manifest=JSON.parse(await readFile(join(folder,entry.name,'manifest.json'),'utf8'));
  runs.push({slot:manifest.slot,startedAt:manifest.startedAt,finishedAt:manifest.finishedAt,commit:manifest.commit,settings:manifest.settings,games:manifest.games});
 }
 runs.sort((a,b)=>b.slot.localeCompare(a.slot));
 await atomicJSON(join(published,'index.json'),{version:1,updatedAt:new Date().toISOString(),runs});
}
export async function run(config,{slot,fetch=true,force=false}={}){
 const settings=await loadSettings(config);
 slot??=scheduledSlot(settings.intervalMinutes);
 if(!/^\d{8}T\d{4}Z$/.test(slot))throw new Error('Invalid run slot');
 const state=resolve(config.stateDirectory),published=join(state,'published'),runs=join(published,'runs');
 await mkdir(runs,{recursive:true});
 const target=join(runs,slot);
 try{await readFile(join(target,'manifest.json'));await rebuildIndex(published);return {status:'already-published',slot};}catch(error){if(error.code!=='ENOENT')throw error;}
 const checkPath=join(state,'schedule-check.json');
 if(!force){
  try{const checked=JSON.parse(await readFile(checkPath,'utf8'));if(checked.slot===slot&&checked.status==='no-changes')return {...checked,cached:true};}
  catch(error){if(error.code!=='ENOENT')throw error;}
 }
 const repo=join(state,'strategies.git');await mkdir(repo,{recursive:true});
 try{execFileSync('git',['--git-dir',repo,'rev-parse','--is-bare-repository'],{stdio:'pipe'});}catch{execFileSync('git',['init','--bare',repo],{stdio:'pipe'});}
 if(fetch){
  if(!/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\.git)?$/.test(config.repository))throw new Error('Expected a public HTTPS GitHub repository');
  if(!/^[A-Za-z0-9_./-]+$/.test(config.branch)||config.branch.startsWith('-'))throw new Error('Invalid branch');
  execFileSync('git',['--git-dir',repo,'fetch','--no-tags',config.repository,config.branch],{stdio:'pipe',timeout:120000});
 }
 const commit=execFileSync('git',['--git-dir',repo,'rev-parse','FETCH_HEAD'],{encoding:'utf8'}).trim();
 const rosters=loadStrategies(repo,commit,{demoFallback:config.demoFallback});
 const engineRelease=process.env.CODEGAMES_ENGINE_RELEASE||null;
 const inputFingerprint=runFingerprint(config,settings,rosters[settings.activeGame],engineRelease);
 if(!force){
  const previous=await latestPublishedRun(runs);
  if(previous?.inputFingerprint===inputFingerprint){
   const checked={status:'no-changes',slot,commit,previousSlot:previous.slot,inputFingerprint,checkedAt:new Date().toISOString()};
   await rebuildIndex(published);await atomicJSON(checkPath,checked);return checked;
  }
 }
 const stage=join(runs,'.'+slot+'-'+randomBytes(6).toString('hex'));await mkdir(stage);
 const manifest={version:1,slot,commit,engineRelease,inputFingerprint,forced:!!force,repository:config.repository,startedAt:new Date().toISOString(),seed:randomBytes(4).readUInt32LE(),demoFallback:!!config.demoFallback,settings,games:{}};
 try{
  for(const game of [settings.activeGame]){
   if(!rosters[game])throw new Error('Unknown game '+game);
   await mkdir(join(stage,game));
   manifest.games[game]=await playLeague(game,rosters[game],manifest.seed,{bot:config.bot,...settings},async(index,played)=>{
    const file=game+'/match-'+String(index+1).padStart(4,'0')+'.json';
    await writeFile(join(stage,file),JSON.stringify(played.replay));return '/runs/'+slot+'/'+file;
   });
  }
  manifest.finishedAt=new Date().toISOString();
  await writeFile(join(stage,'manifest.json'),JSON.stringify(manifest));
  await rename(stage,target);
  await rebuildIndex(published);
  return manifest;
 }catch(error){await rm(stage,{recursive:true,force:true});throw error;}
}
async function main(){
 const config=JSON.parse(await readFile(process.env.CODEGAMES_CONFIG||'/etc/codegames/config.json','utf8'));
 // The unified worker owns scheduling and GitHub forks; the retired timer must
 // never start a second competition after migration.
 try{const live=JSON.parse(await readFile(join(config.stateDirectory,'events','live.json'),'utf8'));if(live.version>=3){console.log(JSON.stringify({status:'managed-by-event-worker'}));return;}}catch(e){if(e.code!=='ENOENT')throw e;}
 const argument=process.argv.find(value=>value.startsWith('--slot='));
 const force=process.argv.includes('--force');
 const result=await run(config,{force,...(argument?{slot:argument.slice(7)}:force?{slot:scheduledSlot(1)}:{})});
 console.log(JSON.stringify({slot:result.slot,status:result.status||'published',commit:result.commit,previousSlot:result.previousSlot,cached:result.cached,finishedAt:result.finishedAt}));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(error=>{console.error(error.stack);process.exitCode=1;});
