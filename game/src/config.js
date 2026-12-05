// GARGANTUA — Slingshot Survey: every number that tunes the game lives here.
// One clear job: constants. Nothing here reads the DOM or draws anything.
export const WORLD = {
  width: 1280,
  height: 800,
  // The black hole sits at the middle of the map. Everything orbits it.
  holeX: 640,
  holeY: 400,
  horizonRadius: 46,
  diskOuterRadius: 118,
  gravity: 1400000,
  gravityCap: 500,
};

export const SHIP = {
  startX: 120,
  startY: 690,
  radius: 11,
  thrust: 240,
  maxSpeed: 320,
  drag: 0.08,
  fuelMax: 100,
  fuelDrain: 5,
  hullMax: 100,
  scanRange: 85,
  scanSeconds: 2.5,
  scanMaxRelativeSpeed: 80,
  mineRange: 70,
  mineFuel: 35,
};

// Six worlds, one orbit each. Outer worlds pay more data: the map rewards going further.
export const PLANETS = [
  { name: 'VESK', blurb: 'iron world, dead foundries', color: '#c96f4a', dark: '#5e2f1e', orbit: 150, angle: 0.6, speed: 0.050, radius: 15, data: 100, ring: false },
  { name: 'THALASSA', blurb: 'ocean world, one long storm', color: '#4aa8d8', dark: '#1d4e6e', orbit: 195, angle: 2.4, speed: 0.036, radius: 17, data: 140, ring: false },
  { name: 'CINDER', blurb: 'lava world, rivers of glass', color: '#e86a2a', dark: '#6e2a08', orbit: 240, angle: 4.1, speed: 0.027, radius: 16, data: 180, ring: false },
  { name: 'VERDANT', blurb: 'jungle world, spores in orbit', color: '#58b368', dark: '#1f4d2a', orbit: 285, angle: 5.3, speed: 0.021, radius: 18, data: 220, ring: false },
  { name: 'PALE', blurb: 'ice world, a frozen sea', color: '#dfe8f2', dark: '#6d8299', orbit: 325, angle: 1.2, speed: 0.017, radius: 16, data: 260, ring: true },
  { name: 'UMBRA', blurb: 'violet world, silent cities', color: '#8a6fd0', dark: '#3a2a63', orbit: 360, angle: 3.5, speed: 0.014, radius: 19, data: 300, ring: false },
];

export const ASTEROIDS = {
  count: 8,
  minOrbit: 175,
  maxOrbit: 560,
  radiusMin: 9,
  radiusMax: 17,
  driftMax: 14,
  respawnSeconds: 20,
};

export const STARS = { count: 230 };

export const COLORS = {
  bg: '#05070f',
  panel: 'rgba(8, 14, 26, 0.82)',
  panelLine: 'rgba(120, 180, 255, 0.25)',
  text: '#e8f0ff',
  dim: '#8fa3c0',
  data: '#54d8ff',
  fuel: '#ffb347',
  hull: '#6ee7a0',
  danger: '#ff5d5d',
  scan: '#7dffb0',
  gold: '#ffd166',
};
