import {execFileSync} from 'node:child_process';
import {strategyIdentity,validateSource,GAME_KEYS} from '../scripts/validate-strategies.mjs';
import {examples as capture} from '../multiplayer/doom-legacy/examples.mjs';
import {examples as tanks} from '../tanks-three/examples.mjs';
import {examples as snake} from '../snake-bomb/examples.mjs';
import {examples as fight} from '../fighting/examples.mjs';
export const examples={capture,tanks,snake,fight};
export function loadStrategies(repository,commit,{demoFallback=false}={}){
 const rosters=Object.fromEntries(GAME_KEYS.map(key=>[key,[]]));
 const entries=execFileSync('git',['--git-dir',repository,'ls-tree','-rz',commit,'--','strategies'],{encoding:'utf8',maxBuffer:8*1024*1024}).split('\0').filter(Boolean);
 for(const entry of entries){
  const split=entry.indexOf('\t'),[mode,type,oid]=entry.slice(0,split).split(' '),path=entry.slice(split+1);
  if(path.endsWith('/.gitkeep'))continue;
  const {game,login}=strategyIdentity(path);
  if(mode!=='100644'||type!=='blob')throw new Error('Strategies must be regular non-executable files');
  const source=execFileSync('git',['--git-dir',repository,'cat-file','blob',oid],{encoding:'utf8',maxBuffer:60001});
  validateSource(source);rosters[game].push({name:login,source,path});
 }
 for(const game of GAME_KEYS){
  rosters[game].sort((a,b)=>a.name.localeCompare(b.name));
  if(demoFallback)while(rosters[game].length<2){
   const index=rosters[game].length;
   rosters[game].push({name:'Example '+(index+1),source:examples[game][index%examples[game].length],example:true});
  }
 }
 return rosters;
}
