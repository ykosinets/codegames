# League administration

The public homepage contains only battle playback, participant cards, previous/next turn controls, a seek slider, last-turn control, replay buttons on and below the player, and playback speed. The public preview is the final recorded match in the newest run containing battles. A later skipped run leaves that last battle available. Public replay query parameters cannot select a historical match. Administrators can choose any run and battle and open its player at `/admin/watch.html?replay=…`; its page and data endpoint both require authentication.

`/admin/` requires administrator credentials. `/admin/arcade.html` contains all six editable demos. `/admin/demos/` and `/runs/` are authenticated, including direct links. The public data API strips strategy sources, decisions, events and code analyses from frames. Public playback never executes strategies.

## Settings

| Setting | Default | Behavior |
| --- | --- | --- |
| Active game | Battle Code | Exactly one game consumes its repository strategies in each run |
| Run every | 60 minutes | UTC interval boundaries, checked every minute |
| Maximum players per session | 8 | Larger multiplayer rosters enter a group elimination tournament |
| Wins required per series | 3 | A group winner must reach this many match victories |
| Notify before battle | 30 seconds | Browser reminder before the next UTC schedule boundary; must be shorter than the run interval |
| Consider algorithm complexity | Enabled | Battle Code shot priority and CodeFight critical-hit chance depend on code complexity |

Settings are frozen into each run manifest. Saved changes apply to the next slot. A series uses a new seed for every match and rotates starting slots. Each group has a safety limit of `max(20, group size × required wins × 2)` matches. Draws do not count as wins. Reaching the safety limit without a winner ends the competition without an overall champion.

Groups are assigned using a reproducible seeded shuffle and balanced sizes. A one-player group receives a bye. One group winner advances to the next round until a final winner remains. The session limit controls concurrent participants; the total registered roster remains unrestricted. CodeFight always schedules every pair once in two-player fights and awards one point per victory, with shared first place on tied points. Its existing format ignores the multiplayer session and series settings.

## Logs

Choose a run and match in the admin panel. The event log includes all recorded turns without the old recent-events truncation. Every event row uses the same player color as the front-end participant card, including CodeFight. A zero-turn strategy forfeit exposes the recorded error. Server/process errors remain in `journalctl -u codegames.service` and `journalctl -u codegames-admin.service` for the operator.

## Battle Code deployment

Map version 5 places every HQ one cell inside an outer concrete boundary. Its back touches that boundary. A one-cell brick shield protects the other sides. Two complete cells around that U-shaped shield contain no additional brick or concrete; the outer boundary remains intact. Terrain is generated independently from the seed without mirroring. The owner's tank spawns two cells inward, centered on its HQ and facing the interior. Connected deployment lanes let tanks navigate, and concrete screens prevent direct firing lanes between any starting tanks. Slot rotation moves both a player and their HQ together. Version 3 multiplayer replays without a map-version field and explicit version 4 replays retain their original layouts.

## Complexity

Shared analysis parses the entire JavaScript source with Acorn. It is a static AST metric, not execution time.

```text
score = round(0.12 × nodes + 4 × branches + 10 × loops
        + 3 × max(0, maximum nesting − 1)
        + calls + 2 × max(0, functions − 1), 2 decimals)
fire speed = round(100000 / (100 + score)) / 1000
```

Branches count `if`, ternaries, logical expressions (`&&`, `||`, `??`), non-default switch cases and catch clauses. Loops count `for`, `for…in`, `for…of`, `while` and `do…while`. Calls include function calls and constructor calls. Every function beyond the first adds a helper penalty. All source code contributes, including unused helpers. Comments, whitespace and identifier length do not directly affect the score.

Disabling **Consider algorithm complexity** gives every tank a fire-speed coefficient of 1, with rotating shot priority, and every CodeFight robot a 35% critical-hit chance. Capture Arena and Snake Bomb have no complexity-based advantage. Source validation and execution limits remain active. The setting is frozen per run and stored in each replay; historical replays without it retain complexity weighting. Changing it counts as a configuration change for the next scheduled run.

Lower complexity produces higher fire speed when the setting is enabled. Shots resolve in descending speed order. An eliminated tank's pending shot is cancelled; equal speed uses rotating initiative. The coefficient affects shot priority and does not grant extra actions. Each turn still permits one action.

Playback speed is stored for one year in the `codegames_playback_speed` preference cookie and restored on load. Viewer buttons and speed selection use a 44 px height and at least 44 px width. Controls use even integer pixel sizes, square edges and no borders; only player cards retain a 3 px top accent. The seek rail is 2 px with an 18 px circular thumb.

On desktop, the client player uses a left-hand participant column, with the arena on the right and playback controls directly beneath the arena. Narrow screens stack participant cards above the arena.

Paused replay frames show a static muzzle flash for each shot that actually fired in that turn. Playback uses the short animated flash. Waiting frames, cancelled shots and destroyed tanks have no flash. The final replay frame suppresses every muzzle flash, including in partial recordings.

The completed winner card shows an endlessly looping firework effect clipped within the card. Seeking to an earlier turn removes it. Reduced-motion preferences use a static celebration.

The admin history toolbar keeps Run and Battle selectors aligned with Refresh at the right. Save settings is a compact, right-aligned button. Open replay and Decision inspector controls are removed from the admin page.

Scheduled intervals first check for active-strategy, roster, configuration or installed-engine changes. Identical inputs skip the game and keep the previous replay visible. Documentation-only and inactive-game commits do not trigger a new battle. Unchanged checks are reused until the next interval. The first check after introducing this feature establishes a baseline by running once. Operators can use `--force` for a manual rerun in an unused slot.

The replay player has a 44 px note-icon button beside Speed. It opens the current game’s rules in a modal dialog and pauses playback. The close button, Escape key or backdrop dismisses the dialog and restores focus to the rules button.

## Battle reminders

Public viewers can click **Enable notifications** to request the browser's permission. Existing grants are reused and denied permissions are not repeatedly requested. The admin **Notify before battle (seconds)** setting defaults to 30 and is refreshed by viewers every 15 seconds. The public `/viewer/api/schedule` endpoint exposes only server time, the next UTC boundary, the active game and the lead time. Client clocks are corrected against the server clock. Each slot is reminded once across reloads and, when browser Web Locks are available, across tabs. Failed or stale schedule requests do not generate guessed reminders.

These are desktop page notifications, not background Web Push: keep a viewer tab open. Closed tabs, sleeping devices and suspended browser tabs cannot guarantee delivery at the exact second. HTTPS is required outside localhost. Browsers without the Notification API show an explanatory status. Mobile browsers may not support the desktop notification constructor. Permission is requested only after the viewer clicks the button. Changing the lead time affects future reminders without changing an already delivered reminder.

A reminder announces a **scheduled battle check**, not a guaranteed new match: the runner still skips unchanged inputs. The timer checks once per minute and server workload may delay actual execution. Manual forced runs have no advance reminder.
