# Architecture

## Repository and ownership

Accepted strategies live in `strategies/<game>/<login>.js` on `main`. The path gives each account one slot per game. PR ownership validation runs the base branch's validator, fetches changed blobs through the GitHub API and parses their source without execution. A CODEOWNER reviews merges. Fork workflows receive read-only permissions. No deployment credential is stored in Actions.

The server's scheduled fetch reads Git blobs from the accepted strategy directory. It does not execute scripts, hooks, workflows or engine code from that fetch. Engine deployments install a separately reviewed commit under `/opt/codegames/releases/<commit>`.

## Runtime

Systemd starts the trusted runner as the `codegames` service account. `flock` serializes manual and timer launches. Every bot is a separate Docker container with a fixed bootstrap. Only that bootstrap file is mounted read-only. Strategy source and observations travel through stdin, actions through stdout. The container has no network, runs as UID 65534, drops Linux capabilities, forbids new privileges, has a read-only filesystem, 128 MB memory, a CPU allocation and a process limit. It receives no Docker socket or credentials.

A VM context reduces accidental access to Node APIs. The per-player container is the execution boundary. The trusted host runner owns game state and validates each action. A root-owned, argument-free sudo wrapper is the service account's only Docker-launch permission. It fixes image, mounts, limits and command; the account is not added to the Docker group. The wrapper removes its container when stdin ends, the process is stopped or its maximum lifetime expires.

A player failure becomes a multiplayer forfeit or a duel loss. Surviving players continue. CodeFight has a fresh pair of bot containers for each duel. The other games rotate starting positions over their configurable first-to-wins series. Existing replay formats are reused.

## Publication

A UTC interval boundary identifies a run. The default interval is 60 minutes. One source commit and random seed are frozen in its manifest. Replays are written to a hidden staging directory and the complete directory is atomically renamed. An atomically replaced index points at complete runs. A retry of a published slot is idempotent and repairs a missing index. A crash preserves previously published results.

The webroot is a DDEV-built static artifact. Nginx serves the public viewer and proxies `/viewer/api/`, `/admin/` and `/runs/` to a loopback Node service. Admin UI, settings, full logs, raw replays and editable playgrounds require Basic authentication. The public endpoint returns rendered game frames with decisions, event logs and code analyses removed. Recorded source is parsed to restore fire ordering but never executed during playback.

Admin settings are validated and atomically stored under the service state directory. A per-process CSRF token, exact configured Origin and revision check protect updates. Credentials use a salted scrypt hash. The admin service has no sudo rights beyond the existing account's bot launcher and cannot alter systemd units or engine files. Its systemd unit forbids privilege escalation.

Example opponents are a configurable bootstrap mode. They fill a roster only when it otherwise has fewer than two entrants. Variant graphics are applied when viewing the shared snake replay.

## Operational boundaries

A full CodeFight round robin grows quadratically with the participant count. Multiplayer observation sizes and replay memory grow with map and roster size. The service has a 50-minute deadline and bot containers have fixed resource limits. A run exceeding its operational budget remains unpublished. Set practical course cohort sizes using measured server capacity. The FPS report in `reports/` measures browser rendering on its documented hardware; it does not establish server throughput.

Browser playground strategies run in dedicated workers served with a separate CSP: network connections, script imports and nested workers are blocked. The parent administration page retains its own API permissions. This prevents playground strategy code from calling authenticated admin APIs. Production strategies retain the per-player Docker boundary.

Historical playback uses the authenticated `/admin/watch.html` player and `/admin/api/replay` endpoint. The public `/viewer/api/latest` endpoint resolves the latest recorded match itself and rejects replay selectors. The admin run index retains every published battle.
