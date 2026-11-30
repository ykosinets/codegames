// Only the newest published run containing battles is selectable by public viewers.
// Replay paths stay internal; the client receives series-bound numeric IDs and labels.
export function latestSeries(index){
 for(const run of index.runs||[]){
  const battles=[];let showSelector=false;
  for(const [kind,game]of Object.entries(run.games||{})){
   const matches=game.matches||[],grouped=game.format==='group-elimination',duelTournament=game.format==='round-robin'&&game.players?.length>2;
   const rounds=new Map(),counts=new Map();
   for(const session of game.sessions||[])for(const match of session.matches||[])rounds.set(match.replay,session.round);
   matches.forEach((match,i)=>{
    const round=rounds.get(match.replay)??match.round??Number(/^r(\d+)-/.exec(match.matchId||'')?.[1]||1);
    const number=(counts.get(round)||0)+1;counts.set(round,number);
    battles.push({id:String(battles.length),file:match.replay,kind,label:grouped||duelTournament?'Round '+round+' · Battle '+number:'Battle '+(i+1)});
   });
   if(matches.length&&(grouped||duelTournament||(game.winsToWin??run.settings?.winsToWin??3)>1))showSelector=true;
  }
  if(battles.length)return {id:run.slot,battles,showSelector};
 }
 return null;
}
