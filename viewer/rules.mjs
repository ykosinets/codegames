import {RULES as tanks} from '../multiplayer/tanks-engine.mjs';
import {RULES as capture} from '../multiplayer/doom-engine.mjs';
import {RULES as snake} from '../multiplayer/snake-engine.mjs';
import {RULES as fight} from '../fighting/engine.mjs';
export function gameRules(kind,frame={}){
 const limit=fallback=>Number.isSafeInteger(frame.turnLimit)?frame.turnLimit:fallback;
 if(kind==='tanks')return {title:'Battle Code rules',intro:'Protect your headquarters and be the last tank standing.',items:[
  'Each turn allows one action: turn, move one cell forward, shoot or wait. Turning before moving or shooting takes a separate turn.',
  'All players decide from the start-of-turn state. Movement resolves before shots, so entering a firing lane can cause a hit that same turn.',
  `A tank takes ${tanks.tankHp} hits to destroy. One hit on an exposed headquarters eliminates its owner. Destroy brick protection separately; your own headquarters can also be hit.`,
  'Shots travel straight and stop at the first target or obstacle. Brick breaks in one hit. Concrete blocks tanks and shells. Greenery is decorative.',
  frame.considerComplexity===false?'Algorithm complexity is disabled for this battle. All tanks have equal fire-speed coefficients; shot priority rotates each turn.':'Simpler strategy code fires earlier. Conditions, loops, nesting and calls increase complexity; formatting leaves it unchanged. Equal scores rotate priority each turn.',
  'A tank eliminated before its shot loses that shot. Each player still gets only one action per turn.',
  `The map changes between matches. If several tanks survive after ${limit(tanks.turnLimit)} turns, the match is a draw. Repeating movement can reach this limit.`,
  'A strategy error, invalid action or decision timeout eliminates that player.'
 ]};
 if(kind==='capture'||kind==='doom')return {title:'Capture Arena rules',intro:'Reach the flag zone and hold it without opponents.',items:[
  'Choose one action per turn: turn, move, shoot or wait. Turn before moving or shooting in another direction.',
  `Accumulate ${capture.captureTarget} capture turns while alone in the flag zone. Multiple players contest the zone and pause capture progress.`,
  'Shots stay inside the current room and hit the first opponent in their path. A hit sends that opponent to their spawn and resets their capture progress.',
  'Initiative rotates each turn. A player hit before their shot loses that shot.',
  'Maps are generated for each match. Every player starts with an equal minimum route to the flag.',
  `Without a capture or last survivor, the match is a draw at ${limit(capture.turnLimit)} turns.`,
  'Strategy errors or timeouts eliminate the affected player.'
 ]};
 if(kind==='snake')return {title:'Snake Bomb rules',intro:'Outlast the other snakes using movement and tail bombs.',items:[
  'Choose forward, left or right each turn. Every snake moves one cell simultaneously. There is no food or growth.',
  `Snakes start with ${snake.startLength} cells. Walls and body collisions eliminate a snake.`,
  `A requested bomb is left on the vacated tail cell. It explodes ${snake.bombFuse} turns later in a radius-${snake.blastRadius} cross.`,
  `Bomb cooldown is ${snake.bombCooldown} full intervening turns. Your own explosions are harmless.`,
  `Each enemy bomb touching any part of your snake removes ${snake.blastDamage} cell. At length ${snake.minLength}, another hit eliminates the snake. Multiple bombs count separately.`,
  `The last survivor wins. At ${limit(snake.turnLimit)} turns, a uniquely longest surviving snake wins; tied lengths draw.`,
  'Strategy errors or timeouts eliminate the affected snake.'
 ]};
 if(kind==='fight')return {title:'CodeFight rules',intro:'A turn-based robot duel. Reduce your opponent’s HP to zero.',items:[
  `Each robot starts with ${fight.maxHp} HP and chooses punch, kick, block, dodge or rest each turn. Attacks resolve within the same turn.`,
  `Punch deals ${fight.punch} base damage; kick deals ${fight.kick}. ${frame.considerComplexity===false?'Algorithm complexity is disabled: every robot has a 35% critical-hit chance.':'Simpler strategy code increases the critical-hit chance.'} Critical attacks multiply damage by ${fight.criticalMultiplier}.`,
  frame.version<3?'Legacy block prevents 75% of punch damage and 35% of kick damage, and counters for 5 damage.':`Block prevents ${100-Math.round(fight.blockDamageMultiplier*100)}% of incoming attack damage and counters for ${fight.blockCounter} damage.`,
  `Dodge always avoids a kick and avoids a punch with a ${Math.round(fight.punchDodgeChance*100)}% chance. Misses do not cost HP.`,
  `Rest heals up to ${fight.rest} HP, capped at ${fight.maxHp}, while increasing incoming attack damage by ${Math.round((fight.restVulnerability-1)*100)}% that turn.`,
  `A knockout wins the duel. At ${limit(fight.turnLimit)} turns, higher HP wins. Equal HP or a double knockout is a draw.`,
  'A strategy error or timeout forfeits the affected robot’s duel.'
 ]};
 return {title:'Game rules',intro:'Rules will be available when a recorded battle has loaded.',items:[]};
}
