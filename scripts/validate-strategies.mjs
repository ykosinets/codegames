import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {analyzeStrategy} from '../fighting/complexity.mjs';
export const GAME_KEYS=['capture','tanks','snake','fight'];
export function strategyIdentity(path){
 const match=/^strategies\/(capture|tanks|snake|fight)\/([a-z0-9](?:[a-z0-9-]{0,37}[a-z0-9])?)\.js$/.exec(path);
 if(!match||match[2].includes('--'))throw new Error('Use strategies/<game>/<lowercase-github-login>.js');
 return {game:match[1],login:match[2]};
}
export function validateSource(source){
 if(Buffer.byteLength(source)>60000)throw new Error('Strategy exceeds 60,000 bytes');
 const analysis=analyzeStrategy(source);
 return analysis;
}
export function validateOwnership(paths,actor){
 if(!paths.length)throw new Error('The pull request has no changed strategy files');
 for(const path of paths){
  const {login}=strategyIdentity(path);
  if(login!==actor.toLowerCase())throw new Error('Only the PR author’s strategy files may be changed');
 }
}
async function main(){
 const files=execFileSync('git',['ls-files','-z','strategies'],{encoding:'utf8'}).split('\0').filter(p=>p.endsWith('.js'));
 for(const path of files){strategyIdentity(path);validateSource(await readFile(path,'utf8'));}
 console.log('Validated '+files.length+' registered strategies');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(error=>{console.error(error.message);process.exitCode=1;});
