# CodeGames

A JavaScript strategy arcade and a self-hosted scheduled league. Only one game runs repository strategies at a time. Battle Code is selected by default. Capture Arena, Battle Code and Snake Bomb accept growing rosters. CodeFight runs a round-robin tournament of two-robot duels. Snake Circuit and Watercolor Tails render the same Snake Bomb rules with different graphics.

## Local development with DDEV

Requirements are Docker and DDEV 1.24 or newer. Node 24 is provided by DDEV.

```sh
ddev start
ddev build
ddev test
ddev launch
```

The local site is https://codegames.ddev.site. `ddev start` installs locked dependencies and builds the site. The webroot is `dist/`. Rebuild after source edits. The `.ddev` configuration follows the PHP/Nginx and Node 24 conventions of the supplied BaseZebra environment, with static serving and the database container omitted.

## Participate

Submit a pull request containing `strategies/<game>/<your-lowercase-github-login>.js`. Games are `capture`, `tanks`, `snake` and `fight`. A GitHub account can maintain one file per game. Updating that file replaces its next scheduled strategy. All three snake graphics use the `snake` strategy.

The ownership check runs trusted base-branch code and reads PR files as data. A maintainer reviews submissions before merging. Strategies become active after merging into `main` and the next scheduled fetch.

[Participation guide](docs/PARTICIPATION.md) includes examples and the observation API. Browser editors save local experiments separately from repository submissions.

## Scheduled league

The public homepage shows a recorded battle with participant cards, playback, turn stepping, timeline, replay buttons and speed selection. Administration at `/admin/` requires HTTP Basic authentication over HTTPS. It contains the strategy playground, active game, interval, session size, series target, run results and full event/decision logs.

A minute timer checks the configured interval (60 minutes by default). New games run when the selected strategies, roster, settings or installed engine release have changed; identical inputs are skipped. One accepted Git commit and settings snapshot are frozen for a run. Strategies run in separate restricted Docker containers. When the roster exceeds the session limit, balanced groups play series and their winners advance. A group that reaches the draw safety limit ends the competition without a champion. CodeFight retains a tournament where every pair meets once, one point per victory.

Raw replays and playground demos require administrator authentication. The public viewer receives frames without strategy source, decisions or event logs.

[Deployment and handover](docs/DEPLOYMENT.md) covers installation, vhost, TLS, timer/cron, monitoring, updates, rollback and migration. [Architecture](docs/ARCHITECTURE.md) describes execution boundaries and data flow.

## Source layout

- `multiplayer/` contains the live Capture Arena, Battle Code and Snake Bomb engines and UI.
- `fighting/` contains CodeFight, its robot renderer and round-robin model.
- `server/` contains the hourly runner, isolated-bot protocol and publication logic.
- `strategies/` contains GitHub-account submissions.
- `scripts/build.mjs` creates `dist/`, including the public viewer and protected arcade/demos.
- `deploy/` contains server templates and installation scripts.
- `viewer/` contains public playback, and `admin/` contains administration.
- `reports/fps-2026-11-30/` contains the saved 90-trial performance report.

Original fixed-roster modules in `tanks/`, `tanks-three/`, `snake-bomb/` and `multiplayer/doom-legacy/` support historical replay imports and examples. Vendored Acorn and Three.js retain their MIT licenses in the corresponding `vendor/` folders.

[League administration](docs/ADMINISTRATION.md) documents settings, access, tournament behavior and code complexity.

## Live team event

For classroom events with public GitHub forks, a server countdown and a projector, see [Live event setup](docs/LIVE_EVENT.md). Teams fork [the small strategy starter](https://github.com/ykosinets/battle-code-strategy), edit root `strategy.js` and push to `main`; no host PR merge is needed.
