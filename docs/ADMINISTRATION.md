# Battle Code administration

`/admin/` is Basic-authenticated. The public pages are `/` and `/instructions.html`. See [local setup](LOCAL_SETUP.md) for installation and credentials.

- **Start game**: arms round 1 for five minutes later. Disabled while an event is active or complete.
- **Pause / Resume**: freezes/resumes the remaining countdown. During computation, pauses before the next round; it does not suspend a partially simulated battle. Resume then grants that round's full preparation interval.
- **Reset**: cancels the current round, clears current event scores/timer, returns to idle. Already archived replays remain available. Start begins a new event.
- **Consider algorithm complexity**: off by default. Equal shot priorities rotate each turn. Enabling gives simpler algorithms earlier shots. Changes apply next round; running rounds keep frozen settings.

The fixed plan is 2 battles after 5 minutes, 3 battles 15 minutes after round 1 starts, 3 battles 10 minutes after round 2 starts. All teams play together; no cap, group elimination or first-to-win loop. Random maps and actual player order rotate between battles. Most wins over eight battles wins; ties share first place. Each battle is bounded at 400 turns. Unchanged commits still participate.

Fork owners are team names, numeric GitHub repository IDs are identities. Public forks are discovered on startup, every five minutes and immediately before a round. Each `main` is fetched once per round, root `strategy.ts` is checked/compiled, and the exact TS, JS, SHA and errors are associated with the team in private state. Expand Last fetched TypeScript and commit to inspect. Compiler failures forfeit only that team. Discovery outages/fewer than two teams pause the round; Resume retries. No fork build scripts, npm install or custom tsconfig are used.

The projector starts at the first battle of the latest round, adds later rounds to its queue, and plays every battle with a countdown intro. The round selector reviews all rounds in the current event. A manual pause/seek stops automatic progression until playback resumes. Rules are always available. Admin history includes archived sessions and player-colored logs; raw sources/recordings stay private.

State version 4 requires Start explicitly. Migration archives old sessions and initializes an idle event, preserving records and the saved complexity option. Restarts preserve countdown/paused state. Interrupted computation discards partial results and pauses for Resume. The legacy cron runner refuses to run when managed event state exists. Production uses the persistent event service, not a second timer.
