# CodeGames / CodeFight

A separate, English-language turn-based fighting game. Capture Arena stays unchanged. Two JavaScript editors, animated ring, health and critical-chance displays, best of 5, paired benchmarks, saved replays and a decision inspector.

## Run

```sh
cd /Users/ykosinets/Projects/personal/CodeGames/fighting
npm start
```

Open http://127.0.0.1:4174. Requires Python 3. No npm install is needed; Acorn is vendored. Run `npm test` with Node.js. Alternatively open the delivered standalone `codefight-demo.html` in a modern browser. If serving the parent CodeGames folder on port 4173, visit `/fighting/`.

## Five actions

Both fighters start with 100 HP and independently choose one action per turn:

| Action | Effect |
| --- | --- |
| `punch` | 12 base damage; dodge evades it 55% of the time |
| `kick` | 18 base damage; dodge always evades it |
| `block` | Block 80% of punch and kick damage, including critical hits; counter for 5 damage |
| `dodge` | Evade attacks as above; no counterattack and no HP cost for a miss |
| `rest` | Restore 6 HP, up to 100; receive 25% more incoming damage |

Return `{ type: 'punch' }`, `{ type: 'kick' }`, `{ type: 'block' }`, `{ type: 'dodge' }` or `{ type: 'rest' }` from `function strategy(state)`.

A critical attack multiplies damage by 1.75. First apply critical and defense/rest multipliers, then round damage upward. Dodged attacks never cause damage or critical hits. Block counters are fixed damage, cannot crit, and resolve simultaneously with attacks. Block reduces both attack types by 80%, dodge avoids kicks, and punches can catch a dodge. Rest heals before incoming damage. Both attacks resolve together, allowing double knockouts. There is no stamina, movement or cooldown system.

A fighter at 0 HP loses; simultaneous 0 HP means a draw. After 200 turns, higher HP wins; equal HP is a draw. Defending forever therefore has a bounded result.

## Code complexity and critical chance

The full submitted source is parsed with Acorn 8.15.0. A weighted syntax-tree score is calculated before the fight:

```text
score = 0.12 × AST nodes
      + 4 × decisions (if, ternary, logical expression, non-default case, catch)
      + 10 × loops
      + 3 × max(0, decision nesting − 1)
      + function calls (including new)
      + 2 × max(0, functions − 1)

crit chance = max(0.05, 0.35 − 0.008 × score)
```

Simpler code has a higher chance, between 5% and 35%. The provided compact pressure example has about 30.0%; the adaptive example has 5.0%. The left-side preview updates while editing; ring statistics use the sources frozen for the current fight. Helper functions and unused code also count. Comments, whitespace and identifier lengths do not affect the result, so minifying or deleting comments does not earn a bonus.

This is a transparent game heuristic, not a proof of algorithmic runtime or Big O. Different implementations, obfuscation, data-driven dispatch and recursion can game a static metric. Direct eval, Function/AsyncFunction construction, dynamic imports and with are unsupported. Code has a 60,000-character / 12,000-node analysis limit. Runtime speed does not alter critical chance. The score is intentionally a strategy-building tradeoff rather than a secure code-golf contest rule.

Both fighters use the same damage and score rules. Combat randomness is seeded independently for each turn and physical corner, with separate rolls for critical hits and evasion. Taking a different action does not shift the other fighter's random stream. A paired benchmark swaps participants between corners while keeping the same seed.

## Strategy API

```js
function strategy(state) {
  return { type: state.self.hp < 30 ? 'rest' : 'kick' };
}

state.tick        // previous turn number
state.self        // id,name,hp,lastAction,history,critChance,complexity
state.enemy       // same fields; lastAction is previous, not current intent
state.memory      // your persistent object
```

History contains the last 8 actions. Memory resets between fights. Math.random inside a bot is seeded separately for repeatable behavior. The examples show compact aggression versus adapting to previous actions. There is no hidden real-time reaction mechanic: all decisions use the same pre-turn snapshot.

## Lab features

- Two editors save their contents under CodeFight-specific localStorage keys; Capture Arena strategy code is separate.
- Neutral names or local GitHub handles reuse the 10-name list: Max, Robin, Alex, Sam, Charlie, Taylor, Morgan, Jordan, Casey, Riley. No account lookup or authentication occurs.
- Run, pause, single-step and speed controls; restart repeats the current seed, New fight selects another seed.
- Best of 5 stops at 3 wins; draws use new seeds, with a safety limit of 20 total attempts. The paired-seed benchmark plays 3/5/10 seeds twice with corners swapped.
- Sources and their complexity bonuses are frozen for a fight/series. Editor changes apply to a new fight.
- The timeline shows saved states. The inspector shows exact observations, memory before decisions, chosen actions, critical/evasion rolls and frozen source/score.
- Export a CodeFight-specific JSON replay including full sources, seed, names, actions and memory. Import parses source to recompute complexity, but never executes it. Supplied score fields are ignored; replay bonuses are derived again from source. Capture Arena replay formats are rejected rather than interpreted as fights.
- Syntax/policy errors, runtime errors and timeouts forfeit benchmark fights. Two failures produce a draw. Completed results remain available after cancellation.

Replay imports are limited to 15 MB and 200 turns. Inspector memory is JSON-serializable and limited to 30 KB per decision. Worker decisions have a 120 ms deadline, startup/compilation 2500 ms. CSP blocks network requests. This is a local experiment, not a hardened sandbox for hostile code or a hard memory quota. Repository ingestion, hourly scheduling and hosted tournaments are not connected.

## Files and checks

`engine.mjs` implements combat and replay; `complexity.mjs` analyzes syntax trees; `strategy-worker.mjs` executes bot code; `examples.mjs` supplies templates; `app.mjs` implements the lab and Canvas fighters.

`npm test` covers all 25 action pairings, block/dodge behavior, rest caps and vulnerability, critical arithmetic/frequency, simultaneous knockout, turn-limit decisions, formatting-invariant scoring, corner-swap fairness, Worker memory, inert replay sources, score-tamper rejection and 120 complete example fights with exact replay round trips.

Acorn 8.15.0 is included in `vendor/acorn.mjs` under its MIT license (`vendor/ACORN-LICENSE`). Upstream: https://github.com/acornjs/acorn.

## Fighter rendering

The fighters use forward kinematics with fixed bone lengths: upper arm 27, forearm 25, thigh 36 and shin 34 drawing units. Poses interpolate joint angles, not limb endpoints; punches and kicks use body movement and rotations without stretching arms or legs. The same uniform scale applies to both fighters at every viewport. Replay shows a fixed action pose, and reduced-motion preferences are respected. `rig.mjs` contains geometry and `renderer.mjs` draws fighters, lighting and the ring.

Run `node rig-test.mjs` to verify every action across 101 animation phases, incoming-hit poses and knockout transforms. Combat rules and critical calculations are unchanged by this graphics update.

## Robot graphics (v1.1)

The fighters are articulated 3D robots with metal armor, illuminated visors, chest reactors, mechanical joints and energy gauntlets. Three.js r170 is vendored locally; no CDN or runtime network access is needed. WebGL renders to an offscreen canvas, which is composited into the game canvas with readable HUD labels. Browsers without WebGL use the 2D robot renderer. Both modes use the same fixed-length skeletal poses. Three.js is MIT-licensed (`vendor/THREE-LICENSE`).

The renderer upgrade changes presentation only. Combat, critical scoring, examples and replay formats are unchanged.

## Miss rule (v1.2)

An evaded attack costs no HP to either fighter. A successful dodge no longer counterattacks. The block counter still applies to an attack that lands on a block. New replays use rules version 2; version 1 replays retain their historical dodge counters and are explicitly labelled legacy.

### Block rule (v1.3)

Block absorbs 80% of incoming punch or kick damage, including critical hits. The remaining 20% is rounded upward. The 5 HP block counter is unchanged. New replays use rules version 3; versions 1 and 2 retain their historical block damage.

## Round-robin tournament (v1.4)

CodeFight remains strictly 1 vs 1. Select **Round robin** to add a roster with no fixed upper player limit. Each participant has a distinct display name and its own saved JS strategy. At least two participants are required. **Duel** retains the original two-editor lab, best-of-five and paired-seed benchmark.

Run tournament freezes the roster and builds a circle schedule. Every unordered pair plays exactly once; odd rosters have byes, worth no points. Every fight starts at 100 HP with fresh Workers and memory. Its seed derives deterministically from the chosen tournament seed and schedule index. The table gives **1 point for a win**, **0 for a draw or loss**. Highest total points wins; equal leaders share first place. Competition ranks use points alone. A winner is declared only after every scheduled duel finishes. No early first-to-three or best-of-five rule is used in the tournament.

Failed source or a timeout forfeits that duel; if both fail, it is a draw. Other fixtures continue. Cancelling keeps completed results and marks the table incomplete with no champion; the in-progress duel earns no points. The ring always shows exactly two robots. Completed schedule rows expose Watch and Save for their normal CodeFight replays. Those replays retain the existing inert import behavior and rules version 3.

Tournament roster persistence uses `codefight-tournament-roster`, separate from duel editors. Editing the draft roster clears its previous table; editing is disabled while running. Tournament-local participant UUIDs stay separate from the engine's local player IDs 0 and 1, so a victory in the right corner is credited correctly.

`node tournament-test.mjs` verifies even/odd schedules up to 64 participants, every pair exactly once, no same-round conflicts, byes, win-only scoring, tied leaders, incomplete/cancelled results and duplicate record rejection. Integration tests run a complete three-participant tournament through the unchanged duel engine, map UUID points, freeze sources, reconstruct every replay and handle invalid-source forfeits.
