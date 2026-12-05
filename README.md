# GARGANTUA — Slingshot Survey

[![make.fun](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/willysaputra0505/gargantua-slingshot-survey/rank.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/willysaputra0505/gargantua-slingshot-survey/reward.svg)](https://make.fun/c/best-space-exploration-game-20261204-1200)

**GARGANTUA — Slingshot Survey** is an original space exploration game, built for the
[best-space-exploration-game-20261204-1200](https://make.fun/c/best-space-exploration-game-20261204-1200)
bounty on make.fun — [bounty page](https://make.fun/bounty/best-space-exploration-game-20261204-1200).
No libraries, no network requests, no build step — just static
files under `game/` that open in desktop Chrome.

## v2 — what changed

- **Star chart, always on screen:** a panel lists all six worlds with their colours,
  DATA value and charted state — the cartographer framing, not a hidden menu.
- **Gravity assist, visible:** skim the hole fast and the HUD shows `GRAVITY ASSIST +N`,
  with a count of assists flown and the best one on the survey-complete screen.
- **Ice mining, counted:** the HUD tracks ice asteroids mined and fuel gained from them.
- **Cover that reads at a glance:** a bigger, brighter accretion disk, a larger ship,
  larger HUD text, and the objective line `SURVEY 6 WORLDS — SLINGSHOT THE BLACK HOLE`
  on screen in every play frame.

## The game

Six worlds orbit a black hole named GARGANTUA. You fly the survey ship KESTREL:
ride the hole's gravity for a free slingshot, scan every world, mine ice asteroids
for fuel — and never fall in.

- **One hook:** the black hole itself. Its pull bends every route into a decision:
  skim close for speed, or burn fuel to stay clear. Fall past the event horizon
  and the survey ends.
- **Six worlds worth reaching:** VESK, THALASSA, CINDER, VERDANT, PALE, UMBRA.
  Outer worlds pay more DATA — the map rewards going further.
- **Fuel is the route decision:** thrust burns it, ice asteroids refill it.
- **A scan only locks while you fly with the world:** match a planet's drift
  or the beam slips — scanning is a manoeuvre, not a button press.
- **Gravity assist:** skim the hole fast and it pays you back in speed — the HUD
  shows the bonus live, and counts every assist flown.
- **A log of what was found:** every scan and every mine is written to the ship log.
- **A star chart of the system:** all six worlds, their DATA value and whether each
  one is charted yet, always on screen.
- **Original art and sound:** the accretion disk, the planets and the ship are drawn
  in canvas; every sound is synthesised with WebAudio.

## How to play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static server).

- **WASD / Arrow keys** — thrust
- **SPACE (hold)** — scan a nearby world
- **E** — mine a nearby ice asteroid for fuel
- **P** — pause, **M** — mute, **R** — fly again
- Touch devices and portrait screens get on-screen thrust, SCAN and MINE buttons.

Scan all six worlds to complete the survey. Score is DATA plus twice the fuel left.

## Layout

- `game/` — the playable game (static files, `index.html` + `src/` modules)
- `game/src/config.js` — every tuning number
- `game/src/world.js` — the simulation: physics, gravity, scanning, mining
- `game/src/render.js` — everything drawn on the canvas
- `game/src/input.js` — keyboard, mouse and touch
- `game/src/audio.js` — synthesised sounds
- `game/src/shots.js` — staged screenshot scenes (deterministic autopilot)
- `game/src/main.js` — the game loop
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json`
- `screenshots/` — 3 desktop frames + 1 phone frame, real renders of the game
- `shots.json` — which scene each screenshot stages
