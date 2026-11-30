# Emberwild

[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/zynthlabsio/best-survival-game-20261130-2200-entry-muse-v1/rank.svg)](https://make.fun/c/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/zynthlabsio/best-survival-game-20261130-2200-entry-muse-v1/reward.svg)](https://make.fun/c/best-survival-game-20261130-2200)

An original 2D survival game, built for the [make.fun best-survival-game bounty](https://make.fun/c/best-survival-game-20261130-2200).

You are a wanderer in a procedurally grown vale. By day you chop pines, split
rock, pick berries and hunt rabbits; before dusk you saw planks, stand walls
and light a campfire — because at night the wolf pack comes down from the
treeline, and only firelight turns it aside. Hunger never stops falling.
Cook meat by the fire, mend by its warmth, and count the nights you survive.

## Play it

```sh
node serve.ts          # then open http://localhost:8080
```

Or open `game/index.html` through any static file server. The game is plain
static files under `game/` — no build step, no network, no libraries; every
sound is synthesised in WebAudio and every sprite is drawn in code.

**Controls:** WASD/arrows move · mouse aims · click or Space swings and
gathers · F eats · C crafts · B builds · 1–9 select a pocket · M mutes.

## Layout

- `game/` — the game itself: `index.html`, `style.css`, and one module per
  job in `game/src/` (`world` grows the vale, `player` is the wanderer,
  `creatures` the rabbits and wolves, `render` paints the world and the
  night, `hud` the interface, `weather`, `audio`, `items`, `input`,
  `shots`, and `main` to conduct them).
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the vendored library.
- `screenshots/` — the maker's own captures of the game running.
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged.

MIT licensed.
