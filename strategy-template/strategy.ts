import type { Action, StrategyState } from './battle-code';

export function strategy(state: StrategyState): Action {
  if (state.sensors.shot.kind === 'tank') return { type: 'shoot' };
  if (state.sensors.ahead.canMove) return { type: 'move' };
  return { type: 'turn', direction: state.directions[(state.self.dir + 1) % 4] };
}
