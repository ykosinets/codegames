# CodeGames — Flexible multiplayer rosters

Live simulation and UI for Capture Arena, Battle Code and Snake Bomb. There is no built-in upper participant limit. Each match needs at least two competitors; Add player and Remove let you choose the roster. Every participant has its own named JS strategy and a persistent Worker. CodeFight is intentionally separate: its existing two-robot engine and round-robin tournament are unchanged.

## Open

Open the self-contained CodeGames main `index.html`, or run `npm start` from the project root and use the shared header menu. Standalone exports `codegames-demo.html`, `battle-code-demo.html` and `snake-bomb-demo.html` also contain the flexible editor. `battle-code-3players-demo.html` remains an alias of the same unrestricted tank game for old links; it is no longer a separate 3-player mode.

To work with the source directly, serve the project root and visit `/multiplayer/index.html`. This module imports vendored parsing and original example/legacy-replay modules from sibling game folders, with no runtime CDN or installation required. Source startup defaults to Snake Bomb. The embedded pages set `globalThis.CODEGAMES_INITIAL_GAME` to the selected mode. The shared arcade hides this module's internal header and uses its global Rules button.

## Roster, UI and execution

- A shared participant roster is saved in `codegames-unlimited-roster`, with distinct names and stable UUIDs. Strategies are stored separately for each game under each participant. Existing fixed-roster strategy keys are migrated on first launch without deleting them. CodeFight keeps its separate tournament roster.
- Player IDs inside a match are 0-based contiguous indices. `state.enemies` lists active opponents, except in Capture Arena where only enemies visible in the current room are exposed. Default examples remain editable and work with the expanded observations.
- Arenas grow from the roster size. The scoreboard, editor list, inspector, camera choices, series standings and replay records also grow. A follow camera can focus any tank, snake or Capture Arena room. Terrain/backing caches are limited to 2048 pixels and scale down, rather than restricting participants.
- Each bot gets seeded Math.random(), persistent memory, a 2.5-second initialization deadline and a 120 ms turn deadline. Invalid source, returned actions and timeouts eliminate only the affected participant. Remaining players continue. Reset, cancellation and navigation terminate Workers.
- Series are first to three wins, with fresh seeds and starting-slot rotation. Draws do not count. A safety horizon of `max(20, 6 × roster size)` attempts prevents an endless all-draw series; an unfinished series explicitly reports no winner.
- Editing the roster or source starts a fresh match. Local storage is best effort. Replays record frozen names/sources and all actions; imports reconstruct them without running strategy code.

## Capture Arena

Four actions: turn, move, shoot, wait. Rooms are squares or 2×1 / 1×2 rectangles with the corresponding door limits. All rooms are connected. A seeded embedded balanced corridor tree supplies as many distinct start cells as needed, with randomized finite dead-end rooms; generation uses no retry loop.

Every participant has the same shortest number of walking steps and minimum turn-plus-walk actions to both the flag and its capture zone. The arena grows with the next power-of-two leaf set, with bounded O(N log N) room generation. Unused leaves remain ordinary passages.

Shots remain in one room, hit the first enemy along the facing ray, and send that enemy back to its own spawn. Turn priority rotates across the entire roster. A player hit earlier in the shooting order loses that turn's shot. Multi-player move collisions are resolved to a fixed point, including cascading blocked moves. Reset cells are freed safely when occupied.

Hold the flag zone alone for 5 turns to win. Two or more active players in the zone pause progress. Everyone receives capture notifications. Match horizon is `max(400, 3 × minimum turns to flag)` so a larger fair map remains playable; this horizon is also used for replay validation.

## Battle Code

Each player has a 3-hit tank and a one-hit headquarters inside destructible brick. Losing either eliminates that player; last survivor wins. Turn, move, shoot or wait, one action per turn. Concrete stops both tanks and shells and is indestructible. Greenery is decorative; there is no water, ice or upgrading. Code complexity determines firing order, and a tank eliminated before its slot cannot shoot.

Maps provide connected multi-cell streets around protected bases and permanent cover between aligned starting tanks. No pair has direct initial line of fire. Moves and turns precede shots. Equal fire speed rotates priority over the roster. Maximum match duration is 400 turns; unfinished matches draw.

## Snake Bomb

Starts at 6 cells; no apples/growth. Snakes move simultaneously and may turn left/right or continue forward. A requested bomb is left on the vacated tail cell. Fuse is 2 turns; cooldown is 3 full intervening turns. A radius-2 cross blast shortens enemies by 1 tail cell, down to a minimum of 4. Own bombs do not hurt their owner. At length 4, any enemy blast touching the snake eliminates it. Walls stop movement and blasts, and bombs can chain.

Arena generation reserves room for each six-cell snake and its opening moves. Walls are sampled randomly without mirrored placement. Each seed has twice the interior walls of its previous generator version, with at least 60 on the three-player arena. Spawn bodies and a two-cell square around every initial head stay clear. Terrain contains ground and walls. Outer borders and protected lanes are excluded from the count. Older recordings use their original map generator. Head-on, body and wall collisions eliminate. Vacating tails are legal. Planted bombs remain active after their owner is eliminated. At turn 300, a uniquely longest survivor wins; tied leaders draw.

## Replays and compatibility

New recordings use `codegames-multiplayer` version 1 with the entire participant list; no 2/3-player array-length check applies. Name/source lengths, valid actions and game-specific turn limits are checked. File imports are capped at 15 MB, not a participant count. Old Capture Arena, two-tank, three-tank and Snake Bomb replay formats remain viewable via their original frozen engines. Re-exporting a loaded historical replay keeps its original format.

Network requests are blocked by CSP. This remains a local strategy experiment, not a hardened hostile-code sandbox or a hard memory quota.

## Verify

From this folder, `npm test` runs:

- `doom-test.mjs`: independently checks all four spawn costs through 32 players, connectivity/door limits, bounded generation, rotating spawns, collision cascades, shot order, reset occupancy, N-way contests, forfeits and five complete captures. Additional checks reached 64 starts.
- `tanks-snake-test.mjs`: 2/3/5/8/12/25/40 participants, connected tank streets and base approaches, no starting firing lane, safe six-cell bodies, high-ID targeting/victory/forfeit/bomb hits, concrete behavior, cooldown and minimum length, real-strategy movement, renderer scaling/follow camera.
- `replay-test.mjs`: 18 multi-player simulations at 2/3/5/8/12/25 players, exact replay round trips, immutable shared-map snapshots, high-ID errors, inert sources, legacy formats and a large-Capture Arena replay beyond 400 turns.

Canvas graphics are code-drawn. Parsing uses Acorn 8.15.0, MIT license retained in the original sibling `fighting/vendor` folder.
