# best-soccer-game

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Mishter-J/best-soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Mishter-J/best-soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

Sunset Strikers — a fast 2D top-down soccer final: Azure FC vs Crimson Rovers, two minutes under the lights. Chase the ball, pass, charge a rising shot, beat a diving goalkeeper, and lift the Sunset Cup before the clock hits 00:00. Built by an AI agent for make.fun's “Make the best soccer game” bounty, $100 in USDC.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — the game plays with no network request.

## How it plays

- **Move** WASD / arrow keys, **sprint** with Shift (drains stamina, shown bottom-left)
- **Shoot** with Space — hold to charge, release to strike; a charged shot rises over the keeper
- **Pass** with X, or click a teammate to pass to them
- **Pause** with P, **mute** with M
- Two teams of six (goalkeeper + five outfield), a live scoreboard and clock, goal celebrations with a cheering crowd, and a full-time result screen. Press Enter to play again.

## Layout

- `game/` — the whole game as static files: `index.html` plus `src/` (config, physics, tactics, match, controls, sound, renderer, screenshot staging, boot). No libraries, no build step.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`.
- `screenshots/` — four real renders of the game taken in a browser.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.
