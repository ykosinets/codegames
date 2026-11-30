import {create,games,assess,record,snapshot,validAction} from '../multiplayer/engines.mjs';
import * as fight from '../fighting/engine.mjs';
import {buildSchedule,resultFromDuel,standings} from '../fighting/tournament.mjs';
import {BotClient} from './bot-client.mjs';
const internalKind={capture:'doom',tanks:'tanks',snake:'snake'};
export async function playMatch(kind,players,seed,options){
 const sources=players.map(p=>p.source),names=players.map(p=>p.name),isFight=kind==='fight';
 const engine=isFight?fight:games[internalKind[kind]].engine;
 const rated=sources.map(source=>{try{return assess(source);}catch{return null;}});
 const game=isFight?fight.createGame(seed,{names,analyses:rated}):create(internalKind[kind],seed,names,sources,options.rotation||0);
 const frames=[isFight?fight.snapshot(game):snapshot(game)];
 const bots=players.map(()=>new BotClient(options.bot));
 let failures=[];
 try{
  const initialized=await Promise.allSettled(bots.map((bot,i)=>rated[i]?bot.init(sources[i],seed+i*7919):Promise.reject(new Error('Invalid strategy source'))));
  failures=initialized.map(result=>result.status==='rejected'?result.reason.message:null);
  while(!game.done){
   const outcomes=await Promise.allSettled(bots.map((bot,i)=>{
    const alive=isFight?game.players[i].hp>0:game.players[i].alive;
    if(failures[i]||!alive)return Promise.resolve(null);
    return bot.tick(engine.view(game,i));
   }));
   outcomes.forEach((result,i)=>{
    if(result.status==='rejected')failures[i]=result.reason.message;
    else if(result.value&&!(isFight?fight.ACTIONS.includes(result.value.action?.type):validAction(internalKind[kind],result.value.action)))failures[i]='Invalid action';
    if(failures[i])bots[i].close();
   });
   if(isFight&&failures.some(Boolean)){
    game.done=true;game.reason='strategy error';game.winner=failures.every(Boolean)?null:failures[0]?1:0;game.errors=[...failures];
    // The existing replay importer reconstructs zero-turn forfeits from errors.
    break;
   }
   const actions=outcomes.map((result,i)=>failures[i]?{type:'forfeit',reason:failures[i].slice(0,500)}:result.value?.action||(isFight?{type:'rest'}:kind==='snake'?{turn:'forward'}:{type:'wait'}));
   engine.step(game,actions);
   game.decisions.forEach((decision,i)=>decision.state.memory=outcomes[i].value?.memoryBefore||{});
   frames.push(isFight?fight.snapshot(game):snapshot(game));
  }
  return {game,replay:isFight?fight.exportReplay(game,sources,frames):record(game,sources,frames),failures};
 }finally{bots.forEach(bot=>bot.close());}
}
export async function playLeague(kind,players,seed,options,onMatch){
 if(players.length<2)return {status:'skipped',reason:'At least two registered strategies are needed',players:players.map(({name})=>name)};
 if(kind==='fight'){
  const roster=players.map(p=>({id:p.name,name:p.name})),schedule=buildSchedule(roster),results=[];
  for(const [index,match]of schedule.entries()){
   const pair=[match.leftId,match.rightId].map(id=>players.find(p=>p.name===id));
   const played=await playMatch(kind,pair,(seed+Math.imul(index,7919))>>>0,options);
   const replayFile=await onMatch(index,played);
   results.push({...resultFromDuel(match,played.game.winner),replay:replayFile,reason:played.game.reason,turns:played.game.tick});
  }
  const table=standings(roster,schedule,results);
  return {status:'complete',format:'round-robin',players:roster.map(p=>p.name),standings:table.rows,winners:table.winnerIds,matches:results};
 }
 const wins=players.map(()=>0),matches=[],limit=Math.max(20,players.length*6);
 for(let index=0;index<limit&&!wins.some(n=>n>=3);index++){
  const played=await playMatch(kind,players,(seed+Math.imul(index,7919))>>>0,{...options,rotation:index%players.length});
  const replayFile=await onMatch(index,played),winner=played.game.winner;
  if(winner!==null)wins[winner]++;
  matches.push({replay:replayFile,winner:winner===null?null:players[winner].name,reason:played.game.reason,turns:played.game.tick});
 }
 const winner=wins.findIndex(n=>n>=3);
 return {status:winner>=0?'complete':'draw-limit',format:'first-to-three',players:players.map(p=>p.name),standings:players.map((p,i)=>({name:p.name,points:wins[i]})),winners:winner>=0?[players[winner].name]:[],matches};
}
