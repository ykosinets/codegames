import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {compileTeamStrategy} from './strategy-typescript.mjs';
const exec=promisify(execFile);
export function normalizeRepository(value){const match=/^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)\/?$/.exec(value?.trim()||'');if(!match||match[1].startsWith('-')||match[2].startsWith('-'))throw new Error('Use a public https://github.com/owner/repository URL');return 'https://github.com/'+match[1]+'/'+match[2].replace(/\.git$/,'');}
export async function loadTeamStrategy(config,team,{signal}={}){
 const repository=normalizeRepository(team.repository),folder=join(config.stateDirectory,'events','repositories',team.id+'.git');await mkdir(folder,{recursive:true});
 const options={signal,timeout:45000,maxBuffer:1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}};
 const git=async(...args)=>(await exec('git',['--git-dir',folder,...args],options)).stdout.trim();
 try{await git('rev-parse','--is-bare-repository');}catch{await exec('git',['init','--bare',folder],options);}
 try{await git('fetch','--depth=1','--no-tags',repository+'.git','refs/heads/main');}catch{throw new Error(team.name+': cannot fetch main. Check that the repository is public and has a main branch.');}
 const commit=await git('rev-parse','FETCH_HEAD');if(!/^[a-f0-9]{40}$/.test(commit))throw new Error('Invalid fetched commit');
 let source,typescriptSource=null,strategyError=null;
 try{
  const object=commit+':strategy.ts',size=Number(await git('cat-file','-s',object));if(!Number.isSafeInteger(size)||size>60000)throw new Error('strategy.ts exceeds 60 KB');
  typescriptSource=(await exec('git',['--git-dir',folder,'show',object],options)).stdout;
  source=await compileTeamStrategy(typescriptSource,{signal});
 }catch(e){
  if(signal?.aborted)throw e;
  strategyError=typescriptSource===null?'Missing or oversized strategy.ts at repository root':e.message;
  source='function strategy(){throw new Error('+JSON.stringify(strategyError.slice(0,500))+')}';
 }
 return {...team,repository,commit,typescriptSource,source,strategyError};

}

export const templateRepository='https://github.com/ykosinets/battle-code-strategy';
export async function discoverTeams({signal,request=fetch}={}){
 const teams=[],owners=new Set();
 for(let page=1;;page++){
  const response=await request('https://api.github.com/repos/ykosinets/battle-code-strategy/forks?per_page=100&page='+page,{headers:{Accept:'application/vnd.github+json','User-Agent':'Battle-Code'},signal:signal?AbortSignal.any([signal,AbortSignal.timeout(10000)]):AbortSignal.timeout(10000)});
  if(!response.ok)throw new Error('Cannot discover GitHub forks (HTTP '+response.status+')');
  const forks=await response.json();if(!Array.isArray(forks))throw new Error('Invalid GitHub fork response');
  for(const fork of forks){
   const name=fork.owner?.login;
   if(fork.private||!fork.fork||!Number.isSafeInteger(fork.id)||typeof name!=='string'||!/^[A-Za-z0-9-]{1,39}$/.test(name)||owners.has(name.toLowerCase()))continue;
   owners.add(name.toLowerCase());teams.push({id:'github-'+fork.id,name,repository:normalizeRepository(fork.html_url)});
  }
  if(forks.length<100)break;
 }
 return teams.sort((a,b)=>a.name.localeCompare(b.name));
}
