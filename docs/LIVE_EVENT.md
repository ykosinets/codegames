# Battle Code: GitHub teams

- Viewer: `/event/projector.html` (public).
- Practice and strategy API: `/event/` and `/event/instructions.html`.
- Admin: `/admin/event.html` (existing credentials).
- Starter: https://github.com/ykosinets/battle-code-strategy.

Teams fork the starter publicly, edit root `strategy.js` and push their best code to `main`. No registration, PR, merge or manual roster is needed. Each fork owner is the team name; the GitHub repository ID is its stable internal identity. Public forks are discovered every five minutes and again immediately before each session. Private repositories and detached copies are not discovered.

Sessions start at real clock :00 and :30, independently of browser activity, new commits or team readiness. The admin chooses only the number of battles per session (default five, 1–20) and random maps (default enabled). Settings apply to the next session. Every team participates together in every battle. One fetch per team freezes the code and commit for the whole session. Fetches are concurrent, not an atomic GitHub snapshot; avoid last-second pushes.

Battles run consecutively. Actual player order, spawn positions and initiative IDs rotate between battles; five battles with five teams give each team every seat once. Random maps use a new seed for each battle. With random maps disabled, all battles use seed 42. The complexity coefficient is always disabled.

The viewer plays the battles in sequence, with normal replay controls and a selector containing only battle numbers. No event name, right column, autoplay setting or fullscreen control. When playback ends, the upper-right corner shows the countdown to the next fixed half-hour. Each left-hand team card has W/D/L counters with hover explanations. These count the latest session only: a win for the winner, a loss for eliminated teams and a draw for survivors at the 400-turn limit. Equal win totals tie.

Admin team cards contain the actual fork URL, last fetched source and commit. A missing/oversized file, invalid action, runtime error or computation timeout eliminates that team. A failed Git fetch also forfeits only that team, and its error appears on its admin card. If discovery fails or fewer than two forks exist, no session is published; the next half-hour remains scheduled. A restart discards unfinished results without disabling scheduling. Missed slots are not replayed as a backlog; the worker handles the most recent overdue slot once.

## Runtime

`codegames-admin.service` keeps `NoNewPrivileges=true` and never runs strategy containers. Origin, CSRF and revision protect settings writes. Only two settings are accepted; manual roster, start, pause, timer and event-reset endpoints were removed.

`codegames-event.service` is the existing separate worker. It checks deadlines every second, fetches public GitHub forks and launches the existing isolated Docker bots. Source limit 60 KB; memory 30 KB; computation 100 ms/decision. No bot network/files/imports. DDEV uses its separate `codegames-event` extra daemon and local VM bots.

State is `/var/lib/codegames/events/live.json`. Completed session manifests are retained as `session-<uuid>.json`; replays are under `events/live/<uuid>/`. Only the latest session is available to public viewers; source code stays behind admin authentication. Legacy manual event files remain archived and are not loaded: invented demo names and paused timers do not migrate. Include this state directory with the existing server handover and backup policy.

Checks: `systemctl is-active codegames-admin codegames-event`, `journalctl -u codegames-event`, authenticated `/admin/api/event` and public `/viewer/api/event`. A stale worker heartbeat is reported in administration. Nginx continues proxying `/event/`, `/admin/` and `/viewer/api/`. Existing hourly league settings/history are unchanged; this half-hour event scheduler is separate.
