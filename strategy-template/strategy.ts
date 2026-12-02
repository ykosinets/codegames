import type { Action, StrategyState, Heading } from './battle-code';

// Push your best working version to main before the event countdown reaches zero.
export function strategy(state: StrategyState): Action {
  const { self, enemyBases, sensors, map, directions } = state;
  // Raider: fire at an exposed enemy, otherwise breach their base.
  if (sensors.shot.kind === 'tank' ||
      (sensors.shot.kind === 'base' && sensors.shot.id !== self.id)) {
    return { type: 'shoot' };
  }
  const target = [...enemyBases].sort((a, b) =>
    Math.abs(a.x - self.x) + Math.abs(a.y - self.y) -
    Math.abs(b.x - self.x) - Math.abs(b.y - self.y))[0];

  if (!target) return { type: 'wait' };

  // Plan through brick (two actions) and around concrete.
  const queue: { x: number; y: number; cost: number; first: Heading | null }[] = [{ x: self.x, y: self.y, cost: 0, first: null }];
  const costs = new Map([[self.x + ',' + self.y, 0]]);
  const delta = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const node = queue.shift()!;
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
      queue.push({ x, y, cost, first: node.first ?? d as Heading });
    }
  }
  return { type: 'wait' };
}
