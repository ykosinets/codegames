function strategy(state) {
  const { self, room, enemy, objective, memory } = state;
  // One action per turn. Room visibility is automatic.
  const onFlag = self.room === objective.room &&
    Math.abs(self.x-objective.x)+Math.abs(self.y-objective.y) <= 1;
  function go(target) {
    if (self.x === target.x && self.y === target.y) {
      if (!target.direction) return { type: 'wait' };
      return self.facing === target.direction ? { type: 'move' }
        : { type: 'turn', direction: target.direction };
    }
    const dx = target.x-self.x, dy = target.y-self.y;
    const direction = dx ? (dx > 0 ? 'east' : 'west') : (dy > 0 ? 'south' : 'north');
    return self.facing === direction ? { type: 'move' }
      : { type: 'turn', direction };
  }
  // Runner: defend the point, otherwise take convenient shots.
  if (enemy?.aligned && (onFlag || self.facing === enemy.direction)) {
    return self.facing === enemy.direction ? { type: 'shoot' }
      : { type: 'turn', direction: enemy.direction };
  }
  if (onFlag) return { type: 'wait' };
  if (self.room === objective.room) {
    // Pick the nearest free tile in the flag zone.
    const tiles = [[0,0],[0,-1],[1,0],[0,1],[-1,0]]
      .map(([dx,dy]) => ({x:objective.x+dx,y:objective.y+dy}))
      .filter(p => !enemy || p.x !== enemy.x || p.y !== enemy.y);
    tiles.sort((a,b) => Math.abs(a.x-self.x)+Math.abs(a.y-self.y)
      - Math.abs(b.x-self.x)-Math.abs(b.y-self.y));
    return go(tiles[0]);
  }
  const door = room.doors.find(d => d.id === objective.door);
  return door ? go(door) : { type: 'wait' };
}
