import {analyzeStrategy} from './complexity.mjs';
export const ACTIONS=['punch','kick','block','dodge','rest'];
export const RULES={version:3,maxHp:100,turnLimit:200,punch:12,kick:18,rest:6,criticalMultiplier:1.75,punchDodgeChance:.55,restVulnerability:1.25,blockCounter:5,blockDamageMultiplier:.2};
export const PLAYER_NAMES=['Max','Robin','Alex','Sam','Charlie','Taylor','Morgan','Jordan','Casey','Riley'];
export const clone=value=>JSON.parse(JSON.stringify(value));
export const snapshot=clone;
export function pickNames(seed){const a=(seed>>>0)%10,b=(a+1+((seed>>>4)%9))%10;return [PLAYER_NAMES[a],PLAYER_NAMES[b]];}
export function validNames(v){return Array.isArray(v)&&v.length===2&&v.every(n=>typeof n==='string'&&/^[a-z0-9][a-z0-9 -]{0,38}$/i.test(n))&&v[0].toLowerCase()!==v[1].toLowerCase();}
export function bestOfFive(results){const wins=[0,1].map(i=>results.filter(r=>r.winner===i).length),winner=wins[0]>=3?0:wins[1]>=3?1:null;return {wins,winner,done:winner!==null,draws:results.filter(r=>r.winner===null).length};}
export function rng(seed){let a=seed>>>0;return()=>{a+=0x6D2B79F5;let t=Math.imul(a^a>>>15,1|a);t^=t+Math.imul(t^t>>>7,61|t);return ((t^t>>>14)>>>0)/4294967296;};}
const minimal=analyzeStrategy("function strategy(){return {type:'punch'}}");
export function createGame(seed,{names=pickNames(seed),swapped=false,analyses=[minimal,minimal],replayVersion=3,considerComplexity=true}={}){
 if(!validNames(names))throw new Error('Use two distinct names or GitHub handles, 1–39 characters');
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw new Error('Seed must be an unsigned integer');
 if(typeof considerComplexity!=='boolean')throw new Error('Invalid complexity setting');
 return {version:replayVersion,considerComplexity,seed,swapped,names:[...names],tick:0,players:[0,1].map(id=>({id,hp:100,analysis:analyses[id]?{...clone(analyses[id]),...(!considerComplexity?{critChance:.35}:{})}:null,lastAction:null,history:[],damage:0,healed:0,criticals:0,dodged:0,invalid:0})),events:[],effects:[],decisions:[],done:false,winner:null,reason:null};
}
export function view(g,id){const p=g.players[id],e=g.players[1-id];const expose=p=>({id:p.id,name:g.names[p.id],hp:p.hp,lastAction:p.lastAction,history:p.history.slice(-8),critChance:p.analysis?.critChance??0,complexity:p.analysis?.score??null});return {tick:g.tick,self:expose(p),enemy:expose(e)};}
export function roll(g,id,kind){const slot=g.swapped?1-id:id;return rng((g.seed^Math.imul(g.tick,0x9e3779b1)^Math.imul(slot+1,0x85ebca6b)^Math.imul(kind,0xc2b2ae35))>>>0)();}
export function step(g,actions){
 if(g.done)return g;
 const before=g.players.map((_,i)=>view(g,i));g.tick++;g.events=[];g.effects=[];
 g.decisions=g.players.map((p,id)=>({id,state:before[id],action:clone(actions[id]??{}),accepted:true,outcome:[]}));
 const log=(id,text)=>{g.events.push({tick:g.tick,id,text});g.decisions[id].outcome.push(text);};
 const types=actions.map((a,id)=>{if(!ACTIONS.includes(a?.type)){g.decisions[id].accepted=false;g.players[id].invalid++;log(id,'Rejected: choose punch, kick, block, dodge or rest');return 'invalid';}return a.type;});
 g.players.forEach((p,i)=>{p.lastAction=types[i];p.history.push(types[i]);if(types[i]==='rest'){const amount=Math.min(RULES.rest,100-p.hp);p.hp+=amount;p.healed+=amount;g.effects.push({type:'heal',id:i,amount});log(i,'Rested: +'+amount+' HP');}else log(i,types[i]==='invalid'?'No action':types[i][0].toUpperCase()+types[i].slice(1));});
 const damage=[0,0];
 for(let id=0;id<2;id++){
  const type=types[id];if(!['punch','kick'].includes(type))continue;
  const defender=1-id,defense=types[defender],critRoll=roll(g,id,1),evasionRoll=roll(g,id,2),chance=g.players[id].analysis?.critChance??0;
  const evaded=defense==='dodge'&&(type==='kick'||evasionRoll<RULES.punchDodgeChance);
  const critical=!evaded&&critRoll<chance;
  const multiplier=(critical?RULES.criticalMultiplier:1)*(defense==='block'?(g.version<3?(type==='punch'?.25:.65):RULES.blockDamageMultiplier):1)*(defense==='rest'?RULES.restVulnerability:1);
  const amount=evaded?0:Math.ceil(RULES[type]*multiplier);damage[defender]+=amount;
  if(evaded)g.players[defender].dodged++;if(critical)g.players[id].criticals++;
  g.players[id].damage+=amount;
  const counter=defense==='block'?RULES.blockCounter:g.version===1&&evaded?6:0;
  if(counter){damage[id]+=counter;g.players[defender].damage+=counter;g.effects.push({type:'counter',id:defender,target:id,damage:counter,action:defense});log(defender,(evaded?'Dodge':'Block')+' counter: '+counter+' damage');}
  g.effects.push({type:'attack',id,target:defender,action:type,damage:amount,critical,evaded,blocked:defense==='block',critRoll,critChance:chance,evasionRoll});
  log(id,evaded?'Attack dodged':(critical?'CRITICAL! ':'')+amount+' damage'+(defense==='block'?' through block':'')+(defense==='rest'?' against rest':''));
 }
 g.players.forEach((p,i)=>p.hp=Math.max(0,p.hp-damage[i]));
 if(g.players.some(p=>p.hp===0)){g.done=true;g.winner=g.players[0].hp===0&&g.players[1].hp===0?null:g.players[0].hp===0?1:0;g.reason=g.winner===null?'double knockout':'knockout';}
 else if(g.tick>=RULES.turnLimit){g.done=true;g.winner=g.players[0].hp===g.players[1].hp?null:g.players[0].hp>g.players[1].hp?0:1;g.reason='turn limit';}
 return g;
}
export function exportReplay(g,sources,frames){return {format:'codegames-fighting-replay',version:g.version,considerComplexity:g.considerComplexity??true,seed:g.seed,swapped:g.swapped,names:[...g.names],sources:[...sources],analyses:g.players.map(p=>clone(p.analysis)),termination:g.reason==='strategy error'?{winner:g.winner,errors:g.errors}:null,turns:frames.slice(1).map(f=>({actions:f.decisions.map(d=>clone(d.action)),memory:f.decisions.map(d=>clone(d.state.memory??{}))}))};}
export function importReplay(data){
 if(data?.format!=='codegames-fighting-replay'||![1,2,3].includes(data.version)||!Array.isArray(data.sources)||data.sources.length!==2||!data.sources.every(s=>typeof s==='string'&&s.length<=60000)||!Array.isArray(data.turns)||data.turns.length>200)throw new Error('Invalid fighting replay');
 // Parse source only. Imported strategy code is never executed.
 const analyses=data.sources.map((source,i)=>{try{return analyzeStrategy(source);}catch(error){if(data.termination?.errors?.[i])return null;throw error;}});
 const game=createGame(data.seed,{names:data.names,swapped:!!data.swapped,analyses,replayVersion:data.version,considerComplexity:data.considerComplexity??true}),frames=[snapshot(game)];
 for(const turn of data.turns){if(game.done||!Array.isArray(turn.actions)||turn.actions.length!==2||turn.actions.some(a=>!ACTIONS.includes(a?.type)))throw new Error('Invalid fighting replay turn');step(game,turn.actions);game.decisions.forEach((d,i)=>d.state.memory=clone(turn.memory?.[i]??{}));frames.push(snapshot(game));}
 if(data.termination){if(![null,0,1].includes(data.termination.winner))throw new Error('Invalid replay result');game.done=true;game.reason='strategy error';game.winner=data.termination.winner;game.errors=clone(data.termination.errors??[]);frames[frames.length-1]=snapshot(game);}
 return {game,frames,sources:[...data.sources]};
}
