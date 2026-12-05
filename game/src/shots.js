// Staged screenshot scenes: each one plays the real rules forward from a fresh
// world for a fixed time, steered by a simple autopilot, so the frame is what a
// real game looks like and the same seed always gives the same frame. One clear
// job: put the world into a photogenic state for ?shot=start|play|survey.
import { WORLD, SHIP } from './config.js';
import {
  STEP, SCREEN_TITLE, SCREEN_PLAY, SCREEN_COMPLETE, SCREEN_OVER,
  resetWorld, stepWorld, nearestUnscanned, nearestAsteroid, distanceToHole,
  scannedCount, planetVelocity,
} from './world.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 300;
const SURVEY_LIMIT_SECONDS = 600;

// Steer toward a goal point at a chosen speed, by desired velocity.
function steerTo(state, gx, gy, speed) {
  const ship = state.ship;
  const dx = gx - ship.x;
  const dy = gy - ship.y;
  const d = Math.max(1, Math.hypot(dx, dy));
  const vx = (dx / d) * speed;
  const vy = (dy / d) * speed;
  return { x: (vx - ship.vx) / SHIP.thrust, y: (vy - ship.vy) / SHIP.thrust };
}

// A waypoint on a safe ring around the hole, when the direct line to the goal
// would pass too close to it. Each waypoint swings the ship's angle toward
// the goal's, so the route converges instead of orbiting forever.
function routeAroundHole(state, gx, gy) {
  const sx = state.ship.x;
  const sy = state.ship.y;
  const hx = WORLD.holeX;
  const hy = WORLD.holeY;
  const dx = gx - sx;
  const dy = gy - sy;
  const len2 = dx * dx + dy * dy;
  let t = ((hx - sx) * dx + (hy - sy) * dy) / Math.max(1, len2);
  t = Math.max(0, Math.min(1, t));
  const cx = sx + dx * t;
  const cy = sy + dy * t;
  if (Math.hypot(hx - cx, hy - cy) >= 150) return null;
  const shipAngle = Math.atan2(sy - hy, sx - hx);
  const goalAngle = Math.atan2(gy - hy, gx - hx);
  let diff = goalAngle - shipAngle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const wa = shipAngle + Math.sign(diff || 1) * 0.7;
  return { x: hx + Math.cos(wa) * 300, y: hy + Math.sin(wa) * 300 };
}

/**
 * The autopilot: chase the nearest unscanned world, skim the hole for speed,
 * mine ice when fuel runs low, and never fall in. It routes around the hole
 * instead of flying through it: a straight line at a world on the far side
 * would end at the event horizon.
 */
function autopilot(state) {
  const ship = state.ship;
  const dHole = distanceToHole(state);
  let tx = 0;
  let ty = 0;

  // Flee the hole first: inside 150 the pull starts to beat the engine, and
  // the closer the ship gets the harder it must burn to get out. Inside 150
  // there is no other business: burn out, full thrust, nothing else.
  if (dHole < 150) {
    const ax = (ship.x - WORLD.holeX) / Math.max(1, dHole);
    const ay = (ship.y - WORLD.holeY) / Math.max(1, dHole);
    return { thrustX: ax * 2, thrustY: ay * 2, scan: false, mine: false };
  }
  if (dHole < 175) {
    const ax = (ship.x - WORLD.holeX) / Math.max(1, dHole);
    const ay = (ship.y - WORLD.holeY) / Math.max(1, dHole);
    const strength = 1 + (175 - dHole) / 40;
    tx = ax * strength;
    ty = ay * strength;
  }

  // Near the hole the ship flies slow: speed is what kills, not the pull.
  const nearHole = dHole < 240;
  const capSpeed = (speed) => (nearHole ? Math.min(speed, 140) : speed);

  // Low on fuel: go mine the nearest ice rock — before chasing anything else.
  // Fuel is the route decision, and an empty tank near the hole is a grave.
  if (ship.fuel < 65) {
    const near = nearestAsteroid(state);
    if (near) {
      const wp = routeAroundHole(state, near.rock.x, near.rock.y);
      const goal = wp ?? { x: near.rock.x, y: near.rock.y };
      // Arrive, don't overshoot: desired speed falls as the goal gets close.
      const speed = capSpeed(wp ? 230 : Math.min(230, near.d * 0.9));
      const s = steerTo(state, goal.x, goal.y, speed);
      tx += s.x;
      ty += s.y;
      if (near.d < SHIP.mineRange + near.rock.radius) return { thrustX: tx, thrustY: ty, scan: false, mine: true };
      return { thrustX: tx, thrustY: ty, scan: false, mine: false };
    }
  }

  // Otherwise chase the nearest world left to scan.
  const target = nearestUnscanned(state);
  if (target) {
    // Close in: match its orbit, or the scan beam never locks — the ship
    // must fly with the world, not past it.
    if (target.d < SHIP.scanRange + target.planet.radius + 40) {
      const pv = planetVelocity(target.planet);
      const vx = pv.vx + (target.x - ship.x) * 0.6;
      const vy = pv.vy + (target.y - ship.y) * 0.6;
      tx += (vx - ship.vx) / SHIP.thrust;
      ty += (vy - ship.vy) / SHIP.thrust;
      const relSpeed = Math.hypot(ship.vx - pv.vx, ship.vy - pv.vy);
      const scan = target.d < SHIP.scanRange + target.planet.radius + 6
        && relSpeed < SHIP.scanMaxRelativeSpeed;
      return { thrustX: tx, thrustY: ty, scan, mine: false };
    }
    const wp = routeAroundHole(state, target.x, target.y);
    const goal = wp ?? { x: target.x, y: target.y };
    const speed = capSpeed(wp ? 230 : Math.min(230, target.d * 0.9));
    const s = steerTo(state, goal.x, goal.y, speed);
    tx += s.x;
    ty += s.y;
    return { thrustX: tx, thrustY: ty, scan: false, mine: false };
  }
  return { thrustX: tx, thrustY: ty, scan: false, mine: false };
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * start: title over a live map. play: mid-survey, a few worlds charted.
 * survey: the survey finished — all six worlds scanned.
 */
export function stageShot(name, world) {
  if (name !== 'play' && name !== 'survey') {
    // Title: let the planets drift a while, ship still docked.
    for (let i = 0; i < START_SECONDS / STEP; i += 1) {
      for (const p of world.planets) p.angle += p.speed * STEP;
    }
    return { screen: SCREEN_TITLE };
  }
  resetWorld(world);
  const limit = name === 'survey' ? SURVEY_LIMIT_SECONDS : PLAY_SECONDS;
  for (let i = 0; i < limit / STEP; i += 1) {
    stepWorld(world, autopilot(world), STEP);
    if (world.screen !== SCREEN_PLAY) break;
    if (name === 'play') {
      const n = scannedCount(world);
      // The cover wants a mid-survey frame with the ship ON the beam beside
      // the disk: three worlds charted, the ship locked on the next one, and
      // the hole close behind it — not a finished survey, not an empty map.
      // Wait for that frame; fall back to any 3-charted frame after 150 s.
      if (n >= 3 && world.scanTarget && distanceToHole(world) < 330) break;
      if (n >= 3 && i * STEP > 150) break;
    }
  }
  return { screen: world.screen };
}
