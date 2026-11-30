import {spawn} from 'node:child_process';
export class BotClient {
 constructor({command,args=[],decisionMs=250,startupMs=10000}){
  this.decisionMs=decisionMs;this.startupMs=startupMs;this.pending=null;this.buffer='';this.closed=false;
  this.child=spawn(command,args,{stdio:['pipe','pipe','pipe']});
  this.child.stdout.setEncoding('utf8');
  this.child.stdout.on('data',chunk=>{
   this.buffer+=chunk;
   if(Buffer.byteLength(this.buffer)>65536){this.fail(new Error('Bot output exceeds 64 KB'));return;}
   const newline=this.buffer.indexOf('\n');
   if(newline<0)return;
   const line=this.buffer.slice(0,newline);this.buffer=this.buffer.slice(newline+1);
   if(!this.pending){this.fail(new Error('Unexpected bot output'));return;}
   const pending=this.pending;this.pending=null;clearTimeout(pending.timer);
   try{const result=JSON.parse(line);if(!result.ok)throw new Error(result.error||'Strategy failed');pending.resolve(result);}catch(error){pending.reject(error);}
  });
  this.child.stderr.resume();
  this.child.on('error',error=>this.fail(error));
  this.child.on('exit',()=>this.fail(new Error('Strategy process exited')));
 }
 fail(error){
  this.closed=true;
  if(this.pending){clearTimeout(this.pending.timer);this.pending.reject(error);this.pending=null;}
  this.child.stdin.destroy();this.child.kill('SIGTERM');
 }
 request(message,timeout){
  return new Promise((resolve,reject)=>{
   if(this.closed)return reject(new Error('Strategy unavailable'));
   if(this.pending)return reject(new Error('Concurrent bot request'));
   const timer=setTimeout(()=>this.fail(new Error('Strategy deadline exceeded')),timeout);
   this.pending={resolve,reject,timer};
   this.child.stdin.write(JSON.stringify(message)+'\n',error=>{if(error)this.fail(error);});
  });
 }
 init(source,seed){return this.request({type:'init',source,seed},this.startupMs);}
 tick(state){return this.request({type:'tick',state},this.decisionMs);}
 close(){this.fail(new Error('Bot stopped'));}
}
