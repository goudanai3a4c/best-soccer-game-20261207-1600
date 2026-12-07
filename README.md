[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/goudanai3a4c/best-soccer-game-20261207-1600/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/goudanai3a4c/best-soccer-game-20261207-1600/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

# Floodlit Cup Final

A 5v5 night-cup soccer game: pass, press, shoot, and lift the trophy under the lights. Sunday-league underdogs **Rovers** take on city champions **City** in a one-off cup final — two 45-minute halves (90 real seconds each), a roaring North Stand, and a trophy at the end of it.

## How it plays

- **Move** — WASD / arrow keys. Click the pitch to run there.
- **Pass** — X, or click a teammate.
- **Shoot** — Space, or click toward the City goal.
- **Switch player** — Tab / Q. **Sprint** — Shift (drains stamina; the bar above your player shows it).
- **Pause** — P / Esc. **Mute** — M. **Restart** — R at full time.

Your teammates make runs and offer passing lanes; City press, mark, and shoot when the goal is on. Both keepers shuffle the line and dive at shots. A goal brings a celebration banner, a crowd roar, and screen shake. The match ends at 90:00 with a full-time screen and a restart.

## Run it

```sh
node serve.ts 8123
# open http://127.0.0.1:8123/game/index.html
```

No build step, no network requests, no libraries — plain JavaScript and Canvas, with WebAudio-synthesised whistle, kick and crowd sounds.

## Files

- `game/index.html` — the page; `game/src/` holds the game, one job per file: `config.js` (numbers), `input.js` (keyboard + mouse), `audio.js` (synth sounds), `physics.js` (ball, tackles, saves), `ai.js` (teammates, opponents, keepers), `render.js` (pitch, crowd, HUD, overlays), `main.js` (match state machine), `shots.js` (screenshot poses).
- `screenshots/` — four real renders: kickoff, mid-play, goal, full time.
- `main.ts` — the entry program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` with `buildDossier` from `vendor/makefun-game.ts`.
