# Battle Code live team event

This mode is separate from the hourly GitHub league. It is designed for a host and roughly five teams, with a public projector and a server-owned countdown. All interface and participant instructions are English.

## Links

- Host: `/admin/event.html` — existing admin credentials; never share these with teams.
- Projector: `/event/projector.html` — public, read-only, countdown, standings and replay selection.
- Team practice: `/event/` — public, local Worker sandbox; no event points.
- Instructions: `/event/instructions.html`.
- Forkable starter: <https://github.com/ykosinets/battle-code-strategy>.

## Host checklist

1. Ask each team to fork the starter into a public GitHub repository. They edit root `strategy.js` and push their best working version to `main`. They do not open PRs into the host or starter repository.
2. Open Live event from league administration. Before a real event, use **Start new event** to clear demonstration points; old events stay archived. Register team names and repository URLs. Add/remove teams before round one.
3. Default settings: 15 minutes between rounds, one map per round, five rounds. All teams fight in one arena. Save teams & settings, then **Check repositories**. This verifies public main, strategy.js and syntax without scoring or locking the team roster. Pause the timer before running this check.
4. Open the projector on the display computer. Use Fullscreen, or the browser's fullscreen command if its embedded browser does not permit the Fullscreen API.
5. Click **Start event timer**. The server, not the browser, owns the deadline. It keeps running when the host closes their page. At zero, the worker fetches each repository's `main` branch and root `strategy.js`, freezes the fetched commits and calculates the round. The next countdown begins after computation finishes, even if spectators are still watching a replay.
6. Each team plays once in every cyclic player-order assignment. Five teams and one map produce five battles. One point per win, zero per draw. Everyone continues. Highest total after the final round wins; ties share first place.
7. Use round/battle selection and normal replay controls on the projector. It polls metadata every three seconds and auto-plays the first battle of each new round, waiting for an already playing replay to finish. Other battles remain selectable. Uncheck Auto-play new rounds for manual control.
8. **Pause timer** stops scheduling. **Start event timer** starts a full new interval. **Run round now** queues an immediate round. **Cancel round** stops an incomplete round with no points awarded. Never close/reset the live event merely to pause a replay.
9. Names and repository URLs may change between rounds; the team roster is frozen after round one. Increase the round limit to extend an event, then start the timer again if it already completed.

## Team instructions

The starter README and public instructions page contain the full API and rules. Teams may use AI. Their strategy must define synchronous `function strategy(state)` and return one of turn, move, shoot, wait. Map directions in actions are strings; `self.dir` is numeric. `state.memory` persists for one battle and resets for the next. Source limit: 60 KB; memory: 30 KB; server computation: 100 ms per decision. No network, files or imports. Practice is a convenience check; the server's isolated result is authoritative.

The code-complexity coefficient is always disabled in live events. Shots resolve after movement and equal initiative rotates by turn. Three hits destroy a tank; hitting an exposed headquarters eliminates its team. A battle draws at 400 turns.

## Failure handling

- A GitHub/network failure pauses the event and awards no points for that incomplete round. Check the public URL and `main` branch, then retry.
- A missing or oversized `strategy.js`, invalid strategy, runtime error, invalid action or timeout forfeits that team in the affected battle. Other teams continue.
- The fetched commit is shown in the host's Last fetched code and commit. GitHub fetches are concurrent, but there is no atomic cross-repository GitHub cutoff; teams should finish pushing before zero.
- A server restart during an active round discards the incomplete round and pauses scheduling. Completed rounds stay recorded. Restart during a countdown preserves the deadline; an overdue deadline is processed when the worker returns.
- Identical algorithms and balanced assignments can produce shared first place. This is expected, not a scoring failure.
- Cyclic ordering balances each team's starting position and initiative ID; it is not all possible opponent permutations.

## Runtime and deployment

`codegames-admin.service` remains unchanged with `NoNewPrivileges=true`. It never launches strategy containers. Authenticated actions validate Origin, CSRF and revision, then persist settings/commands under `/var/lib/codegames/events`.

`codegames-event.service` is a separate `codegames` user worker, using the same narrowly allowed `/usr/local/sbin/codegames-bot` launcher and Docker isolation as the existing hourly runner. It polls deadlines every second and writes progress/heartbeat. No sudoers expansion is required. Source and published rounds are frozen; only sanitized frames and standings reach the public projector. Student JS never executes in the web process or projector.

Install the tracked event unit under `/etc/systemd/system`, run `systemctl daemon-reload`, then enable/start it. Nginx must proxy `/event/` in addition to existing admin/viewer routes and accept 2 MB authenticated event bodies. The existing admin unit and hourly settings are preserved.

DDEV has a separate `codegames-event` extra daemon; restart DDEV after changing its config. The local worker uses the existing Node VM runner; staging uses production Docker bot isolation.

Useful checks: `systemctl is-active codegames-event.service codegames-admin.service`, `journalctl -u codegames-event.service`, authenticated `/admin/api/event`, public `/viewer/api/event`. Host UI reports when the worker heartbeat is stale. Event state, private replay files and archived event manifests are separate from hourly league runs. Export event downloads team strategies and round metadata; replay files remain on the server.
