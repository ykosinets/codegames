import assert from 'node:assert/strict';
import {latestSeries} from './public-series.mjs';
import {gameRules} from '../viewer/rules.mjs';
import {scheduledSlot} from './settings.mjs';
const matches=Array.from({length:5},(_,i)=>({replay:'/match-'+i}));
const series=(game,settings={})=>latestSeries({runs:[{slot:'new-empty',games:{tanks:{matches:[]}}},{slot:'current',settings,games:{tanks:game}},{slot:'old',games:{tanks:{matches}}}]});
assert.equal(latestSeries({runs:[]}),null);
for(const cap of [0,2,8]){
 const one=series({format:'first-to-wins',winsToWin:1,matches:matches.slice(0,1)},{maxPlayersPerSession:cap});
 assert.equal(one.showSelector,false);assert.equal(one.id,'current');
 const multiple=series({format:'first-to-wins',winsToWin:3,matches},{maxPlayersPerSession:cap});
 assert.equal(multiple.showSelector,true);assert.equal(multiple.battles.length,5);assert.equal(multiple.battles[4].label,'Battle 5');
}
const championship=series({format:'group-elimination',matches,sessions:[{round:1,matches:matches.slice(0,2)},{round:1,matches:matches.slice(2,4)},{round:2,matches:matches.slice(4)}]},{winsToWin:1,maxPlayersPerSession:2});
assert.equal(championship.showSelector,true);
assert.deepEqual(championship.battles.map(b=>b.label),['Round 1 · Battle 1','Round 1 · Battle 2','Round 1 · Battle 3','Round 1 · Battle 4','Round 2 · Battle 1']);
const duels=series({format:'round-robin',players:['A','B','C'],matches:matches.slice(0,3).map((m,i)=>({...m,matchId:'r'+(i+1)+'-m1'}))},{winsToWin:1,maxPlayersPerSession:0});
assert.equal(duels.showSelector,true);assert.deepEqual(duels.battles.map(b=>b.label),['Round 1 · Battle 1','Round 2 · Battle 1','Round 3 · Battle 1']);
assert.equal(series({format:'round-robin',players:['A','B'],matches:matches.slice(0,1)},{winsToWin:1}).showSelector,false);
const retired=gameRules('tanks',{considerComplexity:false}).items.join(' ');
assert.ok(!/complexity|Simpler strategy|fire-speed/.test(retired));
assert.ok(gameRules('tanks',{considerComplexity:true}).items.some(rule=>rule.includes('Simpler strategy code')));
assert.ok(gameRules('tanks',{}).items.some(rule=>rule.includes('Simpler strategy code')));
assert.equal(scheduledSlot(60,Date.parse('2026-12-01T12:00:00Z')),'20261201T1200Z');
assert.equal(scheduledSlot(60,Date.parse('2026-12-01T12:59:59Z')),'20261201T1200Z');
assert.equal(scheduledSlot(30,Date.parse('2026-12-01T12:30:00Z')),'20261201T1230Z');
assert.equal(scheduledSlot(15,Date.parse('2026-12-01T12:44:59Z')),'20261201T1230Z');
console.log('PASS: latest-series isolation, unlimited/single-win selector visibility, complete championship/duel round labels, conditional complexity rules and real-clock schedule boundaries');
