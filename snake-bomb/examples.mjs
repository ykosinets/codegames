export const examples=[`function strategy(state) {
  // Cruiser: choose open space and keep clear of imminent blasts.
  const options = state.sensors.options.filter(o => o.safe && !o.danger);
  const fallback = state.sensors.options.filter(o => o.safe);
  const choices = options.length ? options : fallback;
  choices.sort((a, b) => b.space - a.space ||
    (a.turn === 'forward' ? -1 : 1));
  const head = state.self.body[0];
  const nearby = state.enemies.some(enemy => enemy.body.some(segment =>
    Math.abs(segment.x - head.x) + Math.abs(segment.y - head.y) <= 3));
  return { turn: choices[0]?.turn || 'forward', bomb: nearby };
}`,`function strategy(state) {
  // Pathfinder: measure reachable space before choosing a direction.
  const { map, players, sensors, self } = state;
  const occupied = new Set(players.filter(p => p.alive)
    .flatMap(p => p.body.slice(0, -1)).map(p => p.x + ',' + p.y));
  function area(start) {
    const queue = [start], seen = new Set();
    while (queue.length && seen.size < 180) {
      const p = queue.shift(), key = p.x + ',' + p.y;
      if (seen.has(key) || occupied.has(key) ||
          !map[p.y]?.[p.x] || map[p.y][p.x] === 'wall') continue;
      seen.add(key);
      for (const [dx, dy] of [[0,-1],[1,0],[0,1],[-1,0]]) {
        queue.push({ x: p.x + dx, y: p.y + dy });
      }
    }
    return seen.size;
  }
  const choices = sensors.options.filter(o => o.safe);
  choices.sort((a, b) =>
    (area(b) - (b.danger ? 500 : 0) + b.space) -
    (area(a) - (a.danger ? 500 : 0) + a.space));
  const head = self.body[0];
  const nearby = state.enemies.some(e => e.body.some(p =>
    Math.abs(p.x - head.x) + Math.abs(p.y - head.y) < 5));
  return { turn: choices[0]?.turn || 'forward', bomb: nearby };
}`,`function strategy(state) {
  // Bomber: approach rivals and lay a bomb whenever the fuse is ready.
  const head = state.self.body[0];
  const target = [...state.enemies].sort((a, b) =>
    Math.abs(a.body[0].x - head.x) + Math.abs(a.body[0].y - head.y) -
    Math.abs(b.body[0].x - head.x) - Math.abs(b.body[0].y - head.y))[0];
  const choices = state.sensors.options.filter(o => o.safe);
  function score(o) {
    const distance = target ? Math.abs(o.x - target.body[0].x) +
      Math.abs(o.y - target.body[0].y) : 0;
    return o.space * 3 - distance - (o.danger ? 100 : 0);
  }
  choices.sort((a, b) => score(b) - score(a));
  return { turn: choices[0]?.turn || 'forward', bomb: true };
}`];
export const previousExamples=[];
