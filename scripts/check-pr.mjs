import {readFile} from 'node:fs/promises';
import {strategyIdentity,validateOwnership,validateSource} from './validate-strategies.mjs';
const event=JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH,'utf8'));
const pr=event.pull_request,repository=event.repository.full_name;
if(!pr)throw new Error('Expected a pull request event');
const headers={Accept:'application/vnd.github+json',Authorization:'Bearer '+process.env.GITHUB_TOKEN,'X-GitHub-Api-Version':'2022-11-28'};
async function api(path){const response=await fetch('https://api.github.com'+path,{headers});if(!response.ok)throw new Error('GitHub API '+response.status);return response.json();}
const files=[];
for(let page=1;;page++){
 const batch=await api('/repos/'+repository+'/pulls/'+pr.number+'/files?per_page=100&page='+page);
 files.push(...batch);if(batch.length<100)break;
}
const strategyFiles=files.filter(file=>file.filename.startsWith('strategies/')||file.previous_filename?.startsWith('strategies/'));
if(files.length!==strategyFiles.length){
 const permission=await api('/repos/'+repository+'/collaborators/'+encodeURIComponent(pr.user.login)+'/permission');
 if(!['admin','maintain'].includes(permission.permission))throw new Error('Participant PRs may only change their strategy files');
}
if(strategyFiles.length)validateOwnership(strategyFiles.flatMap(file=>file.previous_filename?[file.filename,file.previous_filename]:[file.filename]),pr.user.login);
for(const file of strategyFiles){
 strategyIdentity(file.filename);
 if(file.status==='removed')continue;
 const blob=await api('/repos/'+repository+'/git/blobs/'+file.sha);
 if(blob.size>60000)throw new Error('Strategy exceeds 60,000 bytes');
 validateSource(Buffer.from(blob.content,'base64').toString('utf8'));
}
console.log('Ownership and syntax passed for @'+pr.user.login);
