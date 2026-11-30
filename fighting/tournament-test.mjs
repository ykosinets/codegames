import assert from 'node:assert/strict';
import {validateRoster, buildSchedule, resultFromDuel, standings} from './tournament.mjs';
import {runInNewContext} from 'node:vm';
import {createGame, step, view, clone, snapshot, exportReplay, importReplay, rng} from './engine.mjs';
import {analyzeStrategy} from './complexity.mjs';
import {examples} from './examples.mjs';
const roster = n => Array.from({length: n}, (_, i) => ({id: 'bot-' + i, name: 'Player ' + i}));

for (const n of [2, 3, 4, 7, 12, 64]) {
  const players = roster(n), schedule = buildSchedule(players);
  assert.deepEqual(schedule, buildSchedule(players), 'schedule is deterministic');
  assert.equal(schedule.length, n * (n - 1) / 2);
  assert.equal(new Set(schedule.map(m => m.id)).size, schedule.length);
  const seen = new Set(), played = new Map(players.map(p => [p.id, 0]));
  const rounds = new Map();
  for (const match of schedule) {
    assert.notEqual(match.leftId, match.rightId);
    const key = [match.leftId, match.rightId].sort().join('|');
    assert.ok(!seen.has(key), 'no duplicate pair'); seen.add(key);
    for (const id of [match.leftId, match.rightId]) played.set(id, played.get(id) + 1);
    if (!rounds.has(match.round)) rounds.set(match.round, new Set());
    const round = rounds.get(match.round);
    assert.ok(!round.has(match.leftId) && !round.has(match.rightId), 'at most one duel per participant in a round');
    round.add(match.leftId); round.add(match.rightId);
  }
  assert.ok([...played.values()].every(count => count === n - 1));
  assert.equal(rounds.size, n % 2 ? n : n - 1);
  assert.ok([...rounds.values()].every(round => round.size === (n % 2 ? n - 1 : n)));
  if (n % 2) {
    const byes = new Map(players.map(p => [p.id, 0]));
    for (const ids of rounds.values()) for (const p of players) if (!ids.has(p.id)) byes.set(p.id, byes.get(p.id) + 1);
    assert.ok([...byes.values()].every(count => count === 1), 'each odd-roster participant receives exactly one bye');
  }
  const initial = standings(players, schedule, []);
  assert.equal(initial.done, false); assert.deepEqual(initial.winnerIds, []);
  const draws = schedule.map(m => resultFromDuel(m, null));
  const final = standings(players, schedule, draws);
  assert.equal(final.done, true);
  assert.deepEqual(final.winnerIds, players.map(p => p.id));
  assert.ok(final.rows.every(row => row.played === n - 1 && row.points === 0 && row.draws === n - 1));
}

const players = roster(3), schedule = buildSchedule(players);
const rightWin = resultFromDuel(schedule[0], 1);
assert.equal(rightWin.winnerId, schedule[0].rightId, 'duel-local right winner maps to the global roster ID');
assert.equal(resultFromDuel(schedule[0], 0).winnerId, schedule[0].leftId);
const partial = standings(players, schedule, [rightWin]);
assert.equal(partial.rows.find(p => p.id === rightWin.winnerId).points, 1);
assert.equal(partial.rows.find(p => p.id === rightWin.winnerId).wins, 1);
assert.equal(partial.done, false); assert.deepEqual(partial.winnerIds, []);
assert.equal(partial.completed, 1);
assert.throws(() => standings(players, schedule, [{matchId: schedule[0].id}]), /played duel/);
assert.throws(() => standings(players, schedule, [{matchId: schedule[0].id, winnerId: undefined}]), /played duel/);
assert.throws(() => standings(players, schedule, [rightWin, rightWin]), /repeated/);
assert.throws(() => standings(players, schedule, [{matchId: schedule[0].id, winnerId: 'unknown'}]), /played duel/);
assert.throws(() => resultFromDuel(schedule[0], undefined), /duel winner/);

const championId = players[0].id;
const completed = schedule.map(match => ({matchId: match.id, winnerId:
  [match.leftId, match.rightId].includes(championId) ? championId : null}));
const table = standings(players, schedule, completed);
assert.deepEqual(table.winnerIds, [championId]);
assert.equal(table.rows[0].points, 2); assert.equal(table.rows[0].played, 2);
assert.equal(table.rows.reduce((sum, p) => sum + p.points, 0), 2);
const cancelled = standings(players, schedule, completed, {cancelled: true});
assert.equal(cancelled.done, false); assert.deepEqual(cancelled.winnerIds, []);
assert.equal(standings(players, schedule, [rightWin], {cancelled: true}).done, false);

// All three take one victory: tie first place without inventing a tiebreaker.
const cycle = schedule.map(match => {
  const ids = [match.leftId, match.rightId];
  const winnerId = ids.includes('bot-0') && ids.includes('bot-1') ? 'bot-0' :
    ids.includes('bot-1') && ids.includes('bot-2') ? 'bot-1' : 'bot-2';
  return {matchId: match.id, winnerId};
});
const tied = standings(players, schedule, cycle);
assert.deepEqual(tied.winnerIds, players.map(p => p.id));
assert.ok(tied.rows.every(p => p.rank === 1 && p.points === 1));

assert.throws(() => validateRoster([]), /at least two/);
assert.throws(() => validateRoster([{id: 'a', name: 'A'}]), /at least two/);
assert.throws(() => validateRoster([{id: 'a', name: 'A'}, {id: 'a', name: 'B'}]), /IDs must be unique/);
assert.throws(() => validateRoster([{id: 'a', name: 'A'}, {id: 'b', name: ' a '}]), /names must be distinct/);
assert.throws(() => standings(players, [], []), /every pair/);
assert.throws(() => standings(players, [schedule[0], schedule[0], schedule[2]], []), /unique IDs/);
assert.equal(validateRoster([{id: 0, name: 'Zero'}, {id: 12, name: 'Twelve'}]), true);
assert.equal(buildSchedule([{id: 0, name: 'Zero'}, {id: 12, name: 'Twelve'}]).length, 1);
console.log('PASS: deterministic round-robin schedules for 2/3/4/7/12/64 players; complete unique pair coverage, round conflicts, odd-roster byes, stable-ID side mapping, win-only points, ties, pending versus draw, cancelled/incomplete outcomes and record validation.');


// End-to-end: stable tournament UUIDs map to exactly two duel-local players.
const editableEntrants = [
  {id: 'db761335-e421-4bb1-bbe1-167751324119', name: 'Max', source: examples[0]},
  {id: '777c830e-d7e2-49f9-a3ba-517e75d753e9', name: 'Robin', source: examples[1]},
  {id: '63c7e2ce-a428-467a-a578-66004a3caa26', name: 'Alex',
    source: 'function strategy(state) { return { type: state.self.hp < 25 ? "rest" : "punch" }; }'}
];
const frozenEntrants = editableEntrants.map(player => Object.freeze({...player}));
const frozenById = new Map(frozenEntrants.map(player => [player.id, player]));
const fullSchedule = buildSchedule(frozenEntrants), fullResults = [];
const expectedPoints = new Map(frozenEntrants.map(player => [player.id, 0]));
// Later editor changes cannot alter the participants or source of the running event.
editableEntrants[0].source = 'function strategy() { throw new Error("edited after tournament start"); }';
editableEntrants[0].name = 'Edited';
assert.equal(frozenEntrants[0].name, 'Max');
assert.equal(frozenEntrants[0].source, examples[0]);
for (const [index, match] of fullSchedule.entries()) {
  const pair = [frozenById.get(match.leftId), frozenById.get(match.rightId)];
  const sources = pair.map(player => player.source), seed = 9001 + index;
  const game = createGame(seed, {names: pair.map(player => player.name), analyses: sources.map(analyzeStrategy)});
  assert.equal(game.players.length, 2, 'CodeFight itself always has exactly two fighters');
  assert.deepEqual(game.players.map(player => player.id), [0, 1]);
  assert.deepEqual(game.names, pair.map(player => player.name));
  const bots = sources.map((source, localId) => runInNewContext(source + ';strategy', {
    Math: Object.assign(Object.create(Math), {random: rng(seed + localId * 7919)})
  }));
  const memories = [{}, {}], frames = [snapshot(game)];
  while (!game.done) {
    const before = clone(memories);
    const actions = bots.map((bot, localId) => bot({...view(game, localId), memory: memories[localId]}));
    step(game, actions);
    game.decisions.forEach((decision, localId) => decision.state.memory = before[localId]);
    frames.push(snapshot(game));
  }
  assert.ok(game.tick <= 200);
  const replay = exportReplay(game, sources, frames);
  assert.deepEqual(replay.sources, pair.map(player => player.source), 'replay sources retain left/right roster mapping');
  assert.deepEqual(replay.names, pair.map(player => player.name));
  const loaded = importReplay(JSON.parse(JSON.stringify(replay)));
  assert.deepEqual(loaded.game, game, 'each tournament duel replay reconstructs its exact engine result');
  assert.deepEqual(loaded.sources, sources);
  assert.equal(loaded.frames.length, frames.length);
  const result = resultFromDuel(match, game.winner);
  fullResults.push(result);
  if (game.winner !== null) {
    const winnerId = pair[game.winner].id;
    assert.equal(result.winnerId, winnerId);
    expectedPoints.set(winnerId, expectedPoints.get(winnerId) + 1);
  }
  if (fullResults.length < fullSchedule.length) {
    assert.equal(standings(frozenEntrants, fullSchedule, fullResults).done, false);
    assert.deepEqual(standings(frozenEntrants, fullSchedule, fullResults).winnerIds, []);
  }
}
const finalTable = standings(frozenEntrants, fullSchedule, fullResults);
assert.equal(finalTable.done, true);
assert.equal(finalTable.completed, 3);
for (const row of finalTable.rows) {
  assert.equal(row.played, 2);
  assert.equal(row.points, expectedPoints.get(row.id));
}
const topPoints = Math.max(...expectedPoints.values());
assert.deepEqual(new Set(finalTable.winnerIds), new Set(
  frozenEntrants.filter(player => expectedPoints.get(player.id) === topPoints).map(player => player.id)
));

// An invalid source is a recorded duel forfeit, not an unplayed fixture or an extra fighter.
const forfeitedMatch = fullSchedule[0];
const forfeitPair = [frozenById.get(forfeitedMatch.leftId), frozenById.get(forfeitedMatch.rightId)];
const forfeitSources = ['function strategy( {', forfeitPair[1].source];
const forfeitedGame = createGame(9010, {
  names: forfeitPair.map(player => player.name), analyses: [null, analyzeStrategy(forfeitSources[1])]
});
forfeitedGame.done = true;
forfeitedGame.winner = 1;
forfeitedGame.reason = 'strategy error';
forfeitedGame.errors = ['Syntax error', null];
assert.equal(forfeitedGame.players.length, 2);
assert.deepEqual(importReplay(exportReplay(forfeitedGame, forfeitSources, [snapshot(forfeitedGame)])).game, forfeitedGame);
const forfeitResult = resultFromDuel(forfeitedMatch, forfeitedGame.winner);
assert.equal(forfeitResult.winnerId, forfeitedMatch.rightId);
assert.equal(standings(frozenEntrants, fullSchedule, [forfeitResult]).rows.find(row => row.id === forfeitedMatch.rightId).points, 1);
console.log('PASS: complete three-entrant UUID tournament against the unchanged 1v1 engine, frozen names/source snapshots, local-to-roster winner points, every duel replay round trip, and invalid-source forfeit replay.');
