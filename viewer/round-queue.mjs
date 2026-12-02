/** A page starts with the latest round, then appends new rounds without interrupting playback. */
export class RoundQueue {
 constructor(){this.eventId=null;this.seen=new Set();this.pending=[];}
 sync(summary){
  const reset=this.eventId!==summary.id;if(reset){this.eventId=summary.id;this.seen.clear();this.pending=[];}
  const rounds=reset?summary.rounds.slice(-1):summary.rounds.filter(r=>!this.seen.has(r.id));
  for(const r of summary.rounds)this.seen.add(r.id);
  for(const round of rounds)this.pending.push(...this.items(round));return reset;
 }
 items(round){return round.matches.map((match,index)=>({roundId:round.id,number:round.number,match,index,total:round.matches.length}));}
 select(round){this.pending=this.items(round);}
 next(){return this.pending.shift();}
}
