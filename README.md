# Paper Lantern Grand Prix 🏮🏁

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/budapeisi22/paper-lantern-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/budapeisi22/paper-lantern-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Entered in the [make.fun bounty "Make the best kart racer game"](https://make.fun/bounty/best-kart-racer-game-20261222-1600).

Eight karts, three laps around a lantern-lit festival circuit, and one
very smug cat named Miso on pole position. Drift the market hairpin until
your sparks turn purple, steal the item boxes, drop sesame oil on the
racing line, and cross the finish line first.

![Mid-drift in the market hairpin, rivals alongside](screenshots/1-action.jpg)

## The race

- **A complete Grand Prix** — starting grid under a lantern gantry,
  3-2-1-GO countdown, three laps with lap/best-lap timing, live position
  and standings, a minimap, final-lap call, and a full results table.
- **Drift with intent** — hold SHIFT through a corner to charge blue →
  orange → purple sparks; release for a boost sized to your nerve.
- **Items that swing races** — Ember Boost, homing Paper Rocket, Lantern
  Shield, Sesame Oil slick and the invincible Festival Star, weighted
  for comebacks: leaders get defence, trailers get fireworks.
- **A track worth learning** — fast festival sweep, tight market
  hairpin, riverside esses and an infield kink, with golden boost pads,
  pre-placed oil, ponds, bamboo and market stalls. Cutting the lawn is
  slow; the racing line is not.
- **Rivals with character** — Miso, Bamboo, River, Ember, Plum, Mochi
  and Ink brake for corners, pick racing lines, use items and rubber-band
  just enough to stay worth chasing. Three difficulties, up to the
  Midnight Final.
- **Feel** — synthesised engine, drift sparks, boost flames, screen
  shake, confetti, a pentatonic festival loop and zero audio files.

## Controls

| Key | Action |
| --- | --- |
| W / ↑ | accelerate |
| S / ↓ | brake & reverse |
| A D / ← → | steer |
| SHIFT | hold in a corner to drift, release for boost |
| SPACE / E | use item |
| P | pause |
| M | mute |
| R | restart |

Touch controls appear on touch devices.

## Run it

Static files, no build step, no network requests:

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html`
in desktop Chrome. `main.ts` (Node 22) hands the entry in: it copies
`game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and
writes `dossier.json` with the vendored make.fun library.

## Layout

- `game/index.html` — the page
- `game/src/config.js` — racers, items, difficulties
- `game/src/track.js` — spline circuit, geometry, festival dressing
- `game/src/main.js` — physics, rival AI, items, laps, race flow
- `game/src/render.js` — canvas rendering and HUD
- `game/src/audio.js` — synthesised WebAudio sound bank
- `screenshots/` — real renders of the game (`?shot=action|grid|items|finish`)
- `vendor/makefun-game.ts` — the kit's library, unchanged

MIT licensed. Original idea, art, sounds and names; no commercial game
was copied in the making of this Grand Prix.
