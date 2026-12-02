# Battle Code

TypeScript-controlled tank battles for GitHub teams. Only three pages are published:

- `/` — teams, all battles of a round in sequence, replay controls, round selector and rules.
- `/instructions.html` — participant instructions and typed strategy API.
- `/admin/` — Start/Pause/Resume/Reset, complexity setting, fetched team code/commits, history and full logs.

Teams fork [the starter](https://github.com/ykosinets/battle-code-strategy), edit root `strategy.ts` and push to `main`. The server fetches once per round, checks against its trusted `battle-code.d.ts`, and compiles to standalone JavaScript before isolated execution. Fork package scripts and dependencies never run. The matching starter files are tracked in `strategy-template/` for publication alongside the server release.

Start → 5 minutes → 2 battles; 15 minutes after round 1 starts → 3 battles; 10 minutes after round 2 starts → 3 battles. All teams play together on new random maps. Most wins over the eight battles wins; tied leaders share first place. Complexity weighting is off by default. Pause delays the event; Reset preserves archives.

**[Run on your own computer](docs/LOCAL_SETUP.md)** — DDEV (recommended) or Node.js. Use `ddev start`, `ddev test`, `ddev build`. See [operations](docs/LIVE_EVENT.md) and [administration](docs/ADMINISTRATION.md) for runtime and state details.

Historical prototypes and regression tests remain in source; their standalone pages are not published.
