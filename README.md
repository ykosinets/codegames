# Battle Code

JavaScript-controlled tank battles for GitHub teams. The published application has only three pages:

- `/` — teams, the latest recorded round, replay controls, round selection and rules.
- `/instructions.html` — participant instructions and strategy API.
- `/admin/` — authenticated settings, fetched team strategies, history and full event logs.

Teams fork [the strategy starter](https://github.com/ykosinets/battle-code-strategy), edit root `strategy.js` and push to `main`. Fork owners become team names automatically. The server fetches committed code at each real-clock deadline, even without new commits.

Defaults: every 30 minutes, unlimited teams, first to ten wins, algorithm complexity disabled. Larger rosters enter balanced groups only when an admin sets a player limit. Source and settings snapshots remain fixed during a session.

Use `ddev start`, `ddev test` and `ddev build`. See [setup and operations](docs/LIVE_EVENT.md) and [administration](docs/ADMINISTRATION.md) for settings, migration, scheduling, execution limits and data layout.

Historical game prototypes and their engine regression tests remain in source. Their playgrounds and standalone pages are not included in the deployed build.
