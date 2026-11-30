import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {reminderFor,setupBattleNotifications} from './notifications.mjs';
const epoch=Date.parse('2026-11-30T12:00:00Z'),base={serverNow:epoch,nextRunAt:epoch+60000,notificationLeadSeconds:30,activeGame:'tanks'};
assert.equal(reminderFor(base,epoch+29999),null);
assert.match(reminderFor(base,epoch+30000).body,/30 seconds/);
assert.equal(reminderFor(base,epoch+60000),null);
assert.equal(reminderFor(base,epoch+61000),null);
assert.equal(reminderFor({...base,activeGame:'unknown'},epoch+40000),null);
assert.equal(reminderFor({...base,notificationLeadSeconds:'30'},epoch+40000),null);
assert.match(reminderFor({...base,notificationLeadSeconds:45},epoch+15000).body,/45 seconds/);
const settle=async()=>{for(let i=0;i<4;i++)await setImmediate();};
function fixture({permission='granted',storage=new Map(),schedule=base,clockSkew=0,supported=true}={}){
 const notices=[],intervals=new Map(),listeners=new Map(),button={},status={};let now=epoch+clockSkew,requests=0,fetches=0,fail=false,throwNotification=false;
 class FakeNotification{
  static permission=permission;
  static async requestPermission(){requests++;this.permission='granted';return this.permission;}
  constructor(title,options){if(throwNotification)throw new Error('Unsupported constructor');notices.push({title,...options});}
 }
 const environment={Notification:supported?FakeNotification:undefined,isSecureContext:true,Date:{now:()=>now},navigator:{locks:{request:async(_key,callback)=>callback()}},localStorage:{getItem:key=>storage.get(key),setItem:(key,value)=>storage.set(key,value)},fetch:async()=>{fetches++;if(fail)throw new Error('offline');return {ok:true,json:async()=>({...schedule,serverNow:now-clockSkew})};},setInterval:(callback,delay)=>{intervals.set(delay,callback);return delay;},clearInterval:id=>intervals.delete(id),addEventListener:(event,cb)=>listeners.set(event,cb),removeEventListener:event=>listeners.delete(event),document:{addEventListener(){},removeEventListener(){}},focus(){}};
 const stop=setupBattleNotifications({button,status,environment});
 return {button,status,notices,stop,intervals,listeners,api:FakeNotification,get requests(){return requests;},get fetches(){return fetches;},advance:value=>now=epoch+clockSkew+value,offline:()=>fail=true,breakNotifications:()=>throwNotification=true,tick:async()=>{intervals.get(1000)?.();await settle();},sync:async()=>{intervals.get(15000)?.();await settle();}};
}
// Clock correction, threshold, no reload or cross-tab duplicates, custom lead and permissions.
const storage=new Map(),first=fixture({clockSkew:90000,storage});await settle();
assert.equal(first.notices.length,0);first.advance(29999);await first.tick();assert.equal(first.notices.length,0);
first.advance(30000);await first.tick();assert.equal(first.notices.length,1);assert.match(first.notices[0].body,/30 seconds/);
await first.tick();assert.equal(first.notices.length,1);
const second=fixture({storage,schedule:base});second.advance(30000);await settle();await second.sync();await second.tick();assert.equal(second.notices.length,0);
first.stop();second.stop();assert.equal(first.intervals.size,0);assert.equal(first.listeners.size,0);
const prompt=fixture({permission:'default'});await settle();assert.equal(prompt.requests,0);assert.equal(prompt.fetches,0);assert.equal(prompt.button.disabled,false);
await prompt.button.onclick();assert.equal(prompt.requests,1);assert.equal(prompt.button.disabled,true);assert.equal(prompt.fetches,1);prompt.stop();
const denied=fixture({permission:'denied'});await settle();assert.equal(denied.requests,0);assert.equal(denied.fetches,0);assert.equal(denied.button.disabled,true);assert.match(denied.status.textContent,/blocked/);denied.stop();
const unavailable=fixture({supported:false});await settle();assert.equal(unavailable.fetches,0);assert.match(unavailable.status.textContent,/unavailable/);unavailable.stop();
const custom=fixture({schedule:{...base,notificationLeadSeconds:45}});await settle();custom.advance(15000);await custom.tick();assert.match(custom.notices[0].body,/45 seconds/);custom.stop();
const stale=fixture();await settle();stale.advance(50000);await stale.tick();assert.equal(stale.notices.length,0);stale.stop();
const offline=fixture();await settle();offline.offline();offline.advance(30000);await offline.sync();await offline.tick();assert.equal(offline.notices.length,0);assert.match(offline.status.textContent,/unavailable/);offline.stop();
const revoked=fixture();await settle();revoked.api.permission='denied';revoked.advance(30000);await revoked.tick();assert.equal(revoked.notices.length,0);revoked.stop();
const unsupportedConstructor=fixture();await settle();unsupportedConstructor.breakNotifications();unsupportedConstructor.advance(30000);await unsupportedConstructor.tick();assert.equal(unsupportedConstructor.notices.length,0);assert.match(unsupportedConstructor.status.textContent,/could not display/);unsupportedConstructor.stop();
console.log('PASS: configurable reminder timing, server clock correction, expiry/stale/offline suppression, reload/tab deduplication, click-only permission requests, denied/unsupported/revoked permission handling and cleanup');
