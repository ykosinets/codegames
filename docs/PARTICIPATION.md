# Submitting a strategy

Fork the repository and create a branch in your fork. Add one JavaScript file under the selected game folder, using your exact lowercase GitHub login. For example, `strategies/snake/robin.js` belongs to the account `robin`. Open a pull request to `main`.

One account has one file per game. Only the administrator-selected game participates in scheduled runs (Battle Code by default). Replace its contents to submit a new version. Separate branches are useful for preparing a change, while `main` stores the accepted roster. The scheduled runner uses the latest accepted version at the start of a run. Already recorded matches keep their original source.

Each PR checks path ownership and JavaScript syntax. Maintainers review and merge submissions. Maintainers can change engine and deployment files through reviewed maintenance PRs. The ownership check allows a participant to edit only that participant's strategy files. GitHub identity establishes account ownership; account registration itself is managed by GitHub.

## Snake Bomb, Snake Circuit and Watercolor Tails

All three styles share one file under `strategies/snake/`.

```js
function strategy(state) {
  const choices = state.sensors.options.filter(option => option.safe && !option.danger);
  choices.sort((a, b) => b.space - a.space);
  return {
    turn: choices[0]?.turn || 'forward',
    bomb: state.self.bombCooldown === 0
  };
}
```

`turn` is `forward`, `left` or `right`. A step always moves one cell. `bomb` requests a bomb on the vacated tail cell. State includes `self`, `players`, `enemies`, `map`, `bombs`, `danger` and `sensors.options`. Each enemy bomb removes one tail cell, and a hit at length four eliminates. Own bombs are harmless. Cooldown is three full intervening turns.

## CodeFight

```js
function strategy(state) {
  return { type: state.self.hp < 25 ? 'rest' : 'kick' };
}
```

Choose `punch`, `kick`, `block`, `dodge` or `rest`. State includes `self`, `enemy`, `tick` and persistent `memory`. Simpler code increases the frozen critical-hit probability. Every pair in the roster plays one duel. A win is one point. Draws and losses earn zero.

## Capture Arena and Battle Code

```js
function strategy(state) {
  if (state.tick % 3 === 0) return { type: 'turn', direction: 'east' };
  return { type: state.tick % 2 === 0 ? 'move' : 'shoot' };
}
```

Actions are `turn`, `move`, `shoot` and `wait`. Absolute directions are `north`, `east`, `south` and `west`. Each action costs one turn. Use each game's Rules button for its full observation shape. Working reference strategies are in `multiplayer/doom-legacy/examples.mjs` and `tanks-three/examples.mjs`.

## Execution

Define a synchronous `strategy(state)` function. `state.memory` persists between calls in one match and resets for the next match. Seeded `Math.random()` reproduces the same sequence for replayable matches. Return a plain JSON action. Source is limited to 60,000 bytes and persistent memory to 30 KB.

The server gives the computation a 100 ms VM deadline inside a per-player container and a 250 ms request deadline including IPC. Container startup has a separate 15-second deadline. Runtime errors, malformed actions and timeouts forfeit only the affected player or duel. Source cannot rely on network requests, file access or imports.

The server starts example opponents when fewer than two submitted strategies exist and `demoFallback` is enabled. They are visibly named Example 1 or Example 2. Set `demoFallback` to `false` for a league consisting entirely of registered submissions; games with insufficient participants then publish a skipped result.
