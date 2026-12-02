# Architecture

Public fork discovery supplies team identities (GitHub repository ID) and display names (owner login). Each round fetches main from every public fork into a bare local repository. Only root `strategy.ts` is read; no checkout hooks, packages or fork config execute. A trusted TypeScript 5.9.3 compiler/type definition checks source in a separate subprocess and emits standalone JS. The exact TS, JS and commit are frozen per round and retained privately.

A persistent event worker owns the three-round state machine: idle, countdown, running, paused, complete, resetting. Admin mutations require authentication, Origin, CSRF token and revision. A filesystem lock coordinates the web and worker processes. Atomic state writes preserve countdowns, sources, results and scores. Reset uses a new event identity and retains private archives. Restart during computation discards its partial results and pauses for retry.

The web process never executes strategies. Production bots run through the restricted Docker launcher: no network, read-only filesystem, fixed bootstrap, unprivileged user, no capabilities, limited resources. Local DDEV/native mode uses isolated Node VM subprocesses. Observations/actions cross JSON stdin/stdout. The trusted engine validates actions, enforces time/memory limits and turns bot failures into forfeits. Bot memory resets before each battle.

After every full round completes, its 2 or 3 replays and manifest become available together. Public API omits sources, decision logs and analysis. It exposes all rounds of the current event only. The projector queues every battle, shows 3–2–1–Start, plays its frames, then advances. New rounds append without replacing playback. Reset removes old public selection; authenticated admin history still reads old records. W/D/L totals span all 8 battles; most wins wins, with shared first place on a tie (no winner if nobody won).

Historical engines, registered JS strategies and legacy replay imports remain regression-tested, but their old practice/arcade/watch pages are not published. See [local setup](LOCAL_SETUP.md), [administration](ADMINISTRATION.md) and [production runtime](LIVE_EVENT.md).
