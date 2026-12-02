import assert from 'node:assert/strict';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {Script,createContext} from 'node:vm';
import {compileStrategy} from './compile-strategy.mjs';
import {compileTeamStrategy} from './strategy-typescript.mjs';
import {loadTeamStrategy} from './team-repository.mjs';
import {RoundQueue} from '../viewer/round-queue.mjs';
import {createGame,view} from '../multiplayer/tanks-engine.mjs';
const contract=await readFile('strategy-template/battle-code.d.ts','utf8'),starter=await readFile('strategy-template/strategy.ts','utf8');
const source=compileStrategy(starter,contract);assert.doesNotMatch(source,/import |export /);const context=createContext({});new Script(source).runInContext(context);const game=createGame(42,{names:['A','B'],analyses:[{speed:1},{speed:1}]});context.state={...view(game,0),memory:{}};assert.ok(['move','shoot','turn','wait'].includes(new Script('strategy(state)').runInContext(context).type));
for(const invalid of ['function strategy(){return {type:"fly"}}','function strategy(s:import("./battle-code").StrategyState){return {type:"turn",direction:"up"}}','import fs from "node:fs";function strategy(){return {type:"wait"}}','export default function strategy(){return {type:"wait"}}','/// <reference path="/etc/passwd" />\nfunction strategy(){return {type:"wait"}}','function strategy(){import("./battle-code");return {type:"wait"}}','function strategy(s:import("./battle-code").StrategyState){return s.nonexistent}'])assert.throws(()=>compileStrategy(invalid,contract));
assert.throws(()=>compileStrategy(' '.repeat(60001),contract));
// Compile does not execute initializers or strategy bodies.
assert.match(compileStrategy('throw new Error("never execute on compiler host");function strategy():import("./battle-code").Action{return {type:"wait"}}',contract),/never execute/);
assert.match(await compileTeamStrategy(starter),/function strategy/);
// A real bare git fetch reads root strategy.ts at the new main commit. No fork scripts run.
const temp=await mkdtemp(join(tmpdir(),'battle-ts-')),previous={...process.env};
try{
 const repo=join(temp,'repo'),git=(...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8'}).trim();execFileSync('git',['init','-b','main',repo]);git('config','user.email','test@example.test');git('config','user.name','Test');await writeFile(join(repo,'strategy.ts'),starter);git('add','.');git('commit','-m','Typed starter');
 process.env.GIT_CONFIG_COUNT='1';process.env.GIT_CONFIG_KEY_0='url.'+repo+'.insteadOf';process.env.GIT_CONFIG_VALUE_0='https://github.com/test/team.git';
 const team={id:'github-1',name:'test',repository:'https://github.com/test/team'},config={stateDirectory:join(temp,'state')};let loaded=await loadTeamStrategy(config,team);assert.equal(loaded.commit,git('rev-parse','HEAD'));assert.equal(loaded.strategyError,null);assert.equal(loaded.typescriptSource,starter);
 await writeFile(join(repo,'strategy.ts'),'function strategy(){return {type:"invalid"}}');git('commit','-am','Invalid action');const bad=await loadTeamStrategy(config,team);assert.notEqual(bad.commit,loaded.commit);assert.match(bad.strategyError,/not assignable/);assert.match(bad.source,/throw new Error/);
}finally{for(const key of ['GIT_CONFIG_COUNT','GIT_CONFIG_KEY_0','GIT_CONFIG_VALUE_0'])if(previous[key]===undefined)delete process.env[key];else process.env[key]=previous[key];await rm(temp,{recursive:true,force:true});}
const q=new RoundQueue(),round=(id,number,n)=>({id,number,matches:Array.from({length:n},(_,i)=>({id:String(i)}))});const r1=round('one',1,2),r2=round('two',2,3),r3=round('three',3,3);
q.sync({id:'event',rounds:[r1]});assert.equal(q.next().match.id,'0');q.sync({id:'event',rounds:[r1,r2]});assert.deepEqual(q.pending.map(i=>i.number),[1,2,2,2]);q.sync({id:'event',rounds:[r1,r2,r3]});assert.equal(q.pending.length,7);q.sync({id:'event',rounds:[r1,r2,r3]});assert.equal(q.pending.length,7);q.select(r2);assert.equal(q.pending.length,3);q.sync({id:'new',rounds:[]});assert.equal(q.pending.length,0);const late=new RoundQueue();late.sync({id:'event',rounds:[r1,r2,r3]});assert.deepEqual(late.pending.map(i=>i.number),[3,3,3]);
console.log('PASS: typed starter, trusted type-checking, standalone JS, rejected imports/invalid actions, compiler subprocess, real git main fetch/commit updates, compile-error forfeits and uninterrupted round playback queue');
