# Flexible multiplayer edition

The current entry page supports a roster of any size (at least two players), with no fixed upper limit. Its live source is in `../multiplayer/`; use the shared CodeGames header and **Add player**. Names and strategies persist per participant. The old two/three-player engine files below remain for historical replay compatibility; they are not the simulation used by the current bundled entry page.

See `../multiplayer/README.md` for the current API, scalable maps, camera and tests. CodeFight remains strictly 1 vs 1 with a round-robin tournament.

---

## Historical version reference

# Snake Bomb — Game 04

A local, turn-based, three-player JavaScript strategy game. No apples or growth. Every snake starts at 6 cells and can lose tail segments to enemy bombs, down to a minimum of 4.

Open the standalone `snake-bomb-demo.html`, or serve this source folder:

```sh
npm start
# http://127.0.0.1:4180/
npm test
```

No dependency installation or runtime CDN required. All graphics are drawn in Canvas. Other CodeGames editions are kept separate.

## Controls and actions

Edit the three example strategies, choose distinct display names, then Run battle or Step. Restart seed replays the initial layout; New map generates a fresh map. The timeline and decision inspector show exact recorded states and actions. Export/import JSON replays or run a first-to-three-wins series with rotated starting slots. Names and source are saved locally under separate Snake Bomb keys.

```js
function strategy(state) {
  const options = state.sensors.options.filter(o => o.safe && !o.danger);
  return { turn: options[0]?.turn || 'forward', bomb: true };
}
```

`turn` is `forward`, `left` or `right`, relative to the current heading. Every living snake automatically moves exactly one cell each turn. A turn and movement are one snake action. No reverse or waiting. `bomb` is an optional boolean, attempted during the same turn as movement. Complexity has no gameplay bonus; all movement is simultaneous.

## Bombs

A successful drop leaves a bomb on the **old tail cell**, which is vacated by that turn's movement. It does not appear at the head. Bombs do not block movement.

- Fuse: 2 turns. A bomb dropped on turn 1 explodes on turn 3, after movement.
- Cooldown: 3 full intervening turns. Drop on turn 1, wait turns 2–4, next drop on turn 5. `self.bombCooldown === 0` means ready. Unavailable drops are ignored; the snake still moves.
- Blast: a cross of radius 2, including its center. Walls stop the blast; there is no diagonal damage.
- Chain reaction: a bomb reached by another blast explodes immediately, regardless of its remaining fuse.
- A bomb touches a snake if any body cell is in its blast; it damages that snake once, not once per covered segment.
- Each enemy bomb removes 2 tail cells, capped at minimum length 4. Own bombs never hurt their owner.
- A snake already at length 4 before the explosion phase is eliminated if an enemy blast hits its head. Body-only hits at minimum length have no effect. A snake starting the phase at length 6 is never reduced below 4 or eliminated by that phase's blasts.
- Planted bombs remain active after their owner is eliminated.

## Turn order and collisions

1. Both source validation and bot decisions are separate per player; all three bots observe the same pre-turn state.
2. Errors eliminate the affected player. Eligible bomb drops occur at the old tail cell.
3. All snakes turn and move together, removing the last tail cell.
4. Wall, body and head-on collisions eliminate snakes. Entering a vacating tail cell is legal. Swapping head cells eliminates both snakes. Eliminated bodies no longer block future movement.
5. Due bombs and chained bombs explode together. Apply enemy damage based on each snake's length before this explosion phase.
6. Last surviving snake wins. If all are eliminated together, draw. At 300 turns, the uniquely longest surviving snake wins; ties draw.

Maps have boundary walls, sparse pillars and decorative grass. Deployment bodies and immediate choices are clear. New seeds are deterministic. Three starting slots are rotated across series rounds; the three-player layout is not fully rotationally symmetric. A series ends at three wins or 20 total matches; draws do not count as wins.

## Strategy state

- `self`: `id`, `dir` (0 north, 1 east, 2 south, 3 west), `body` (head first, tail last), `alive`, `bombCooldown`, `lastAction`, `bombsDropped`, `hits`, `segmentsLost`, `eliminatedAt`, `eliminationReason` and analysis.
- `enemies`: active rivals. `players`: all three players.
- `map[y][x]`: `ground`, `grass`, `wall`. Origin is top-left; dimensions 21×21.
- `bombs`: `id`, `owner`, `x`, `y`, `placedAt`, `explodeAt`.
- `danger`: enemy blast cells due next turn, including chain reactions. Does not predict newly dropped bombs or opponents' decisions.
- `sensors.options`: `forward`, `left`, `right`, each with `dir`, next `x`, `y`, `safe`, `danger`, `space` (free adjacent cells). `safe` uses current bodies excluding vacating tails, not predictions of future enemy heads.
- `tick`: completed turns. `rules`: constants. `memory`: per-strategy persistent object.

Cruiser prefers open neighboring cells. Pathfinder compares reachable free area. Bomber approaches rivals and attempts to leave a bomb whenever ready.

## Runtime and replays

Each bot runs in its own Worker with seeded Math.random(). Initialization deadline: 2.5 seconds. Per-turn deadline: 120 ms. Source limit: 60,000 characters and 12,000 AST nodes. Inspector memory is limited to 30 KB serialized before a decision. Workers are terminated on elimination, reset, cancellation and navigation. Network requests are blocked by CSP. This is a local experiment rather than a hardened hostile-code sandbox or hard memory quota.

AST validation uses vendored Acorn 8.15.0 (MIT license in `vendor/ACORN-LICENSE`). Source is analyzed but never executed by replay import. Replays reconstruct actions, bomb placement, cooldowns, explosions and collisions deterministically. Imports are limited to 15 MB and 300 turns. No accounts, repository ingestion, scheduled execution or hosted tournaments are connected.

## Validation

Tests verify tail-cell placement, cooldown/fuse timing, owner immunity, shortening floor, head/body distinctions at length 4, simultaneous explosions, walls, chain reactions, posthumous bombs, collisions, vacating tails, forfeit, turn-limit ranking, 100 safe initial maps, Worker memory, inert replay sources and 36 full seeded matches with exact replay reconstruction.
