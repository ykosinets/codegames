const navigator=`
  // Plan through brick (two actions) and around concrete.
  const queue = [{ x: self.x, y: self.y, cost: 0, first: null }];
  const costs = new Map([[self.x + ',' + self.y, 0]]);
  const delta = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const node = queue.shift();
    if (node.x === target.x && node.y === target.y) {
      const direction = node.first;
      if (direction === null) return { type: 'wait' };
      if (self.dir !== direction) {
        return { type: 'turn', direction: directions[direction] };
      }
      return { type: sensors.ahead.canMove ? 'move' : 'shoot' };
    }
    for (let d = 0; d < 4; d++) {
      const x = node.x + delta[d][0], y = node.y + delta[d][1];
      const tile = map[y]?.[x];
      if (!tile || tile === 'steel') continue;
      if (tile === 'base' && (x !== target.x || y !== target.y)) continue;
      const cost = node.cost + (tile === 'brick' ? 2 : 1);
      const key = x + ',' + y;
      if (cost >= (costs.get(key) ?? Infinity)) continue;
      costs.set(key, cost);
      queue.push({ x, y, cost, first: node.first ?? d });
    }
  }
  return { type: 'wait' };`;
export const examples=[`function strategy(state) {
  const { self, enemyBases, sensors, map, directions } = state;
  // Raider: fire at an exposed enemy, otherwise breach their base.
  if (sensors.shot.kind === 'tank' ||
      (sensors.shot.kind === 'base' && sensors.shot.id !== self.id)) {
    return { type: 'shoot' };
  }
  const target = [...enemyBases].sort((a, b) =>
    Math.abs(a.x - self.x) + Math.abs(a.y - self.y) -
    Math.abs(b.x - self.x) - Math.abs(b.y - self.y))[0];
${navigator}
}`,`function strategy(state) {
  const { self, enemy, enemyBase, sensors, map, directions, memory } = state;
  // Interceptor: pursue nearby tanks; attack the base otherwise.
  memory.enemyArmor = enemy.hp;
  if (sensors.shot.kind === 'tank' ||
      (sensors.shot.kind === 'base' && sensors.shot.id !== self.id)) {
    return { type: 'shoot' };
  }
  const distance = Math.abs(self.x - enemy.x) + Math.abs(self.y - enemy.y);
  const target = distance <= 7 ? enemy : enemyBase;
${navigator}
}`,`function strategy(state) {
  const { self, enemies, sensors, map, directions, memory } = state;
  // Hunter: finish damaged opponents, then pursue the nearest tank.
  const target = [...enemies].sort((a, b) => a.hp - b.hp ||
    Math.abs(a.x - self.x) + Math.abs(a.y - self.y) -
    Math.abs(b.x - self.x) - Math.abs(b.y - self.y))[0];
  memory.targetId = target.id;
  if (sensors.shot.kind === 'tank' ||
      (sensors.shot.kind === 'base' && sensors.shot.id !== self.id)) {
    return { type: 'shoot' };
  }
${navigator}
}`];

// Upgrade only unchanged built-in examples saved by earlier editions.
export const previousExamples = examples.map(source => source.replace('around concrete', 'around steel / water').replace("tile === 'steel'", "tile === 'steel' || tile === 'water'"));
