import {readFile,access} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {createAdminServer} from '../server/admin.mjs';
const directory=resolve('.local-admin');
try{await access(directory+'/admin-auth.json');}catch{execFileSync(process.execPath,['scripts/admin-init.mjs',directory,'https://codegames.ddev.site'],{stdio:'inherit'});}
const auth=JSON.parse(await readFile(directory+'/admin-auth.json','utf8'));
createAdminServer({stateDirectory:resolve('state')},auth).listen(4190,'127.0.0.1',()=>console.log('Local admin ready. Credentials: .local-admin/initial-admin-access.txt'));
