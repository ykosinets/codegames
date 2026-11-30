# CodeGames

A JavaScript strategy arcade and a self-hosted hourly league. Capture Arena, Battle Code and Snake Bomb accept growing rosters. CodeFight runs a round-robin tournament of two-robot duels. Snake Circuit and Watercolor Tails render the same Snake Bomb rules with different graphics.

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

Submit a pull request containing `strategies/<game>/<your-lowercase-github-login>.js`. Games are `capture`, `tanks`, `snake` and `fight`. A GitHub account can maintain one file per game. Updating that file replaces its next-hour strategy. All three snake graphics use the `snake` strategy.

The ownership check runs trusted base-branch code and reads PR files as data. A maintainer reviews submissions before merging. Strategies become active after merging into `main` and the next hourly fetch.

[Participation guide](docs/PARTICIPATION.md) includes examples and the observation API. Browser editors save local experiments separately from repository submissions.

## Hourly league

A systemd timer starts a round every hour. The runner fetches strategy blobs from a single main-branch commit. Each strategy runs in a separate restricted Docker container. The trusted engine validates actions and records replays. Capture Arena, Battle Code and Snake Bomb play first to three wins. CodeFight schedules every pair once, awards one point per win and shares first place on tied points.

Open `/league/` for results and replay links. A Snake Bomb match can be watched in any of its three styles. Runs include UTC slots, commit IDs, seeds and frozen strategy source.

[Deployment and handover](docs/DEPLOYMENT.md) covers installation, vhost, TLS, timer/cron, monitoring, updates, rollback and migration. [Architecture](docs/ARCHITECTURE.md) describes execution boundaries and data flow.

## Source layout

- `multiplayer/` contains the live Capture Arena, Battle Code and Snake Bomb engines and UI.
- `fighting/` contains CodeFight, its robot renderer and round-robin model.
- `server/` contains the hourly runner, isolated-bot protocol and publication logic.
- `strategies/` contains GitHub-account submissions.
- `scripts/build.mjs` creates `dist/`, including the self-contained arcade and standalone demos.
- `deploy/` contains server templates and installation scripts.
- `league/` contains the results viewer.
- `reports/fps-2026-11-30/` contains the saved 90-trial performance report.

Original fixed-roster modules in `tanks/`, `tanks-three/`, `snake-bomb/` and `multiplayer/doom-legacy/` support historical replay imports and examples. Vendored Acorn and Three.js retain their MIT licenses in the corresponding `vendor/` folders.
