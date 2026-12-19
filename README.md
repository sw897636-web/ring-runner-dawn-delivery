# Ring Runner — Dawn Delivery

[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/sw897636-web/ring-runner-dawn-delivery/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/sw897636-web/ring-runner-dawn-delivery/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A complete little flight game built for the [make.fun](https://make.fun/bounty/best-flight-game-20261219-1200)
best flight game bounty: one cream-and-red mail plane, one low-poly river
valley at dawn — patchwork fields, a winding river, snow peaks, a village
with lit windows — and three sorties to fly before breakfast.

**Play it:** open `game/index.html` in desktop Chrome (any static server
works too). No build step, no network requests, no dependencies: pure
Canvas 2D with a real 3D projection and painter-sorted terrain, and every
sound synthesized live with WebAudio.

## The three sorties

1. **Ring Slalom** — take off from the home strip and thread six glowing
   rings up the valley in order.
2. **Mail Drop** — start airborne over the village with four parcels; drop
   them onto three painted farm targets with SPACE. Parcels carry your
   speed forward, so fly low and slow.
3. **Crosswind Home** — a stiff west wind pushes you off the strip; crab
   into it on final, touch down and roll to a stop.

Scoring rewards a quick time, accuracy, fuel left in the tank and an
unbent airframe. Fuel burns with throttle and only refills parked on the
home strip (where the crew also patches your hull), so every sortie is a
small decision about how hard to push her.

## Flying her

| Keys | What they do |
| --- | --- |
| W / S or ↑ / ↓ | pitch (S pulls the nose up, like a real stick) |
| A / D or ← / → | bank left / right — bank makes the turn |
| SHIFT / CTRL or + / − | throttle up / down (mouse wheel works too) |
| C | cockpit ⇄ chase view |
| SPACE | drop a mail parcel |
| Drag mouse | look around (she drifts back to ahead) |
| R | restart the sortie |
| N | next sortie after completing one |
| M | mute |
| ESC | back to the menu |

Mind the discipline: below **58 kt** she stalls — nose drops, airframe
buffets, height melts until speed returns. Above **182 kt** the airframe
starts taking damage. Landings are judged honestly: greased, firm, heavy,
a rough field arrival, or a red CRASHED banner if you ask too much of her.
Hands off, she trims for a gentle climb and eases her wings level — kind,
but the valley, the wind and the fuel gauge are all real.

## How it is built

`game/` is split by single job, named for what each file does:

- `js/world.js` — terrain height, river, patchwork fields, runway, village
- `js/aircraft.js` — the mail plane's state, chase body, lit cockpit gauges
- `js/physics.js` — throttle/energy, stall, overspeed, wind, landings
- `js/missions.js` — the three sorties, objectives and scoring
- `js/render.js` — 3D camera projection and painter-sorted dawn valley
- `js/hud.js` — altitude/speed/compass, fuel and hull, banners, menu
- `js/input.js` — keyboard, mouse look, menu clicks
- `js/audio.js` — synthesized engine, wind, chimes and thumps
- `js/main.js` — boot, fixed-step loop, mission flow

`main.ts` at the root is the make.fun hand-in program: it copies `game/`
and `screenshots/` to `/output` (or `MAKEFUN_OUTPUT_DIR`) and writes
`dossier.json` with `buildDossier` from `vendor/makefun-game.ts`, the
kit's file unchanged. Screenshot poses `#shot1`–`#shot4` freeze real
gameplay moments for the entry's four screenshots.

MIT licensed. Original art, names and sounds — dawn post, not a copy of
anyone's sky.
