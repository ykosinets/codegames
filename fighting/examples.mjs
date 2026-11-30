export const examples=[`function strategy(state) {
  // Compact pressure: simple code gets a higher critical chance.
  return { type: state.self.hp < 30 ? 'rest' : 'kick' };
}`,`function strategy(state) {
  const { self, enemy, memory } = state;
  // Adapt to the opponent, accepting a lower critical chance.
  memory.lastEnemy = enemy.lastAction;
  if (self.hp < 65 && ['block', 'dodge'].includes(enemy.lastAction)) {
    return { type: 'rest' };
  }
  if (enemy.lastAction === 'kick' && self.lastAction !== 'dodge') {
    return { type: 'dodge' };
  }
  if (enemy.lastAction === 'dodge') return { type: 'punch' };
  if (enemy.lastAction === 'punch' && state.tick % 3 === 0) {
    return { type: 'block' };
  }
  return { type: self.lastAction === 'dodge' ? 'punch' : 'kick' };
}`];

export const previousExamples=["function strategy(state) {\n  // Compact pressure: simple code gets a higher critical chance.\n  return { type: state.self.hp < 30 ? 'rest' : 'kick' };\n}","function strategy(state) {\n  const { self, enemy, memory } = state;\n  // Adapt to the opponent, accepting a lower critical chance.\n  memory.lastEnemy = enemy.lastAction;\n  if (self.hp < 65 && ['block', 'dodge'].includes(enemy.lastAction)) {\n    return { type: 'rest' };\n  }\n  if (enemy.lastAction === 'kick') {\n    return { type: 'dodge' };\n  }\n  if (enemy.lastAction === 'dodge') return { type: 'punch' };\n  if (enemy.lastAction === 'punch' && state.tick % 3 === 0) {\n    return { type: 'block' };\n  }\n  return { type: self.lastAction === 'dodge' ? 'punch' : 'kick' };\n}"];
