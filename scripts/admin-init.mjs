import {randomBytes,scryptSync} from 'node:crypto';
import {writeFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
const directory=resolve(process.argv[2]||'.'),origin=process.argv[3]||'https://codegames.ddev.site';
const password=randomBytes(24).toString('base64url'),salt=randomBytes(16).toString('hex');
await mkdir(directory,{recursive:true});
await writeFile(directory+'/admin-auth.json',JSON.stringify({username:'admin',salt,hash:scryptSync(password,salt,32).toString('hex'),origin},null,2)+'\n',{mode:0o600,flag:'wx'});
await writeFile(directory+'/initial-admin-access.txt','URL: '+origin+'/admin/\nUsername: admin\nPassword: '+password+'\n',{mode:0o600,flag:'wx'});
console.log('Created administrator credentials. Read initial-admin-access.txt privately.');
