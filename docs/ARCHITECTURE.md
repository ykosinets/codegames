# Architecture

## Repository and ownership

Accepted strategies live in `strategies/<game>/<login>.js` on `main`. The path gives each account one slot per game. PR ownership validation runs the base branch's validator, fetches changed blobs through the GitHub API and parses their source without execution. A CODEOWNER reviews merges. Fork workflows receive read-only permissions. No deployment credential is stored in Actions.

The server's hourly fetch reads Git blobs from the accepted strategy directory. It does not execute scripts, hooks, workflows or engine code from that fetch. Engine deployments install a separately reviewed commit under `/opt/codegames/releases/<commit>`.

## Runtime

Systemd starts the trusted runner as the `codegames` service account. `flock` serializes manual and timer launches. Every bot is a separate Docker container with a fixed bootstrap. Only that bootstrap file is mounted read-only. Strategy source and observations travel through stdin, actions through stdout. The container has no network, runs as UID 65534, drops Linux capabilities, forbids new privileges, has a read-only filesystem, 128 MB memory, a CPU allocation and a process limit. It receives no Docker socket or credentials.

A VM context reduces accidental access to Node APIs. The per-player container is the execution boundary. The trusted host runner owns game state and validates each action. A root-owned, argument-free sudo wrapper is the service account's only Docker-launch permission. It fixes image, mounts, limits and command; the account is not added to the Docker group. The wrapper removes its container when stdin ends, the process is stopped or its maximum lifetime expires.

A player failure becomes a multiplayer forfeit or a duel loss. Surviving players continue. CodeFight has a fresh pair of bot containers for each duel. The other games rotate starting positions over their first-to-three series. Existing replay formats are reused.

## Publication

A UTC hour identifies a run. One source commit and random seed are frozen in its manifest. Replays are written to a hidden staging directory and the complete directory is atomically renamed. An atomically replaced index points at complete runs. A retry of a published hour is idempotent and repairs a missing index. A crash preserves previously published results.

The webroot is a DDEV-built static artifact. Nginx exposes published results read-only through `/runs/`; the service account writes them outside the webroot. The league viewer links to standalone game pages with a validated same-origin replay path. Replay import parses recorded source but never executes it.

Example opponents are a configurable bootstrap mode. They fill a roster only when it otherwise has fewer than two entrants. Variant graphics are applied when viewing the shared snake replay.

## Operational boundaries

A full CodeFight round robin grows quadratically with the participant count. Multiplayer observation sizes and replay memory grow with map and roster size. The service has a 50-minute deadline and bot containers have fixed resource limits. A run exceeding its operational budget remains unpublished. Set practical course cohort sizes using measured server capacity. The FPS report in `reports/` measures browser rendering on its documented hardware; it does not establish server throughput.
