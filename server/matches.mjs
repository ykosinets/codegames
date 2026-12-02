import {balancedGroups} from './settings.mjs';
import {create,games,assess,record,snapshot,validAction} from '../multiplayer/engines.mjs';
import * as fight from '../fighting/engine.mjs';
import {buildSchedule,resultFromDuel,standings} from '../fighting/tournament.mjs';
import {BotClient} from './bot-client.mjs';
const internalKind={capture:'doom',tanks:'tanks',snake:'snake'};
export async function playMatch(kind,players,seed,options){
 const sources=players.map(p=>p.source),names=players.map(p=>p.name),isFight=kind==='fight';
 const engine=isFight?fight:games[internalKind[kind]].engine;
 const rated=sources.map(source=>{try{return assess(source);}catch{return null;}});
 const considerComplexity=options.considerComplexity??true;
 const game=isFight?fight.createGame(seed,{names,analyses:rated,considerComplexity}):create(internalKind[kind],seed,names,sources,options.rotation||0,undefined,undefined,undefined,considerComplexity);
 const frames=[isFight?fight.snapshot(game):snapshot(game)];
 if(options.signal?.aborted)throw new Error('Round cancelled');
 const bots=players.map(()=>new BotClient(options.bot));
 const abort=()=>bots.forEach(bot=>bot.close());options.signal?.addEventListener('abort',abort,{once:true});
 let failures=[];
 try{
  const initialized=await Promise.allSettled(bots.map((bot,i)=>rated[i]?bot.init(sources[i],seed+i*7919):Promise.reject(new Error('Invalid strategy source'))));
  failures=initialized.map(result=>result.status==='rejected'?result.reason.message:null);
  while(!game.done){
   if(options.signal?.aborted)throw new Error('Round cancelled');
   const outcomes=await Promise.allSettled(bots.map((bot,i)=>{
    const alive=isFight?game.players[i].hp>0:game.players[i].alive;
    if(failures[i]||!alive)return Promise.resolve(null);
    return bot.tick(engine.view(game,i));
   }));
   if(options.signal?.aborted)throw new Error('Round cancelled');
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
 }finally{options.signal?.removeEventListener('abort',abort);bots.forEach(bot=>bot.close());}
}
export async function playLeague(kind,players,seed,options,onMatch,runMatch=playMatch){
 const maximum=options.maxPlayersPerSession??players.length;
 if(kind!=='fight'&&maximum>0&&players.length>maximum)return playGroupedTournament(kind,players,seed,options,onMatch,runMatch);
 const winsToWin=options.winsToWin??3;
 if(players.length<2)return {status:'skipped',reason:'At least two registered strategies are needed',players:players.map(({name})=>name)};
 if(kind==='fight'){
  const roster=players.map(p=>({id:p.name,name:p.name})),schedule=buildSchedule(roster),results=[];
  for(const [index,match]of schedule.entries()){
   const pair=[match.leftId,match.rightId].map(id=>players.find(p=>p.name===id));
   const played=await runMatch(kind,pair,(seed+Math.imul(index,7919))>>>0,options);
   const replayFile=await onMatch(index,played);
   results.push({...resultFromDuel(match,played.game.winner),replay:replayFile,reason:played.game.reason,turns:played.game.tick});
  }
  const table=standings(roster,schedule,results);
  return {status:'complete',format:'round-robin',players:roster.map(p=>p.name),standings:table.rows,winners:table.winnerIds,matches:results};
 }
 const wins=players.map(()=>0),matches=[],limit=Math.max(20,players.length*winsToWin*2);
 for(let index=0;index<limit&&!wins.some(n=>n>=winsToWin);index++){
  const offset=index%players.length,ordered=options.rotatePlayerOrder?players.slice(offset).concat(players.slice(0,offset)):players;
  const played=await runMatch(kind,ordered,(seed+Math.imul(index,7919))>>>0,{...options,rotation:options.rotatePlayerOrder?0:index%players.length});
  const replayFile=await onMatch(index,played,{players:ordered,round:1});
  const winner=played.game.winner===null?null:players.findIndex(p=>p.name===ordered[played.game.winner].name);
  if(winner!==null)wins[winner]++;
  matches.push({replay:replayFile,winner:winner===null?null:players[winner].name,reason:played.game.reason,turns:played.game.tick});
 }
 const winner=wins.findIndex(n=>n>=winsToWin);
 return {status:winner>=0?'complete':'draw-limit',format:'first-to-wins',winsToWin,players:players.map(p=>p.name),standings:players.map((p,i)=>({name:p.name,points:wins[i]})),winners:winner>=0?[players[winner].name]:[],matches};
}

async function playGroupedTournament(kind,players,seed,options,onMatch,runMatch){
 const sessions=[],matches=[];let remaining=[...players],round=0,matchIndex=0;
 // Seeded shuffling gives each run its own reproducible group assignment.
 let randomSeed=seed>>>0;
 const random=()=>{randomSeed=(Math.imul(randomSeed,1664525)+1013904223)>>>0;return randomSeed/4294967296;};
 for(let i=remaining.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[remaining[i],remaining[j]]=[remaining[j],remaining[i]];}
 while(remaining.length>1){
  round++;const next=[];
  for(const group of balancedGroups(remaining,options.maxPlayersPerSession)){
   if(group.length===1){next.push(group[0]);sessions.push({round,players:[group[0].name],status:'bye',winners:[group[0].name]});continue;}
   const result=await playLeague(kind,group,(seed+Math.imul(sessions.length+1,104729))>>>0,{...options,maxPlayersPerSession:group.length},async(_index,played,metadata)=>{
    const file=await onMatch(matchIndex++,played,{...metadata,round});return file;
   },runMatch);
   sessions.push({round,...result});matches.push(...result.matches);
   if(result.status!=='complete'||result.winners.length!==1)return {status:'draw-limit',format:'group-elimination',players:players.map(p=>p.name),winners:[],standings:players.map(p=>({name:p.name,points:matches.filter(m=>m.winner===p.name).length})),matches,sessions};
   next.push(group.find(p=>p.name===result.winners[0]));
  }
  remaining=next;
 }
 return {status:'complete',format:'group-elimination',players:players.map(p=>p.name),winners:remaining.map(p=>p.name),standings:players.map(p=>({name:p.name,points:matches.filter(m=>m.winner===p.name).length})),matches,sessions};
}
