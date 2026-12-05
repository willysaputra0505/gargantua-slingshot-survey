// GARGANTUA entry point: the loop that ties input, world, sound and renderer
// together. One clear job: run the game. A ?shot=start|play|survey query stages
// a deterministic screenshot scene instead of starting at the title.
import { WORLD, SHIP } from './config.js';
import {
  STEP, SCREEN_TITLE, SCREEN_PLAY, SCREEN_COMPLETE, SCREEN_OVER,
  createWorld, resetWorld, stepWorld,
} from './world.js';
import { createInput } from './input.js';
import { draw } from './render.js';
import { stageShot } from './shots.js';
import { setThrust, playEvent, toggleMute } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isFinite(seedParam) ? seedParam : (Date.now() % 2147483647);
const shotName = params.get('shot');

const world = createWorld(seed);
const input = createInput(canvas);
let paused = false;
let time = 0;

function view() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  canvas.width = width;
  canvas.height = height;
  const scale = Math.min(width / WORLD.width, height / WORLD.height);
  const spareY = height - WORLD.height * scale;
  // Portrait: push the world down so the HUD stack fits above it, and leave
  // a strip below it for the star chart, above the touch buttons.
  const portrait = height > width * 1.05;
  return {
    width,
    height,
    scale,
    ox: (width - WORLD.width * scale) / 2,
    oy: portrait ? spareY * 0.58 : spareY / 2,
    time,
    touch: input.showButtons(),
  };
}

function drawFrame() {
  draw(ctx, world, view(), { buttons: input.buttons }, paused);
}

if (shotName) {
  // Staged scene: put the world in its photogenic state and draw it at once,
  // so a headless screenshot catches the frame even without animation frames.
  const staged = stageShot(shotName, world);
  world.screen = staged.screen;
  drawFrame();
} else {
  drawFrame();
}

let last = performance.now();
let acc = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  time += dt;
  const inp = input.read();

  if (inp.mute) toggleMute();
  if (inp.pause && world.screen === SCREEN_PLAY) paused = !paused;
  if (inp.start && world.screen === SCREEN_TITLE) {
    resetWorld(world);
    paused = false;
  } else if (inp.restart && (world.screen === SCREEN_COMPLETE || world.screen === SCREEN_OVER)) {
    resetWorld(world);
    paused = false;
  } else if (inp.start && (world.screen === SCREEN_COMPLETE || world.screen === SCREEN_OVER)) {
    resetWorld(world);
    paused = false;
  }

  if (!paused && world.screen === SCREEN_PLAY && !shotName) {
    acc += dt;
    let steps = 0;
    while (acc >= STEP && steps < 5) {
      const events = stepWorld(world, inp, STEP);
      for (const e of events) playEvent(e);
      acc -= STEP;
      steps += 1;
    }
    if (steps === 5) acc = 0;
    setThrust(world.ship.thrusting);
  } else {
    setThrust(false);
  }

  input.endFrame();
  drawFrame();
}

requestAnimationFrame(frame);
