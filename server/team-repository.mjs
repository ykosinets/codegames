import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdir} from 'node:fs/promises';
import {join} from 'node:path';
const exec=promisify(execFile);
export function normalizeRepository(value){const match=/^https:\/\/github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)\/?$/.exec(value?.trim()||'');if(!match||match[1].startsWith('-')||match[2].startsWith('-'))throw new Error('Use a public https://github.com/owner/repository URL');return 'https://github.com/'+match[1]+'/'+match[2].replace(/\.git$/,'');}
export async function loadTeamStrategy(config,team,{signal}={}){
 const repository=normalizeRepository(team.repository),folder=join(config.stateDirectory,'events','repositories',team.id+'.git');await mkdir(folder,{recursive:true});
 const options={signal,timeout:45000,maxBuffer:1024*1024,env:{...process.env,GIT_TERMINAL_PROMPT:'0'}};
 const git=async(...args)=>(await exec('git',['--git-dir',folder,...args],options)).stdout.trim();
 try{await git('rev-parse','--is-bare-repository');}catch{await exec('git',['init','--bare',folder],options);}
 try{await git('fetch','--depth=1','--no-tags',repository+'.git','refs/heads/main');}catch{throw new Error(team.name+': cannot fetch main. Check that the repository is public and has a main branch.');}
 const commit=await git('rev-parse','FETCH_HEAD');if(!/^[a-f0-9]{40}$/.test(commit))throw new Error('Invalid fetched commit');
 let source,strategyError=null;
 try{const object=commit+':strategy.js',size=Number(await git('cat-file','-s',object));if(!Number.isSafeInteger(size)||size>60000)throw new Error('strategy.js exceeds 60 KB');source=(await exec('git',['--git-dir',folder,'show',object],options)).stdout;}
 catch{strategyError='Missing or oversized strategy.js at repository root';source='function strategy(){throw new Error("Missing or oversized strategy.js at repository root")}';}
 return {...team,repository,commit,source,strategyError};
}
