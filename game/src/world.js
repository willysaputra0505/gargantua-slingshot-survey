// GARGANTUA world: the whole game state and its rules. One clear job: simulation.
// Pure logic — no DOM, no canvas, no sound — so the same step runs in the browser
// and in a headless test. A fixed STEP keeps staged screenshots deterministic.
import { WORLD, SHIP, PLANETS, ASTEROIDS, STARS, ASSIST } from './config.js';
import { mulberry32, range } from './random.js';

export const STEP = 1 / 60;
export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_COMPLETE = 'complete';
export const SCREEN_OVER = 'over';

// Events a step can raise, read by the sound layer and the renderer.
export const EVENT_SCAN = 'scan';
export const EVENT_DISCOVER = 'discover';
export const EVENT_MINE = 'mine';
export const EVENT_HIT = 'hit';
export const EVENT_ALARM = 'alarm';
export const EVENT_COMPLETE = 'complete';
export const EVENT_OVER = 'over';

const ORBIT_SQUASH = 0.62;

function planetPosition(planet) {
  return {
    x: WORLD.holeX + Math.cos(planet.angle) * planet.orbit,
    y: WORLD.holeY + Math.sin(planet.angle) * planet.orbit * ORBIT_SQUASH,
  };
}

function makeStars(random) {
  const stars = [];
  const tints = ['#ffffff', '#cfe4ff', '#ffe9c4', '#ffb3a0'];
  for (let i = 0; i < STARS.count; i += 1) {
    stars.push({
      x: random() * WORLD.width,
      y: random() * WORLD.height,
      r: range(random, 0.5, 1.8),
      alpha: range(random, 0.25, 0.95),
      color: tints[Math.floor(random() * tints.length)],
      twinkle: range(random, 0.4, 1.6),
    });
  }
  return stars;
}

function makeAsteroids(random) {
  const rocks = [];
  for (let i = 0; i < ASTEROIDS.count; i += 1) {
    const angle = random() * Math.PI * 2;
    const orbit = range(random, ASTEROIDS.minOrbit, ASTEROIDS.maxOrbit);
    const verts = [];
    const n = 7 + Math.floor(random() * 3);
    for (let v = 0; v < n; v += 1) verts.push(range(random, 0.72, 1.18));
    rocks.push({
      x: WORLD.holeX + Math.cos(angle) * orbit,
      y: WORLD.holeY + Math.sin(angle) * orbit * ORBIT_SQUASH,
      vx: range(random, -ASTEROIDS.driftMax, ASTEROIDS.driftMax),
      vy: range(random, -ASTEROIDS.driftMax, ASTEROIDS.driftMax),
      radius: range(random, ASTEROIDS.radiusMin, ASTEROIDS.radiusMax),
      verts,
      rot: random() * Math.PI * 2,
      rotSpeed: range(random, -0.5, 0.5),
      mined: false,
      respawnIn: 0,
    });
  }
  return rocks;
}

export function createWorld(seed) {
  const random = mulberry32(seed);
  const state = {
    seed,
    screen: SCREEN_TITLE,
    reason: '',
    time: 0,
    data: 0,
    best: 0,
    ship: {
      x: SHIP.startX, y: SHIP.startY, vx: 0, vy: 0,
      angle: -Math.PI / 4, fuel: SHIP.fuelMax, hull: SHIP.hullMax,
      thrusting: false, invulnerable: 0,
    },
    planets: PLANETS.map((p) => ({ ...p, scanned: false, scanProgress: 0 })),
    asteroids: makeAsteroids(random),
    stars: makeStars(random),
    log: [],
    scanTarget: null,
    alarmIn: 0,
    trail: [],
    // Visible flight record: ice mined, and gravity assists flown.
    iceMined: 0,
    iceFuel: 0,
    assists: 0,
    bestAssist: 0,
    assist: 0,
    speed: 0,
    inBand: false,
    assistEntry: 0,
    assistPeak: 0,
    assistCounted: false,
  };
  addLog(state, 'Survey ship KESTREL launched. Six worlds orbit the hole.');
  addLog(state, 'Scan each world. Mine ice asteroids for fuel.');
  return state;
}

export function resetWorld(state) {
  const fresh = createWorld(state.seed);
  fresh.best = state.best;
  Object.keys(fresh).forEach((k) => { state[k] = fresh[k]; });
  state.screen = SCREEN_PLAY;
  state.time = 0;
}

export function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function addLog(state, text) {
  state.log.push({ t: formatTime(state.time), text });
  if (state.log.length > 6) state.log.shift();
}

export function scannedCount(state) {
  return state.planets.filter((p) => p.scanned).length;
}

export function nearestUnscanned(state) {
  let best = null;
  let bestD = Infinity;
  for (const p of state.planets) {
    if (p.scanned) continue;
    const pos = planetPosition(p);
    const d = Math.hypot(pos.x - state.ship.x, pos.y - state.ship.y);
    if (d < bestD) { bestD = d; best = { planet: p, x: pos.x, y: pos.y, d }; }
  }
  return best;
}

export function nearestAsteroid(state) {
  let best = null;
  let bestD = Infinity;
  for (const a of state.asteroids) {
    if (a.mined) continue;
    const d = Math.hypot(a.x - state.ship.x, a.y - state.ship.y);
    if (d < bestD) { bestD = d; best = { rock: a, d }; }
  }
  return best;
}

export function planetVelocity(planet) {
  // The planet's own motion along its orbit: a scanner must match it.
  return {
    vx: -Math.sin(planet.angle) * planet.orbit * planet.speed,
    vy: Math.cos(planet.angle) * planet.orbit * ORBIT_SQUASH * planet.speed,
  };
}

export function distanceToHole(state) {
  return Math.hypot(WORLD.holeX - state.ship.x, WORLD.holeY - state.ship.y);
}

export function finalScore(state) {
  return state.data + Math.round(state.ship.fuel) * 2;
}

function respawnAsteroid(state, rock, random) {
  const angle = random() * Math.PI * 2;
  const orbit = range(random, ASTEROIDS.minOrbit, ASTEROIDS.maxOrbit);
  rock.x = WORLD.holeX + Math.cos(angle) * orbit;
  rock.y = WORLD.holeY + Math.sin(angle) * orbit * ORBIT_SQUASH;
  rock.vx = range(random, -ASTEROIDS.driftMax, ASTEROIDS.driftMax);
  rock.vy = range(random, -ASTEROIDS.driftMax, ASTEROIDS.driftMax);
  rock.mined = false;
  rock.respawnIn = 0;
}

// Advance the world one fixed step. `input` is { thrustX, thrustY, scan, mine }.
// Returns the list of events raised this step.
export function stepWorld(state, input, dt) {
  const events = [];
  if (state.screen !== SCREEN_PLAY) return events;
  const ship = state.ship;
  state.time += dt;

  // Planets ride their orbits.
  for (const p of state.planets) {
    p.angle += p.speed * dt;
  }

  // Thrust: fuel is the route decision — burning it now costs a later detour.
  const mag = Math.hypot(input.thrustX, input.thrustY);
  ship.thrusting = false;
  if (mag > 0.05 && ship.fuel > 0) {
    const nx = input.thrustX / Math.max(1, mag);
    const ny = input.thrustY / Math.max(1, mag);
    ship.vx += nx * SHIP.thrust * dt;
    ship.vy += ny * SHIP.thrust * dt;
    ship.angle = Math.atan2(ny, nx);
    ship.fuel = Math.max(0, ship.fuel - SHIP.fuelDrain * dt);
    ship.thrusting = true;
  }

  // The hole pulls: a free slingshot if you skim it, a grave if you fall in.
  const dx = WORLD.holeX - ship.x;
  const dy = WORLD.holeY - ship.y;
  const dHole = Math.max(1, Math.hypot(dx, dy));
  const pull = Math.min(WORLD.gravity / (dHole * dHole), WORLD.gravityCap);
  ship.vx += (dx / dHole) * pull * dt;
  ship.vy += (dy / dHole) * pull * dt;

  // Mild drag keeps the ship controllable; hard cap keeps it sane.
  const damp = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  // Flight record: speed now, and the gravity assist — the speed the hole
  // itself adds while the ship crosses its band. One assist per pass.
  const speedNow = Math.hypot(ship.vx, ship.vy);
  state.speed = Math.round(speedNow);
  const dNow = Math.hypot(WORLD.holeX - ship.x, WORLD.holeY - ship.y);
  if (dNow < ASSIST.band) {
    if (!state.inBand) {
      state.inBand = true;
      state.assistEntry = speedNow;
      state.assistPeak = speedNow;
      state.assistCounted = false;
    }
    if (speedNow > state.assistPeak) state.assistPeak = speedNow;
    const gain = Math.round(state.assistPeak - state.assistEntry);
    state.assist = gain >= ASSIST.minGain ? gain : 0;
    if (gain >= ASSIST.minGain && !state.assistCounted) {
      state.assistCounted = true;
      state.assists += 1;
    }
    if (gain > state.bestAssist) state.bestAssist = gain;
  } else {
    state.inBand = false;
    state.assist = 0;
  }

  // Soft bounce off the map edge.
  if (ship.x < 16) { ship.x = 16; ship.vx = Math.abs(ship.vx) * 0.5; }
  if (ship.x > WORLD.width - 16) { ship.x = WORLD.width - 16; ship.vx = -Math.abs(ship.vx) * 0.5; }
  if (ship.y < 16) { ship.y = 16; ship.vy = Math.abs(ship.vy) * 0.5; }
  if (ship.y > WORLD.height - 16) { ship.y = WORLD.height - 16; ship.vy = -Math.abs(ship.vy) * 0.5; }

  // Trail for the drift you can see.
  state.trail.push({ x: ship.x, y: ship.y });
  if (state.trail.length > 26) state.trail.shift();

  if (ship.invulnerable > 0) ship.invulnerable -= dt;

  // Asteroids drift, wrap, and can be mined for fuel.
  const random = mulberry32((state.seed ^ Math.floor(state.time * 60)) >>> 0);
  for (const rock of state.asteroids) {
    if (rock.mined) {
      rock.respawnIn -= dt;
      if (rock.respawnIn <= 0) respawnAsteroid(state, rock, random);
      continue;
    }
    rock.x += rock.vx * dt;
    rock.y += rock.vy * dt;
    rock.rot += rock.rotSpeed * dt;
    if (rock.x < -30) rock.x = WORLD.width + 30;
    if (rock.x > WORLD.width + 30) rock.x = -30;
    if (rock.y < -30) rock.y = WORLD.height + 30;
    if (rock.y > WORLD.height + 30) rock.y = -30;
    const d = Math.hypot(rock.x - ship.x, rock.y - ship.y);
    if (d < rock.radius + SHIP.radius && ship.invulnerable <= 0) {
      ship.hull -= 14;
      ship.invulnerable = 1;
      const nx = (ship.x - rock.x) / Math.max(1, d);
      const ny = (ship.y - rock.y) / Math.max(1, d);
      ship.vx = nx * 180;
      ship.vy = ny * 180;
      addLog(state, `Hull hit by an asteroid. Hull ${Math.max(0, Math.round(ship.hull))}.`);
      events.push(EVENT_HIT);
    }
  }

  // Planets are solid: bounce off, no damage.
  for (const p of state.planets) {
    const pos = planetPosition(p);
    const d = Math.hypot(pos.x - ship.x, pos.y - ship.y);
    if (d < p.radius + SHIP.radius && d > 0.01) {
      const nx = (ship.x - pos.x) / d;
      const ny = (ship.y - pos.y) / d;
      ship.x = pos.x + nx * (p.radius + SHIP.radius + 1);
      ship.y = pos.y + ny * (p.radius + SHIP.radius + 1);
      const dot = ship.vx * nx + ship.vy * ny;
      if (dot < 0) { ship.vx -= 1.6 * dot * nx; ship.vy -= 1.6 * dot * ny; }
    }
  }

  // Mining: hold still near ice and take fuel from it.
  if (input.mine) {
    const near = nearestAsteroid(state);
    if (near && near.d < SHIP.mineRange + near.rock.radius) {
      near.rock.mined = true;
      near.rock.respawnIn = ASTEROIDS.respawnSeconds;
      ship.fuel = Math.min(SHIP.fuelMax, ship.fuel + SHIP.mineFuel);
      state.iceMined += 1;
      state.iceFuel += SHIP.mineFuel;
      addLog(state, `Mined ice asteroid. Fuel +${SHIP.mineFuel}.`);
      events.push(EVENT_MINE);
    }
  }

  // Scanning: hold the beam on an unscanned world until the ring closes.
  // The beam only locks while the ship flies with the world — drift too fast
  // relative to it and the lock slips.
  state.scanTarget = null;
  if (input.scan) {
    let target = null;
    let targetD = Infinity;
    for (const p of state.planets) {
      if (p.scanned) continue;
      const pos = planetPosition(p);
      const d = Math.hypot(pos.x - ship.x, pos.y - ship.y);
      if (d < SHIP.scanRange + p.radius && d < targetD) { target = p; targetD = d; }
    }
    if (target) {
      state.scanTarget = target;
      const pv = planetVelocity(target);
      const relSpeed = Math.hypot(ship.vx - pv.vx, ship.vy - pv.vy);
      if (relSpeed < SHIP.scanMaxRelativeSpeed) {
        target.scanProgress += dt / SHIP.scanSeconds;
        if (target.scanProgress >= 1) {
          target.scanned = true;
          target.scanProgress = 0;
          state.data += target.data;
          addLog(state, `Scanned ${target.name}: ${target.blurb}. +${target.data} DATA.`);
          events.push(EVENT_DISCOVER);
        } else {
          events.push(EVENT_SCAN);
        }
      } else {
        target.scanProgress = Math.max(0, target.scanProgress - dt * 0.8);
      }
    }
  }
  for (const p of state.planets) {
    if (p !== state.scanTarget) p.scanProgress = Math.max(0, p.scanProgress - dt * 0.5);
  }

  // The horizon alarm: close to the hole, the ship screams.
  if (dHole < 155) {
    state.alarmIn -= dt;
    if (state.alarmIn <= 0) {
      state.alarmIn = 1;
      events.push(EVENT_ALARM);
    }
  }

  // Endings.
  if (dHole < WORLD.horizonRadius) {
    state.screen = SCREEN_OVER;
    state.reason = 'horizon';
    state.best = Math.max(state.best, finalScore(state));
    addLog(state, 'KESTREL crossed the event horizon. No signal returns.');
    events.push(EVENT_OVER);
    return events;
  }
  if (ship.hull <= 0) {
    ship.hull = 0;
    state.screen = SCREEN_OVER;
    state.reason = 'hull';
    state.best = Math.max(state.best, finalScore(state));
    addLog(state, 'Hull breach. KESTREL is silent.');
    events.push(EVENT_OVER);
    return events;
  }
  if (scannedCount(state) === state.planets.length) {
    state.screen = SCREEN_COMPLETE;
    state.best = Math.max(state.best, finalScore(state));
    addLog(state, `Survey complete. ${state.planets.length} worlds charted.`);
    events.push(EVENT_COMPLETE);
  }
  return events;
}

export { planetPosition };
