# Flexible multiplayer edition

The current entry page supports a roster of any size (at least two players), with no fixed upper limit. Its live source is in `../multiplayer/`; use the shared CodeGames header and **Add player**. Names and strategies persist per participant. The old two/three-player engine files below remain for historical replay compatibility; they are not the simulation used by the current bundled entry page.

See `../multiplayer/README.md` for the current API, scalable maps, camera and tests. CodeFight remains strictly 1 vs 1 with a round-robin tournament.

---

## Historical version reference

# Battle Code — Game 03

A separate, local, turn-based Battle City-style JavaScript strategy duel. Open `battle-code-demo.html` for the standalone edition, or serve this folder:

```sh
npm start
# http://127.0.0.1:4176/
```

No installation or runtime CDN required. Original artwork is drawn with Canvas. References informing the classic terrain and separation of simulation from animation:

- https://habr.com/ru/articles/132362/
- https://habr.com/ru/articles/133104/

## Play

Edit both strategies in the left column. Set two display names or GitHub handles. Run a single battle, step one turn, restart the same seed, or generate a fresh map. Replay the timeline and inspect the exact input state and output of each strategy. Export/import JSON replays or run best of 5. Local storage for these strategies is separate from the other games.

A series uses a new, unique map seed every match and alternates starting corners. First to three victories wins. Draws do not count; after 20 matches without a winner the series stops and reports that outcome. Each map has 180-degree symmetry and reachable opposing fortifications. There is no scheduled execution, repository integration or GitHub authentication.

## Rules

Two tanks, two headquarters. Each tank has 3 armor points: every shell that lands removes exactly one. Destroying an enemy tank wins the round. There are no respawns. Each headquarters has 1 HP, encased in one-tile-thick brick fortification. A shell destroys the first brick it hits and stops; another shell through that opening can destroy the headquarters. Destroying your own headquarters loses the round.

Each player chooses exactly one action per turn:

```js
{ type: 'move' }                      // one cell forward
{ type: 'turn', direction: 'north' }   // absolute compass heading
{ type: 'shoot' }                     // along the current heading
{ type: 'wait' }
```

Directions are `north`, `east`, `south`, `west`, represented numerically in state as 0, 1, 2, 3. Turning and moving cannot be combined. Both bots decide from the same pre-turn state. Turns and moves resolve before shots. Moving into an occupied starting cell, swapping cells, or both moving into the same cell is blocked. Tanks cannot move onto headquarters.

Shots resolve in descending code-derived fire speed. Each travels down its full straight line, stopping at the first tank, brick, steel or headquarters. Higher speed shoots first. A tank destroyed before its firing slot cannot fire: no shell from that dead tank reaches the opponent. Equal speeds alternate priority by turn, starting with player 1. A headquarters destruction ends the round immediately. Visual shell travel never changes the simulation.

At 400 turns, unfinished matches are draws. Code errors, invalid actions and timeouts forfeit; if both fail, the match is a draw.

| Terrain | Tank | Shell |
| --- | --- | --- |
| Ground | Pass | Pass |
| Brick | Block | Destroy tile and stop |
| Steel | Block | Stop, indestructible |
| Water | Block | Pass |
| Forest | Pass | Pass |
| Ice | Pass; slide one extra cell if clear | Pass |

Forest is visual camouflage only: both strategies see the complete map and both tanks. No upgrades, pickups, critical hits, healing or ammo limits.

## Strategy API

```js
function strategy(state) {
  const { self, sensors } = state;
  if (sensors.shot.kind === 'tank') return { type: 'shoot' };
  if (sensors.ahead.canMove) return { type: 'move' };
  return { type: 'turn', direction: state.directions[(self.dir + 1) % 4] };
}
```

- `self`, `enemy`: `id`, `x`, `y`, `dir`, `hp`, `alive`, `speed`, `lastAction`, hit/brick counts and source analysis.
- `base`, `enemyBase`: `id`, `x`, `y`, `hp`.
- `map[y][x]`: terrain string. Coordinates start in the top-left.
- `width`, `height`: 19. `tick`: number of completed turns.
- `sensors.ahead`: `x`, `y`, `terrain`, `canMove`.
- `sensors.shot`: first obstruction `kind`, optional target `id`, `x`, `y`, and ordered `path`. Types include `tank`, `brick`, `steel`, `base`, `edge`.
- `memory`: persistent per-player object. Limited to 30 KB of serialized JSON before each decision.
- `directions`: the four compass strings.

Both examples use shortest-cost path search. Raider prioritizes the enemy headquarters and fires at any exposed enemy. Interceptor hunts tanks within seven Manhattan cells and otherwise attacks headquarters.

## Complexity and fire speed

Uses CodeFight's Acorn AST score, adapted to deterministic firing priority:

`score = 0.12 × nodes + 4 × decisions + 10 × loops + 3 × extra decision nesting + calls + 2 × extra functions`

`speed = 100 / (100 + score)`, rounded to 0.001.

Higher means earlier fire; it never grants extra actions. Unlike CodeFight's critical-hit probability, this is a continuous inverse score so complex pathfinding algorithms remain distinguishable. Whitespace, comments and identifier lengths do not affect the score. All source, including unused helpers, counts. This is a source-complexity heuristic, not Big O, runtime measurement or protection against obfuscation. No critical-hit chance applies here.

Strategies run in separate Workers. Randomness is seeded, with a separate stream per player. Compilation deadline: 2.5 seconds; per-turn deadline: 120 ms. Workers are terminated after completion, reset, cancellation or navigation. Source is limited to 60,000 characters / 12,000 syntax nodes. Dynamic imports and direct eval/Function calls are rejected by analysis. CSP blocks network requests. This is a local experiment rather than a hardened hostile-code sandbox or hard memory quota.

Replay import recomputes speed from recorded source and replays actions without executing source. Imports are capped at 15 MB / 400 turns. Browser-local storage is best effort.

## Verify

```sh
npm test
```

Covers priority, cancelled shots from dead tanks, tie rotation, 3-hit armor, base breach, self-base destruction, terrain, ice, separate turns/moves, collisions, post-move shots, turn limit, 100 symmetric reachable maps, worker memory, inert replay sources and 32 complete seeded example matches with exact replay reconstruction.

Vendored dependency: Acorn 8.15.0, MIT license in `vendor/ACORN-LICENSE`. There are no external assets or fonts.
