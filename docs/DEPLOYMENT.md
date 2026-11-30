# Deployment and handover

## Inventory

The staging URL is https://codegames.ykosinets.duckdns.org. The public source repository is https://github.com/ykosinets/codegames. Local development uses DDEV and the `codegames` project name. The webroot contains a static build, and the hourly process is a host systemd service using separate per-player Docker containers.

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
| Scheduler | `codegames.timer` and `codegames.service` |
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
sudo WEB_ROOT=/var/www/codegames ./deploy/install.sh
sudo DOMAIN=codegames.example.org WEB_ROOT=/var/www/codegames ./deploy/configure-nginx.sh
sudo systemctl start codegames.service
```

The Nginx script reuses an existing certificate or obtains a webroot certificate when one is absent. For a new domain it creates a non-interactive Let's Encrypt account without a contact email; operators can add an ACME contact email using Certbot. It installs an automatic-renewal reload hook. Existing vhost configuration is backed up under `/var/backups/codegames/` before replacement.

The timer is enabled by the installer and runs at every hour boundary with one-second accuracy. `Persistent=true` schedules one catch-up after downtime. Run IDs are UTC hour slots. A manual launch during an active run is rejected by `flock`. A completed slot is skipped on retry. The service deadline is 50 minutes. It uses the source code already installed in `/opt/codegames/current` and fetches strategy blobs from `main` at the start of every run.

## Configuration

Copy and edit `deploy/config.example.json` at `/etc/codegames/config.json`.

- `repository` and `branch` identify the accepted strategy registry.
- `stateDirectory` stores run state and published data. The default matches the Nginx template.
- `demoFallback` adds named example opponents until a game has two entrants. It is enabled for the initial staging setup. Set it to `false` for participant-only runs.
- `games` selects the mechanics to run. Snake variants share a recorded `snake` match.
- `bot.startupMs` and `bot.decisionMs` control startup and IPC deadlines. VM computation is additionally limited to 100 ms.

The service account must own the state directory. Configuration, engine files and the launcher must remain root-owned. Review source changes before installing a release. The runtime image contains the executable used by both the launcher and the trusted host process; pin and test a new digest when upgrading Node.

## Scheduling alternatives

Change the systemd schedule with an override and then reload the daemon.

```ini
# sudo systemctl edit codegames.timer
[Timer]
OnCalendar=
OnCalendar=*-*-* *:00:00
```

```sh
sudo systemctl daemon-reload
sudo systemctl restart codegames.timer
```

For conventional cron, disable the timer and create `/etc/cron.d/codegames` with this line. Install only one scheduler.

```cron
0 * * * * codegames cd /opt/codegames/current && CODEGAMES_CONFIG=/etc/codegames/config.json /usr/bin/flock -n /var/lib/codegames/runner.lock /opt/codegames/bin/node server/run.mjs >> /var/lib/codegames/cron.log 2>&1
```

Systemd's service timeout does not apply to a plain cron command. Add `timeout 50m` before `flock` when choosing cron, and monitor its exit status. The shipped setup uses systemd.

## Operations

```sh
sudo systemctl list-timers codegames.timer
sudo systemctl status codegames.service
sudo journalctl -u codegames.service -n 100 --no-pager
sudo systemctl start codegames.service
sudo nginx -t
curl -I https://codegames.example.org/league/
curl https://codegames.example.org/runs/index.json
sudo docker ps --filter name=codegames-bot-
```

A successful service exit publishes a complete run or reports an already-published slot. The league page shows the commit, UTC slot, standings and links to every recorded match. Failed runs keep earlier published results intact and produce a nonzero service exit. A bot's strategy failure is recorded as a forfeit and does not fail the whole run.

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
