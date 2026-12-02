import {execFile} from 'node:child_process';
import {access,readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const compiled=fileURLToPath(new URL('../dist/server/compile-strategy.cjs',import.meta.url)),source=fileURLToPath(new URL('./compile-strategy.mjs',import.meta.url));
export async function compileTeamStrategy(typescriptSource,{signal}={}){
 let executable=compiled;try{await access(executable);}catch{executable=source;}
 const contract=await readFile(new URL('../strategy-template/battle-code.d.ts',import.meta.url),'utf8');
 return new Promise((resolve,reject)=>{
  const child=execFile(process.execPath,['--max-old-space-size=128',executable,'--stdin'],{signal,timeout:10000,killSignal:'SIGKILL',maxBuffer:256000},(error,stdout)=>{
   if(error)return reject(new Error(signal?.aborted?'Compilation cancelled':'TypeScript compilation timed out or exceeded limits'));
   try{const result=JSON.parse(stdout);if(!result.ok)throw new Error(result.error);resolve(result.source);}catch(e){reject(new Error(e.message||'Compiler returned invalid output'));}
  });child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify({source:typescriptSource,contract}));
 });
}
