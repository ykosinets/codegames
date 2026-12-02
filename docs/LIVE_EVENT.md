# Battle Code setup

Only three pages are published: `/`, `/instructions.html` and `/admin/`.

Teams fork https://github.com/ykosinets/battle-code-strategy publicly, edit root `strategy.js` and push to `main`. Owners become team names automatically. No registration, PR or host merge is required. Public forks are discovered every five minutes and again before each scheduled session. At least two forks are required. Invalid/missing code or a failed team fetch forfeits that team; a discovery outage skips publication while keeping the next check scheduled.

The admin controls interval, maximum arena size, wins per series and code complexity. Defaults are 30 minutes, unlimited teams, ten wins and complexity off. Deadlines align with real clock boundaries. Unchanged commits still participate. All teams play together unless the configured limit requires balanced championship groups. Sources/settings are frozen per session. Late pushes apply next time; GitHub fetches are concurrent, not an atomic cross-repository snapshot.

At `/`, the latest recorded round of the latest session opens automatically. The selector reviews other rounds in that session. W/D/L counters on team cards describe the session; eliminated players lose, and survivors at the turn limit draw. Rules remain accessible while waiting for the first match. Full history/logs and fetched sources stay behind `/admin/` authentication.

## Runtime and handover

`codegames-admin.service` remains protected with `NoNewPrivileges=true` and never executes student code. Origin, CSRF and revisions protect settings writes. `codegames-event.service` is the single persistent scheduler and isolated bot runner. The old `codegames.timer` is disabled by installation; its legacy CLI also exits once unified state version 3 exists, preventing duplicate competitions.

State: `/var/lib/codegames/settings.json`, `events/live.json`, archived `events/session-<uuid>.json` and private replays under `events/live/<uuid>/`. Keep this directory in the handover/data-retention policy. Migration initializes the new requested defaults once and preserves recorded sessions. An interrupted session is discarded without partial scores; the next configured deadline remains active. Overdue slots are not replayed as an accumulated backlog.

Student JS remains isolated: 60 KB source, 30 KB strategy memory, 100 ms computation per decision, no network/files/imports. DDEV uses the existing separate admin/event daemons with local VM bots; staging uses the narrow Docker launcher. No security protection or sudoers scope is expanded.

Build with `ddev build`; test with `ddev test`. Nginx serves root, `/instructions.html` and `/viewer/{app.js,style.css,site.css}`; it proxies admin, viewer API and retired event paths to the backend. The latter returns redirects or 404, so removed old static files cannot expose extra interfaces. Install the tracked admin/event units, enable those two services and disable the legacy timer. Check service heartbeat via `/viewer/api/event` and `journalctl -u codegames-event`.
