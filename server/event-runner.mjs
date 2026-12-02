import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createEventManager} from './event.mjs';
const config=process.env.CODEGAMES_CONFIG?JSON.parse(await readFile(process.env.CODEGAMES_CONFIG,'utf8')):{stateDirectory:resolve('state'),bot:{command:process.execPath,args:[resolve('server/bot.mjs')],startupMs:10000,decisionMs:1000}};
const manager=createEventManager({...config,eventDaemon:true});await manager.startClock();
console.log('Battle Code event runner ready');
let stopping=false;async function stop(){if(stopping)return;stopping=true;manager.close();await manager.wait();process.exit(0);}process.on('SIGTERM',stop);process.on('SIGINT',stop);
