import {readFile,writeFile,mkdir,access} from 'node:fs/promises';
import {execFileSync,spawn} from 'node:child_process';
import {resolve} from 'node:path';
const directory=resolve('.local-admin/native'),origin='http://localhost:4173';
await mkdir(directory,{recursive:true});
try{await access(directory+'/admin-auth.json');}catch{execFileSync(process.execPath,['scripts/admin-init.mjs',directory,origin],{stdio:'inherit'});}
const configPath=directory+'/config.json';
await writeFile(configPath,JSON.stringify({stateDirectory:resolve('state/native'),bot:{command:process.execPath,args:[resolve('server/bot.mjs')],startupMs:10000,decisionMs:1000}}),{mode:0o600});
const env={...process.env,CODEGAMES_CONFIG:configPath,CODEGAMES_ADMIN_AUTH:directory+'/admin-auth.json',PORT:'4173'};
// Web and strategy execution stay in separate processes, as in DDEV/production.
const children=['server/admin.mjs','server/event-runner.mjs'].map(file=>spawn(process.execPath,[file],{env,stdio:'inherit'}));
let stopping=false;
function stop(code){if(stopping)return;stopping=true;for(const child of children)child.kill('SIGTERM');Promise.all(children.map(child=>child.exitCode!==null?undefined:new Promise(r=>child.once('exit',r)))).then(()=>process.exit(code));setTimeout(()=>{for(const child of children)child.kill('SIGKILL');process.exit(code);},5000).unref();}
for(const child of children){child.on('error',e=>{console.error(e.message);stop(1);});child.on('exit',code=>{if(!stopping)stop(code||1);});}
process.on('SIGINT',()=>stop(0));process.on('SIGTERM',()=>stop(0));
console.log('Projector: '+origin+'\nAdmin: '+origin+'/admin/\nRead credentials privately in .local-admin/native/initial-admin-access.txt\nPress Ctrl+C to stop both services.');
