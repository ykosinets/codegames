# Flexible multiplayer edition

The current entry page supports a roster of any size (at least two players), with no fixed upper limit. Its live source is in `../multiplayer/`; use the shared CodeGames header and **Add player**. Names and strategies persist per participant. The old two/three-player engine files below remain for historical replay compatibility; they are not the simulation used by the current bundled entry page.

See `../multiplayer/README.md` for the current API, scalable maps, camera and tests. CodeFight remains strictly 1 vs 1 with a round-robin tournament.

---

## Historical version reference

# Battle Code — Three-player Edition

A separate, local, turn-based Battle City-style JavaScript free-for-all for three players. Open `battle-code-3players-demo.html` for the standalone edition, or serve this folder:

```sh
npm start
# http://127.0.0.1:4178/
```

No installation or runtime CDN required. Original artwork is drawn with Canvas. References informing the classic terrain and separation of simulation from animation:

- https://habr.com/ru/articles/132362/
- https://habr.com/ru/articles/133104/

## Play

Edit all three strategies in the left column. Set three distinct display names or GitHub handles. Run a single battle, step one turn, restart the same seed, or generate a fresh map. Replay the timeline and inspect the exact input state and output of each strategy. Export/import JSON replays or run a first-to-three-wins series. Local storage for these strategies and names is separate from the duel and other games.

A series uses a new, unique map seed every match and rotates all three players through the north, west and east starting sectors. First to three victories wins. Draws do not count; after 20 matches without a winner the series stops and reports that outcome. Starting tanks have no direct line of fire to one another. Indestructible central concrete blocks the aligned starts, with a clear bypass around it. Each opposing headquarters remains reachable; shortest grid approaches are 16–18 cells, counting destructible brick as traversable. Remaining terrain is mirrored, but the three-sector layout is not fully rotationally symmetric; series rotate the starting sectors. There is no scheduled execution, repository integration or GitHub authentication.

## Rules

Three tanks, three headquarters. Each tank has 3 armor points: every shell that lands removes exactly one. Losing a tank or headquarters eliminates its owner immediately; the other two continue. Last surviving player wins. There are no respawns. Each headquarters has 1 HP, encased in one-tile-thick brick fortification. A shell destroys the first brick it hits and stops; another shell through that opening can destroy the headquarters. Destroying your own headquarters eliminates you. When a player is eliminated, their remaining headquarters is disabled and becomes ground. Their wreck does not block movement or shells.

Each player chooses exactly one action per turn:

```js
{ type: 'move' }                      // one cell forward
{ type: 'turn', direction: 'north' }   // absolute compass heading
{ type: 'shoot' }                     // along the current heading
{ type: 'wait' }
```

Directions are `north`, `east`, `south`, `west`, represented numerically in state as 0, 1, 2, 3. Turning and moving cannot be combined. All bots decide from the same pre-turn state. Turns and moves resolve before shots. Moving into an occupied starting cell, swapping cells, or multiple tanks moving into the same cell is blocked. Tanks cannot move onto headquarters.

Shots resolve in descending code-derived fire speed. Each travels down its full straight line, stopping at the first tank, brick, steel or headquarters. Higher speed shoots first. A tank destroyed before its firing slot cannot fire: no shell from that dead tank reaches the opponent. Equal speeds rotate priority by turn: 1–2–3, then 2–3–1, then 3–1–2. A headquarters destruction eliminates only its owner. The round ends as soon as only one player remains. Visual shell travel never changes the simulation.

At 400 turns, unfinished matches are draws. Code errors, invalid actions and timeouts eliminate only the affected player. Remaining players continue normally. If all three fail on the same turn, the round is a draw. Eliminated players’ Workers are terminated and no longer called.

| Terrain | Tank | Shell |
| --- | --- | --- |
| Ground | Pass | Pass |
| Brick | Block | Destroy tile and stop |
| Concrete (`steel` in the API) | Block | Stop, indestructible |
| Greenery (`forest` in the API) | Pass; decorative only | Pass |

Greenery is purely decorative and is drawn beneath tanks. It does not conceal targets or change any combat rules. New maps contain no water or ice. All strategies see the complete map and all three tanks. No upgrades, pickups, critical hits, healing or ammo limits.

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
- `enemies`: all active enemy tanks, sorted by Manhattan distance (then ID); `enemy` is the nearest, or null.
- `players`: all three players, including eliminated players and their elimination reason/turn.
- `base`, `enemyBase`: `id`, `x`, `y`, `hp`, `active`. `enemyBase` belongs to the nearest enemy tank.
- `enemyBases`: all active enemy headquarters. `bases`: all three headquarters.
- `map[y][x]`: terrain string. Coordinates start in the top-left.
- `width`, `height`: 21. `tick`: number of completed turns.
- `sensors.ahead`: `x`, `y`, `terrain`, `canMove`.
- `sensors.shot`: first obstruction `kind`, optional target `id`, `x`, `y`, and ordered `path`. Types include `tank`, `brick`, `steel`, `base`, `edge`.
- `memory`: persistent per-player object. Limited to 30 KB of serialized JSON before each decision.
- `directions`: the four compass strings.

All three examples use shortest-cost path search and retarget after an elimination. Raider attacks the nearest enemy headquarters. Interceptor hunts the nearest enemy tank within seven Manhattan cells and otherwise attacks its headquarters. Hunter prioritizes damaged enemy tanks, then distance. All three fire at exposed enemies.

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

Covers priority, cancelled shots from dead tanks, tie rotation, 3-hit armor, base breach, self-base destruction, terrain, historical ice replays, separate turns/moves, collisions, post-move shots, turn limit, 100 maps with reachable headquarters, no initial or first-turn firing lanes, concrete collision and slide checks, per-player elimination and timeouts, inert replay sources and 36 complete seeded three-player matches with exact replay reconstruction.

Vendored dependency: Acorn 8.15.0, MIT license in `vendor/ACORN-LICENSE`. There are no external assets or fonts.

## Safe starts (v1.2)

Concrete is impassable to tanks, stops shells and cannot be destroyed. It also blocks ice slides. Rules version 2 adds permanent cover between aligned starting tanks and clear bypass cells. Version 1 replays retain their original map generation.

## Terrain and visuals (v1.3)

New maps contain only ground, destructible brick, indestructible concrete (`steel`), decorative greenery (`forest`), and headquarters. Concrete blocks both tanks and shells. Every move is exactly one cell. Rules versions 1 and 2 retain their historical terrain for replay compatibility.

The renderer uses detailed shaded Canvas artwork, metal tank hulls, moving treads, concrete relief, brick rubble, muzzle flashes, sparks and explosions. Shell animation ends at the near surface of solid cover. Static terrain is cached; animation never affects combat resolution. No external imagery or runtime network requests.
