function strategy(state) {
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
}
