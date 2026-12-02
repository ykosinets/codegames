# Battle Code strategy

1. Fork this repository into your team's GitHub account. Keep the fork **public**, with a `main` branch. Your GitHub owner name becomes your team name; forks are discovered automatically.
2. Clone your fork, run `npm ci`, and edit root `strategy.ts`. AI assistance is welcome.
3. Run `npm run check` to check against `battle-code.d.ts`.
4. Commit and push your best version to **your fork's main branch** before the projector countdown reaches zero. No upstream pull request is needed.

```ts
import type { Action, StrategyState } from './battle-code';

export function strategy(state: StrategyState): Action {
  if (state.sensors.shot.kind === 'tank') return { type: 'shoot' };
  if (state.sensors.ahead.canMove) return { type: 'move' };
  return { type: 'turn', direction: state.directions[(state.self.dir + 1) % 4] };
}
```

The included strategy is deliberately primitive: shoot at a visible enemy tank, otherwise move forward, or turn right when blocked. The server fetches `main` once per round, type-checks `strategy.ts` with its trusted API definition, compiles it to JavaScript, then runs it in isolation. It never runs your package scripts or installs fork dependencies. Only `import type` from `./battle-code` is supported; no runtime imports. Keep `strategy` as a named function. Type errors, runtime errors, invalid actions and timeouts forfeit your tank. Changing your local type definition does not change the server's contract.

One turn allows one action: turn, move forward, shoot or wait. Turning takes its own turn. Movement resolves before shooting. Tanks take three hits; an exposed headquarters takes one. Brick breaks; concrete blocks movement and shots. Greenery is decorative. At 400 turns, survivors draw. Use `state.memory` for JSON data that persists during a battle; it resets before each battle. Limits: 60 KB TS source, 60 KB emitted JS, 30 KB memory, 100 ms per decision. Code must be synchronous; no files or network.

The host presses Start: round 1 after 5 minutes (2 battles), round 2 another 15 minutes after round 1 starts (3 battles), round 3 another 10 minutes after round 2 starts (3 battles). All teams play together. Pauses delay the event. Code is frozen per round, so late pushes apply to the next round. Most wins across 8 battles wins; tied leaders share first place. Complexity weighting is off by default. The projector plays all battles and allows round review. Playback speed does not change results.

Look for routes that account for turns, avoid shooting your own HQ, and compare changes across several maps rather than trusting one win.
