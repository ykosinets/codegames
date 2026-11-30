// A roster ID belongs to the tournament, independently of duel-local IDs 0 and 1.
export function validateRoster(roster) {
  if (!Array.isArray(roster) || roster.length < 2) {
    throw new Error('Add at least two tournament players');
  }
  const ids = new Set(), names = new Set();
  for (const player of roster) {
    const id = player?.id;
    if (!(typeof id === 'string' && id.trim().length > 0 ||
          typeof id === 'number' && Number.isSafeInteger(id))) {
      throw new Error('Every tournament player needs a stable string or integer ID');
    }
    if (ids.has(id)) throw new Error('Tournament player IDs must be unique');
    ids.add(id);
    if (typeof player.name !== 'string' || !player.name.trim()) {
      throw new Error('Every tournament player needs a name');
    }
    const name = player.name.trim().toLowerCase();
    if (names.has(name)) throw new Error('Tournament player names must be distinct');
    names.add(name);
  }
  return true;
}

// Circle pairing creates one duel per unordered pair, with an implicit bye for odd rosters.
// Round numbers are one-based. A bye produces no match and awards no points.
export function buildSchedule(roster) {
  validateRoster(roster);
  const ring = roster.map(player => player.id);
  if (ring.length % 2) ring.push(null);
  const matches = [];
  for (let round = 0; round < ring.length - 1; round++) {
    for (let pair = 0; pair < ring.length / 2; pair++) {
      let leftId = ring[pair], rightId = ring[ring.length - 1 - pair];
      if (leftId === null || rightId === null) continue;
      // Alternate the anchor's corner, and alternate the remaining board orientations.
      if ((pair === 0 ? round : pair) % 2) [leftId, rightId] = [rightId, leftId];
      matches.push({id: 'r' + (round + 1) + '-m' + (pair + 1), round: round + 1, leftId, rightId});
    }
    ring.splice(1, 0, ring.pop());
  }
  return matches;
}

// Convert the engine's duel-local winner (0/1/null) before adding a result to the table.
export function resultFromDuel(match, duelWinner) {
  if (![0, 1, null].includes(duelWinner)) throw new Error('Invalid duel winner');
  return {matchId: match.id, winnerId: duelWinner === null ? null : duelWinner === 0 ? match.leftId : match.rightId};
}

// Missing results are pending; an explicit winnerId:null is a completed draw.
// A win earns 1 point. Losses, draws and byes earn 0. Equal top points mean joint winners.
export function standings(roster, schedule, results, {cancelled = false} = {}) {
  validateRoster(roster);
  if (!Array.isArray(schedule) || !Array.isArray(results)) throw new Error('Invalid tournament records');
  const index = new Map(roster.map((p, i) => [p.id, i]));
  const matches = new Map(), pairs = new Set();
  const total = roster.length * (roster.length - 1) / 2;
  if (schedule.length !== total) throw new Error('The schedule must include every pair exactly once');
  for (const match of schedule) {
    if (typeof match?.id !== 'string' || !match.id || matches.has(match.id)) {
      throw new Error('Tournament matches need unique IDs');
    }
    if (!index.has(match.leftId) || !index.has(match.rightId) || match.leftId === match.rightId) {
      throw new Error('A duel needs two distinct roster players');
    }
    const a = index.get(match.leftId), b = index.get(match.rightId);
    const pair = Math.min(a, b) + ':' + Math.max(a, b);
    if (pairs.has(pair)) throw new Error('An opponent pair cannot be scheduled twice');
    pairs.add(pair);
    matches.set(match.id, match);
  }
  const stats = new Map(roster.map(p => [p.id, {id: p.id, name: p.name, played: 0, wins: 0, draws: 0, losses: 0, points: 0}]));
  const completedIds = new Set();
  for (const result of results) {
    const match = matches.get(result?.matchId);
    if (!match || completedIds.has(result.matchId)) throw new Error('Unknown or repeated tournament result');
    if (!Object.hasOwn(result, 'winnerId') ||
        ![null, match.leftId, match.rightId].includes(result.winnerId)) {
      throw new Error('A played duel needs its roster winner ID or an explicit null draw');
    }
    completedIds.add(result.matchId);
    const left = stats.get(match.leftId), right = stats.get(match.rightId);
    left.played++; right.played++;
    if (result.winnerId === null) {
      left.draws++; right.draws++;
    } else {
      const winner = stats.get(result.winnerId);
      const loser = result.winnerId === match.leftId ? right : left;
      winner.wins++; winner.points++; loser.losses++;
    }
  }
  const rows = [...stats.values()].sort((a, b) => b.points - a.points || index.get(a.id) - index.get(b.id));
  rows.forEach((row, i) => {row.rank = i > 0 && rows[i - 1].points === row.points ? rows[i - 1].rank : i + 1;});
  const leaders = rows.filter(row => row.points === rows[0].points).map(row => row.id);
  const completed = completedIds.size, done = completed === total && !cancelled;
  return {rows, completed, total, done, cancelled: !!cancelled, leaders, winnerIds: done ? [...leaders] : []};
}
