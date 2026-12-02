# Run Battle Code on your own computer

Use the source checkout delivered with this release. This version needs both the updated server and the TypeScript starter; the old JavaScript starter is not compatible with the new TS-only fetcher.

Extract the supplied `battle-code-event-typescript-source.zip` and enter its `CodeGames` directory. Alternatively, use the Git checkout for the matching published release. Do not clone an older `main` and assume it includes this version.

```sh
unzip battle-code-event-typescript-source.zip
cd CodeGames
```

## Recommended: DDEV

Install Git, Docker (Docker Desktop on macOS/Windows, or Docker Engine on Linux) and DDEV 1.24 or newer. Start Docker. From the **CodeGames server checkout**, not a participant fork:

```sh
ddev start
```

DDEV installs locked dependencies, builds the site/compiler, and starts the web/admin service plus the separate event worker. The first start may take several minutes. No manual cron setup is needed.

- Projector: https://codegames.ddev.site/
- Team instructions: https://codegames.ddev.site/instructions.html
- Admin: https://codegames.ddev.site/admin/

Read `.local-admin/initial-admin-access.txt` privately. Enter its username/password in the browser's authentication prompt at `/admin/`. Never commit this file. Keep Docker/DDEV running and prevent your computer from sleeping during the event. A projector connected to this computer can display the public page without exposing the admin.

Before participants fork, the delivered `strategy-template/` files must be published to the configured starter repository. Participants fork that repository, edit `strategy.ts`, and push to their own public `main`. Existing JavaScript forks must copy the TS starter files and commit them. Fork discovery needs internet access. Names come from GitHub repository owners. At least two public forks are needed. Newly created forks may take a little time to appear in GitHub's API. One fork per owner is used; no registration or upstream PR.

At `/admin/`, verify teams appear, leave complexity off, then press **Start game**. The first fetch happens after 5 minutes. Pause freezes the remaining countdown; Resume continues it. During computation, Pause means pause before the next round. Reset cancels an active round and returns to idle; archived results stay available. Press Start again for a new event. The computer's clock determines deadlines, not an open browser tab.

| Round | Normal start relative to Start | Battles |
| --- | --- | --- |
| 1 | +5 minutes | 2 |
| 2 | +20 minutes | 3 |
| 3 | +30 minutes | 3 |

Later deadlines are measured from the previous round's actual computation start. Pauses shift the schedule; pausing during computation grants the full next interval on Resume. Code is fetched once per round and frozen for its 2 or 3 battles. All eight results contribute to wins/draws/losses. No automatic event restarts after round 3. The projector plays the latest round's battles in sequence, with 3–2–1–Start intros. New rounds queue behind any playback still running. Keep the projector tab visible for continuous playback. Reloading opens the latest round from its first battle; choose an earlier round to review it.

```sh
ddev test     # regression and TypeScript/git-fetch tests
ddev build    # rebuild after source changes
ddev stop     # stop local services; preserves state
```

After changing server source, run `ddev restart`. If Docker is restarted mid-round, partial results are discarded; the admin shows a paused round. Resume retries with freshly fetched code. A GitHub discovery outage or fewer than two forks also pauses the round for a deliberate retry. A single invalid strategy forfeits only that team. Reset preserves history.

## Without DDEV

Install **Node.js 24**, npm and Git, then run from the server checkout:

```sh
npm ci
npm run dev
```

This builds the application and starts both services. Open http://localhost:4173/ or http://localhost:4173/admin/. Read credentials privately from `.local-admin/native/initial-admin-access.txt`. Use `localhost` as shown, because mutation requests check the configured origin. Ctrl+C stops both services. Restart with `npm run dev`. Native state lives in `state/native/`, separate from DDEV's `state/`.

Both local modes execute bots in isolated Node VM subprocesses. The Linux staging setup additionally uses the Docker bot launcher; running native/DDEV locally does not install or modify production services. Do not expose this local development setup as an internet server.

## Data and troubleshooting

Keep `state/` and `.local-admin/` when moving the local installation; they contain results and authentication. Dependencies and `dist/` can be rebuilt. Do not upload private state or credentials to GitHub.

- Runner offline: verify Docker is running; use `ddev logs` and `ddev exec --user=root supervisorctl status`.
- No teams: verify forks are public, forked directly from the configured starter, and have `main`. Discovery runs at startup, every five minutes, and again at round start.
- Team loses immediately: expand its **Last fetched TypeScript and commit** in admin. Check the actual SHA and compiler/runtime error. Push the fix to `main`; it applies next round, or Reset/Start for a fresh event.
- Server restarted mid-round: Resume the paused round. Already published rounds remain scored; incomplete round scores are not published.
- Browser reload does not reset the event. Use the admin Reset button.
