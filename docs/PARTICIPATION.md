# Submitting a Battle Code strategy

Fork [battle-code-strategy](https://github.com/ykosinets/battle-code-strategy) publicly, clone your fork and run `npm ci`. Edit root `strategy.ts`, keep the named `strategy(state: StrategyState): Action` function, run `npm run check`, then commit and push to your own `main`. No upstream PR or merge is needed. The matching TS starter is tracked in this server's `strategy-template/` directory.

Forks are discovered automatically; the repository owner is the team name. At each round start the server fetches each main commit once, checks against its trusted `battle-code.d.ts` and compiles TypeScript to standalone JS. It ignores fork tsconfig, build scripts and dependencies. Admin shows the exact fetched TS, commit and diagnostics. A type/runtime error forfeits that team's tank. A late push applies next round. Other teams keep playing.

See the public `/instructions.html` page and the starter README for the complete API, limits and event plan. Historical `strategies/<game>/<login>.js` files and PR-ownership checks support old engine fixtures only; they are not the submission route for this event.
