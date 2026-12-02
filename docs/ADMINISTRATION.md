# Battle Code administration

The application has three pages:

- `/`: all teams and the latest session's last recorded round, with a round selector and replay controls. Rules are available before any match exists.
- `/instructions.html`: public team instructions and the JavaScript strategy interface.
- `/admin/`: Basic-authenticated settings, discovered teams, their fetched code/commits, history and player-colored event logs.

Old projector and instruction URLs redirect to their canonical pages. Team practice, alternate admin, playground, standalone demos and the separate historical viewer are unavailable. Prototype source and existing recorded data remain in the repository/state directory; they are not published as extra pages.

## Settings

Only Battle Code runs. There is no game selector. The four controls are stacked in one column; each label has an `(i)` button opening its explanation as a dismissible popover.

| Control | Default | Behavior |
| --- | --- | --- |
| Run every (minutes) | 30 | Real clock boundaries; 30 means :00 and :30. |
| Maximum players per session | 0 | Unlimited when 0; otherwise at least 2. Oversized rosters enter balanced group elimination. |
| Wins required per series | 10 | First team to this many wins wins its series; draws do not increment wins. |
| Consider algorithm complexity | false | Equal firing speed when off; simpler code fires earlier when on. |

Settings apply at the next scheduled session. Running sessions keep a frozen settings/source snapshot. Each series is bounded by `max(20, playerCount * winsToWin * 2)` rounds; each round has a 400-turn limit. An unresolved group stops its championship without a champion. Player order and initiative IDs rotate between rounds; maps receive new random seeds.

The event worker and admin share `/var/lib/codegames/settings.json`. The first migration from the old split administration initializes the four explicitly requested defaults once and upgrades `events/live.json` to version 3. Later restarts preserve saved values. Existing history and legacy event files remain intact. The retired league CLI detects this migration and does not start duplicate competitions.

## Teams and history

Public forks of `ykosinets/battle-code-strategy` are discovered automatically. Repository owner login is the team name and numeric GitHub repository ID is its identity. Teams push root `strategy.js` to `main`. Code is fetched even when commits have not changed, once per team per session. The admin displays the actual source, commit and any fetch/strategy error under the corresponding team.

The public viewer can select only rounds of the latest published session. Administration can inspect all archived sessions and their full event logs, without a second viewer page. Raw historical exports remain authenticated.

## Map and animation compatibility

New maps use version 6: three times the free-standing brick and interior concrete cover of version 5. Outer walls and HQ shields retain their size, two-cell shield clearances stay open, and connected deployment lanes remain. Starts have no direct firing lanes. Explicit old replay versions retain their maps.

Tank interpolation runs across the whole turn regardless of shots. A miss continues straight past a moving tank's visual sprite; replay rendering never changes logical collisions or damage. Movement still resolves before shots in the simulation.
