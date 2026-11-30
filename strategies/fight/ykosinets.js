function strategy(state) {
  // Compact pressure: simple code gets a higher critical chance.
  return { type: state.self.hp < 30 ? 'rest' : 'kick' };
}
