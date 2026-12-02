# Deployment and handover

This document retains the original Linux provisioning procedure. For the current three-round event, use [runtime changes](LIVE_EVENT.md) and [local installation](LOCAL_SETUP.md). The active scheduler is **codegames-event.service**, alongside **codegames-admin.service**; keep **codegames.timer disabled**. Current strategies come from root `strategy.ts` on each fork's `main`, not merged files in this server repository. Compiler assets must be included in the deployment.

## Inventory

The staging URL is https://codegames.ykosinets.duckdns.org. The public source repository is https://github.com/ykosinets/codegames. Local development uses DDEV and the `codegames` project name. The webroot contains a static build, and the event worker is a persistent host systemd service using separate per-player Docker containers.

| Item | Default location |
| --- | --- |
| Reviewed engine releases | `/opt/codegames/releases/<commit>` |
| Active engine symlink | `/opt/codegames/current` |
| Node runtime | `/opt/codegames/bin/node` |
| Runner configuration | `/etc/codegames/config.json` |
| Pinned bot image | `/etc/codegames/runtime-image.txt` |
| Service account and state | `codegames`, `/var/lib/codegames` |
| Published replay data | `/var/lib/codegames/published/runs/<UTC-slot>` |
| Published run index | `/var/lib/codegames/published/index.json` |
| Static webroot | `/var/www/codegames` |
| Nginx vhost | `/etc/nginx/sites-available/codegames` |
| Scheduler | `codegames-event.service` (legacy timer disabled) |
| Restricted bot launcher | `/usr/local/sbin/codegames-bot` |
| Launcher permission | `/etc/sudoers.d/codegames-bot` |
| Nginx logs | `/var/log/nginx/codegames-{access,error}.log` |
| Runtime logs | `journalctl -u codegames.service` |

The bot image is pinned by digest in `deploy/runtime-image.txt`. The service account has sudo permission for that argument-free launcher. It has no login shell and is not a member of the Docker group.

## Development and build

Install Docker and DDEV 1.24 or newer. Clone the repository, then run the following commands in its root.

```sh
ddev start
ddev test
ddev build
ddev launch
```

The configuration provides Node 24, Nginx and a `dist/` webroot. A post-start hook installs the lockfile dependencies and builds. `ddev build` regenerates the static site after edits. Generated artifacts are ignored by Git.

## New Debian or Ubuntu server

Provide DNS A/AAAA records for the domain, inbound ports 80/443 and outbound HTTPS for GitHub and Docker Hub. Install Docker Engine, Git, Nginx, Certbot, Python 3, sudo, util-linux and a supported DDEV version using their official instructions. Start Docker.

Build with DDEV in a checkout owned by the operator account. On a server already using ports 80/443 for host Nginx, use a local DDEV override before starting it.

```yaml
# .ddev/config.local.yaml
router_http_port: "8080"
router_https_port: "8443"
```

Run `ddev start`, `ddev test` and `ddev build`. Installation copies the resulting static build and archives the current Git commit as an immutable engine release.

```sh
sudo ADMIN_ORIGIN=https://codegames.example.org WEB_ROOT=/var/www/codegames ./deploy/install.sh
sudo DOMAIN=codegames.example.org WEB_ROOT=/var/www/codegames ./deploy/configure-nginx.sh
sudo systemctl start codegames.service
```

The Nginx script reuses an existing certificate or obtains a webroot certificate when one is absent. For a new domain it creates a non-interactive Let's Encrypt account without a contact email; operators can add an ACME contact email using Certbot. It installs an automatic-renewal reload hook. Existing vhost configuration is backed up under `/var/backups/codegames/` before replacement.

The timer checks scheduling every minute with one-second accuracy. The runner derives a UTC slot from the configured interval (default 60 minutes) and skips a completed slot. `Persistent=true` checks the latest slot after downtime. No historical backlog is replayed. `flock` serializes execution and the service has a 50-minute deadline. Engine code comes from `/opt/codegames/current`; accepted strategy blobs are fetched from `main` for each new slot.

The installer starts `codegames-admin.service` on loopback port 4190. Nginx must proxy the paths from the shipped template. Admin credentials are initialized once, with the first password in root-only `/etc/codegames/initial-admin-access.txt`. Deliver this file privately, then remove the plaintext copy after the recipient has stored it. The hash file remains root:codegames 0640. Use HTTPS. Update its `origin` when transferring to a new domain. To rotate credentials, stop the admin service, securely archive/remove both credential files, rerun `scripts/admin-init.mjs /etc/codegames https://new-origin`, restore hash-file ownership/mode, then restart the service.

DDEV starts a local admin service too. Its independently generated access details live in ignored `.local-admin/initial-admin-access.txt`. The local state is `state/`; the production scheduler and Docker isolation are separate from local UI development.

## Configuration

Copy and edit `deploy/config.example.json` at `/etc/codegames/config.json`.

- `repository` and `branch` identify the accepted strategy registry.
- `stateDirectory` stores run state and published data. The default matches the Nginx template.
- `demoFallback` adds named example opponents until a game has two entrants. It is enabled for the initial staging setup. Set it to `false` for participant-only runs.
- `league` supplies initial defaults for the selected game, interval, session limit and series wins. Once saved in the admin panel, `/var/lib/codegames/settings.json` takes precedence. The legacy `games` array is ignored. Snake variants share `snake` rules.
- `bot.startupMs` and `bot.decisionMs` control startup and IPC deadlines. VM computation is additionally limited to 100 ms.

The service account must own the state directory. Configuration, engine files and the launcher must remain root-owned. Review source changes before installing a release. The runtime image contains the executable used by both the launcher and the trusted host process; pin and test a new digest when upgrading Node.

## Scheduling

Use the admin panel to change the interval. Keep the shipped timer checking every minute. For conventional cron, disable the systemd timer and check every minute with the same runner and `flock`, wrapped in `timeout 50m`; install only one scheduler. The runner's interval-slot check controls the actual frequency. Short intervals cannot overlap a running service, and long runs skip elapsed slots. Interval changes may select a new current slot on the next check; the active run retains its frozen settings.

## Operations

```sh
sudo systemctl list-timers codegames.timer
sudo systemctl status codegames.service
sudo journalctl -u codegames.service -n 100 --no-pager
sudo systemctl start codegames.service
sudo nginx -t
curl -I https://codegames.example.org/
curl -I https://codegames.example.org/admin/
sudo systemctl status codegames-admin.service
sudo docker ps --filter name=codegames-bot-
```

A successful service exit publishes a complete run, reports an already-published slot, or reports `no-changes`. The authenticated admin panel shows the commit, UTC slot, standings and every recorded match. The public homepage shows battle playback. Failed runs keep earlier published results intact and produce a nonzero service exit. A bot's strategy failure is recorded as a forfeit and does not fail the whole run.

Inspect the latest index timestamp and the journal after any failed service. Check Docker availability, DNS, disk capacity and strategy errors. Start the service again after correcting an infrastructure failure. Hidden `.slot-*` folders in the published `runs` directory can remain after forced termination; remove abandoned staging folders only after verifying the service is stopped. Published runs are retained until an operator explicitly archives or deletes them.

## Engine updates and rollback

Use a reviewed checkout and Git commit. Run `ddev test` and `ddev build`, then run the installer. The hourly fetch alone does not deploy engine changes. Preserve the previous webroot as part of the release backup if a coordinated rollback is required.

To roll back the engine, stop the timer and wait for the service to finish. Point `/opt/codegames/current` to the previous release, restore that release's built `dist/` files into the webroot, and restart the timer. Keep the replay data directory in place. The source commit that a replay records identifies its strategy snapshot, while the installed engine release identifies runtime rules; existing replay version fields preserve supported older rules.

## Backup and transfer

Back up the following items together. Preserve file ownership and modes.

- `/var/lib/codegames`, including the strategy mirror and published replay data.
- `/etc/codegames`, `/etc/sudoers.d/codegames-bot` and the installed launcher.
- `/opt/codegames/releases`, `/opt/codegames/current` and the Node executable, or their reviewed source commits and image digest for reconstruction.
- The Nginx vhost, systemd units and Certbot renewal configuration.
- ACME certificates and private keys through the operator's secure backup process.

On another server, clone the public repository and use DDEV to build and test the selected release. Run both installers, restore the state directory with `codegames:codegames` ownership, restore the configuration and provision TLS for the destination domain. Verify Nginx, service execution, the published index and at least one replay before enabling regular traffic. Run the timer listing and check the next activation time. Private keys stay in the secure server backup and are excluded from this repository.

## GitHub setup

Protect `main` with required `engines-and-build` and `strategy-ownership` checks, one CODEOWNER approval, resolved conversations and force-push/deletion protection. Maintainers handle engine/deployment PRs. Repository administrators retain the ability to bootstrap and repair the repository.

The ownership workflow uses `pull_request_target`, checks out the base commit and fetches proposed files through the read-only API. It never checks out or executes proposed strategy code. If GitHub's organization or account event policy blocks this event, explicitly allow this read-only workflow before accepting participant PRs. Keep CODEOWNER review enabled. Configure the fork workflow approval policy according to the course's enrollment model.

Official references are [DDEV configuration](https://docs.ddev.com/en/stable/users/configuration/config/), [Docker run constraints](https://docs.docker.com/reference/cli/docker/container/run/), [systemd timers](https://www.freedesktop.org/software/systemd/man/latest/systemd.timer.html) and [GitHub pull_request_target security](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target).

See [Administration](ADMINISTRATION.md) for access boundaries, settings, tournament rules and code complexity. Back up `/var/lib/codegames/settings.json` and `/etc/codegames/admin-auth.json` along with the other configuration.

## Change detection before a run

At the start of each new configured interval, the runner fetches the accepted branch and compares the active game's effective roster/source, league settings, repository/branch, example fallback, bot limits and installed engine release with the newest published run. Commit IDs alone do not trigger a game: documentation-only commits, inactive-game changes and commits that restore identical active inputs are skipped.

An unchanged interval records `no-changes` in the service journal and `schedule-check.json`, without creating a new run or replay. Minute timer checks reuse that interval's result; commits arriving after the check are considered at the next scheduled interval. Published history and the last visible battle remain available. Infrastructure failures do not advance the successful-input baseline and are retried. A published draw or insufficient-player result counts as a completed check.

The first run, or an upgrade from historical manifests without an input fingerprint, establishes a baseline by running once. A changed game, roster, source, setting or installed engine release triggers the next scheduled game.

Use `--force` on the runner command to play unchanged inputs manually. Without `--slot=...`, a forced CLI run uses the current UTC minute. An existing published slot is never overwritten, even with force; choose another minute/unused slot for another manual run. Keep the existing `flock` wrapper around manual commands.
