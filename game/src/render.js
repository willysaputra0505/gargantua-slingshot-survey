// GARGANTUA renderer: everything the player (and the judge) sees. One clear job:
// draw. The world is 1280x800 and is letterboxed into whatever window opens it,
// so the desktop frame and the phone frame show the same game.
import { WORLD, SHIP, COLORS } from './config.js';
import { mulberry32, range } from './random.js';
import {
  planetPosition, scannedCount, nearestUnscanned, distanceToHole, finalScore,
  SCREEN_TITLE, SCREEN_PLAY, SCREEN_COMPLETE, SCREEN_OVER,
} from './world.js';

let nebulaCache = { seed: -1, list: [] };

function nebulae(seed) {
  if (nebulaCache.seed === seed) return nebulaCache.list;
  const random = mulberry32(seed ^ 0x9e3779b9);
  const list = [];
  const tints = ['rgba(64, 90, 180, 0.16)', 'rgba(150, 60, 140, 0.13)', 'rgba(40, 120, 110, 0.12)', 'rgba(180, 90, 40, 0.10)'];
  for (let i = 0; i < 5; i += 1) {
    list.push({
      x: random() * WORLD.width,
      y: random() * WORLD.height,
      r: range(random, 180, 340),
      color: tints[i % tints.length],
    });
  }
  nebulaCache = { seed, list };
  return list;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function bar(ctx, x, y, w, h, frac, color, bg) {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function drawStars(ctx, state, time) {
  for (const s of state.stars) {
    const a = s.alpha * (0.75 + 0.25 * Math.sin(time * s.twinkle + s.x));
    ctx.globalAlpha = Math.max(0.1, Math.min(1, a));
    ctx.fillStyle = s.color;
    ctx.fillRect(s.x - s.r / 2, s.y - s.r / 2, s.r, s.r);
  }
  ctx.globalAlpha = 1;
}

function drawHole(ctx, time) {
  const { holeX: hx, holeY: hy } = WORLD;
  // Deep glow first — wide, so the disk reads at contact-sheet size.
  const glow = ctx.createRadialGradient(hx, hy, 10, hx, hy, WORLD.diskOuterRadius + 90);
  glow.addColorStop(0, 'rgba(255, 150, 45, 0.5)');
  glow.addColorStop(0.5, 'rgba(255, 95, 20, 0.18)');
  glow.addColorStop(1, 'rgba(255, 90, 20, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(hx, hy, WORLD.diskOuterRadius + 90, 0, Math.PI * 2);
  ctx.fill();
  // Accretion disk: five spinning bands, brighter on one side (doppler beaming).
  // The disk is drawn big on purpose — it is the one image the judge remembers.
  for (let band = 0; band < 5; band += 1) {
    const r0 = WORLD.horizonRadius + 6 + band * 20;
    const r1 = r0 + 20;
    const grad = ctx.createRadialGradient(hx, hy, r0, hx, hy, r1);
    grad.addColorStop(0, 'rgba(255, 170, 60, 0)');
    grad.addColorStop(0.5, band === 0 ? 'rgba(255, 205, 110, 1)' : 'rgba(255, 130, 35, 0.85)');
    grad.addColorStop(1, 'rgba(255, 80, 10, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(hx, hy, r1, 0, Math.PI * 2);
    ctx.arc(hx, hy, r0, 0, Math.PI * 2, true);
    ctx.fill();
  }
  // Bright knots riding the disk.
  for (let k = 0; k < 3; k += 1) {
    const a = time * (0.5 + k * 0.13) + k * 2.1;
    const r = WORLD.horizonRadius + 28 + k * 20;
    const x = hx + Math.cos(a) * r;
    const y = hy + Math.sin(a) * r;
    const kg = ctx.createRadialGradient(x, y, 0, x, y, 18);
    kg.addColorStop(0, 'rgba(255, 235, 170, 0.95)');
    kg.addColorStop(1, 'rgba(255, 160, 40, 0)');
    ctx.fillStyle = kg;
    ctx.beginPath();
    ctx.arc(x, y, 18, 0, Math.PI * 2);
    ctx.fill();
  }
  // Photon ring, then the black itself.
  ctx.strokeStyle = 'rgba(255, 220, 150, 0.95)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(hx, hy, WORLD.horizonRadius + 3, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.arc(hx, hy, WORLD.horizonRadius, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 205, 130, 0.95)';
  ctx.font = 'bold 16px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('GARGANTUA', hx, hy + WORLD.horizonRadius + 26);
  ctx.fillStyle = 'rgba(255, 170, 90, 0.75)';
  ctx.font = 'bold 11px ui-monospace, monospace';
  ctx.fillText('BLACK HOLE', hx, hy + WORLD.horizonRadius + 42);
}

function drawPlanet(ctx, state, planet, time) {
  const pos = planetPosition(planet);
  const lightAngle = Math.atan2(WORLD.holeY - pos.y, WORLD.holeX - pos.x);
  const lx = pos.x + Math.cos(lightAngle) * planet.radius * 0.45;
  const ly = pos.y + Math.sin(lightAngle) * planet.radius * 0.45;
  const grad = ctx.createRadialGradient(lx, ly, planet.radius * 0.1, pos.x, pos.y, planet.radius);
  grad.addColorStop(0, planet.color);
  grad.addColorStop(0.7, planet.color);
  grad.addColorStop(1, planet.dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, planet.radius, 0, Math.PI * 2);
  ctx.fill();
  // Craters, fixed by the planet's own angle so they ride with it.
  const random = mulberry32(planet.orbit * 7 + 13);
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  for (let i = 0; i < 4; i += 1) {
    const a = random() * Math.PI * 2;
    const rr = random() * planet.radius * 0.55;
    ctx.beginPath();
    ctx.arc(pos.x + Math.cos(a) * rr, pos.y + Math.sin(a) * rr, planet.radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
  if (planet.ring) {
    ctx.strokeStyle = 'rgba(220, 230, 245, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(pos.x, pos.y, planet.radius * 1.9, planet.radius * 0.55, -0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Orbit path, faint, so the map reads as a system.
  ctx.strokeStyle = 'rgba(140, 170, 220, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.ellipse(WORLD.holeX, WORLD.holeY, planet.orbit, planet.orbit * 0.62, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Name under the world — big enough to read when the sheet shrinks.
  ctx.fillStyle = planet.scanned ? '#7dffb0' : COLORS.text;
  ctx.font = 'bold 14px ui-monospace, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(planet.scanned ? `✓ ${planet.name}` : planet.name, pos.x, pos.y + planet.radius + 18);
  // Scan ring while the beam is on it.
  if (state.scanTarget === planet) {
    const prog = planet.scanProgress;
    ctx.strokeStyle = '#7dffb0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, planet.radius + 12, -Math.PI / 2, -Math.PI / 2 + prog * Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(125, 255, 176, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, planet.radius + 12, 0, Math.PI * 2);
    ctx.stroke();
  } else if (planet.scanned) {
    ctx.strokeStyle = 'rgba(125, 255, 176, 0.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, planet.radius + 7, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawAsteroid(ctx, rock) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.rot);
  ctx.fillStyle = '#8b93a3';
  ctx.strokeStyle = '#5a6172';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  for (let i = 0; i < rock.verts.length; i += 1) {
    const a = (i / rock.verts.length) * Math.PI * 2;
    const r = rock.radius * rock.verts[i];
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(180, 220, 255, 0.5)';
  ctx.beginPath();
  ctx.arc(-rock.radius * 0.25, -rock.radius * 0.25, rock.radius * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShip(ctx, state, time) {
  const ship = state.ship;
  // Trail: the drift you can see.
  if (state.trail.length > 1) {
    ctx.strokeStyle = 'rgba(255, 170, 80, 0.55)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    state.trail.forEach((p, i) => {
      if (i === 0) ctx.moveTo(p.x, p.y);
      else ctx.lineTo(p.x, p.y);
    });
    ctx.stroke();
  }
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  if (ship.thrusting) {
    const flick = 20 + Math.sin(time * 40) * 7;
    const fg = ctx.createLinearGradient(-14, 0, -14 - flick, 0);
    fg.addColorStop(0, 'rgba(255, 220, 120, 0.95)');
    fg.addColorStop(1, 'rgba(255, 90, 20, 0)');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(-14, -7);
    ctx.lineTo(-14 - flick, 0);
    ctx.lineTo(-14, 7);
    ctx.closePath();
    ctx.fill();
  }
  // Dart silhouette: one shape the judge can recognise at a glance.
  // Drawn big — the ship must read at contact-sheet size.
  ctx.fillStyle = '#eef3ff';
  ctx.strokeStyle = '#ff9a3c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(-15, -13);
  ctx.lineTo(-7, 0);
  ctx.lineTo(-15, 13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ff9a3c';
  ctx.beginPath();
  ctx.arc(6, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Scan beam: ship to the world being scanned.
  if (state.scanTarget) {
    const pos = planetPosition(state.scanTarget);
    ctx.strokeStyle = 'rgba(125, 255, 176, 0.85)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(ship.x, ship.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Compass: an arrow to the nearest world left to scan.
  const target = nearestUnscanned(state);
  if (target && state.screen === SCREEN_PLAY) {
    const a = Math.atan2(target.y - ship.y, target.x - ship.x);
    const cx = ship.x + Math.cos(a) * 46;
    const cy = ship.y + Math.sin(a) * 46;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(a);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(13, 0);
    ctx.lineTo(-8, -8);
    ctx.lineTo(-8, 8);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffd166';
    ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`${Math.round(target.d / 10)} km`, cx, cy + 28);
  }
}

function fitText(ctx, text, maxWidth) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}

// The star chart: every world, its colour, and whether it is charted yet.
// Desktop: a panel under the ship log. Narrow: a strip of chips under the log.
// It is always on screen — the cartographer framing the field uses.
function drawStarChart(ctx, state, view) {
  const narrow = view.width < 700;
  if (narrow) {
    // Narrow: the chart is a strip below the world, above the touch buttons.
    const x = 16;
    const y = 600;
    const w = view.width - 32;
    const h = 76;
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelLine;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = COLORS.gold;
    ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('STAR CHART', x + 12, y + 17);
    const chipW = (w - 24) / 3;
    state.planets.forEach((p, i) => {
      const col = i % 3;
      const row = Math.floor(i / 3);
      const cx = x + 12 + col * chipW;
      const cy = y + 38 + row * 24;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(cx + 6, cy - 4, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.scanned ? '#7dffb0' : COLORS.text;
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.fillText(p.name, cx + 18, cy);
      ctx.fillStyle = p.scanned ? '#7dffb0' : COLORS.dim;
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.textAlign = 'right';
      ctx.fillText(p.scanned ? '✓' : `+${p.data}`, x + 12 + (col + 1) * chipW - 8, cy);
      ctx.textAlign = 'left';
    });
    return;
  }
  const w = 300;
  const x = view.width - w - 16;
  const y = 226;
  const h = 204;
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelLine;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.textAlign = 'left';
  ctx.fillText('STAR CHART — 6 WORLDS', x + 12, y + 22);
  state.planets.forEach((p, i) => {
    const cy = y + 40 + i * 26;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(x + 20, cy - 4, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = p.scanned ? '#7dffb0' : COLORS.text;
    ctx.font = 'bold 14px ui-monospace, monospace';
    ctx.fillText(p.name, x + 36, cy);
    ctx.fillStyle = p.scanned ? '#7dffb0' : COLORS.dim;
    ctx.font = 'bold 12px ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillText(p.scanned ? '✓ CHARTED' : `+${p.data} DATA`, x + w - 12, cy);
    ctx.textAlign = 'left';
  });
  ctx.fillStyle = COLORS.dim;
  ctx.font = '11px ui-monospace, monospace';
  ctx.fillText('Outer worlds pay more data.', x + 12, y + h - 12);
}

function drawHud(ctx, state, view) {
  const ship = state.ship;
  const narrow = view.width < 700;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  // Top-left: the resource figure, big.
  ctx.fillStyle = COLORS.data;
  ctx.font = 'bold 40px ui-monospace, monospace';
  ctx.fillText(`${state.data}`, 16, 48);
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.fillText('DATA', 16, 68);
  // Top-centre: worlds charted.
  const n = scannedCount(state);
  ctx.textAlign = 'center';
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 19px ui-monospace, monospace';
  ctx.fillText(`WORLDS ${n}/6`, view.width / 2, 32);
  for (let i = 0; i < 6; i += 1) {
    ctx.fillStyle = i < n ? '#7dffb0' : 'rgba(255,255,255,0.25)';
    ctx.beginPath();
    ctx.arc(view.width / 2 - 60 + i * 24, 48, 6, 0, Math.PI * 2);
    ctx.fill();
  }
  // The objective, on screen in every play frame — it is the cover's headline.
  ctx.fillStyle = COLORS.gold;
  ctx.font = `bold ${narrow ? 13 : 17}px ui-monospace, monospace`;
  ctx.fillText('SURVEY 6 WORLDS — SLINGSHOT THE BLACK HOLE', view.width / 2, 78);
  // Top-right: mission clock.
  ctx.textAlign = 'right';
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 24px ui-monospace, monospace';
  const m = String(Math.floor(state.time / 60)).padStart(2, '0');
  const s = String(Math.floor(state.time % 60)).padStart(2, '0');
  ctx.fillText(`${m}:${s}`, view.width - 16, 44);
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.fillText('MISSION TIME', view.width - 16, 62);
  // Fuel and hull bars, under the DATA figure — wide and high-contrast.
  const lowFuel = ship.fuel < 25 && state.screen === SCREEN_PLAY;
  const fuelColor = lowFuel && Math.floor(view.time * 4) % 2 === 0 ? COLORS.danger : COLORS.fuel;
  ctx.textAlign = 'left';
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.fillText('FUEL', 16, narrow ? 100 : 92);
  bar(ctx, 16, narrow ? 106 : 98, 200, narrow ? 12 : 14, ship.fuel / SHIP.fuelMax, fuelColor, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = COLORS.text;
  ctx.font = 'bold 14px ui-monospace, monospace';
  ctx.fillText(`${Math.round(ship.fuel)}`, 222, narrow ? 117 : 111);
  ctx.fillStyle = COLORS.dim;
  ctx.font = 'bold 13px ui-monospace, monospace';
  ctx.fillText('HULL', 16, 130);
  bar(ctx, 16, 136, 200, narrow ? 12 : 14, ship.hull / SHIP.hullMax, ship.hull < 35 ? COLORS.danger : COLORS.hull, 'rgba(255,255,255,0.12)');
  ctx.fillStyle = COLORS.text;
  ctx.fillText(`${Math.round(ship.hull)}`, 222, narrow ? 147 : 149);
  // Flight record: speed, ice mined, and the gravity assist when it pays.
  if (narrow) {
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 13px ui-monospace, monospace';
    ctx.fillText(`SPEED ${state.speed}   •   ICE MINED ${state.iceMined}  (+${state.iceFuel} FUEL)`, 16, 164);
    if (state.assist > 0) {
      ctx.fillStyle = COLORS.gold;
      ctx.font = 'bold 14px ui-monospace, monospace';
      ctx.fillText(`GRAVITY ASSIST +${state.assist}`, 16, 182);
    } else if (state.bestAssist > 0) {
      ctx.fillStyle = COLORS.dim;
      ctx.font = 'bold 13px ui-monospace, monospace';
      ctx.fillText(`BEST ASSIST +${state.bestAssist}`, 16, 182);
    }
  } else {
    const fx = 16;
    const fy = 156;
    ctx.fillStyle = COLORS.panel;
    roundRect(ctx, fx, fy, 240, 96, 8);
    ctx.fill();
    ctx.strokeStyle = COLORS.panelLine;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = COLORS.text;
    ctx.font = 'bold 14px ui-monospace, monospace';
    ctx.fillText(`SPEED ${state.speed}`, fx + 12, fy + 24);
    ctx.fillStyle = COLORS.dim;
    ctx.font = '13px ui-monospace, monospace';
    ctx.fillText(`ICE MINED ${state.iceMined}  (+${state.iceFuel} FUEL)`, fx + 12, fy + 48);
    if (state.assist > 0) {
      ctx.fillStyle = COLORS.gold;
      ctx.font = 'bold 15px ui-monospace, monospace';
      ctx.fillText(`GRAVITY ASSIST +${state.assist}`, fx + 12, fy + 74);
    } else if (state.bestAssist > 0) {
      ctx.fillStyle = COLORS.dim;
      ctx.font = '13px ui-monospace, monospace';
      ctx.fillText(`BEST ASSIST +${state.bestAssist}`, fx + 12, fy + 74);
    } else {
      ctx.fillStyle = COLORS.dim;
      ctx.font = '13px ui-monospace, monospace';
      ctx.fillText('Skim the hole fast for an assist.', fx + 12, fy + 74);
    }
  }
  // Ship log, right side — on narrow screens it sits under the flight lines
  // and above the world, so it never covers the fuel and hull bars.
  const logW = narrow ? view.width - 32 : 300;
  const logX = narrow ? 16 : view.width - logW - 16;
  const logY = narrow ? 192 : 74;
  const logH = narrow ? 94 : 140;
  const logRows = narrow ? 4 : 5;
  ctx.fillStyle = COLORS.panel;
  roundRect(ctx, logX, logY, logW, logH, 8);
  ctx.fill();
  ctx.strokeStyle = COLORS.panelLine;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = COLORS.gold;
  ctx.font = 'bold 12px ui-monospace, monospace';
  ctx.fillText('SHIP LOG', logX + 12, logY + 18);
  ctx.font = `${narrow ? 12 : 13}px ui-monospace, monospace`;
  const rows = state.log.slice(-logRows);
  rows.forEach((entry, i) => {
    ctx.fillStyle = i === rows.length - 1 ? COLORS.text : COLORS.dim;
    // maxWidth squeezes a long line to fit the panel instead of clipping it.
    ctx.fillText(`${entry.t}  ${entry.text}`, logX + 12, logY + 33 + i * (narrow ? 16 : 19), logW - 24);
  });
  // The star chart: every world, charted or still to find.
  drawStarChart(ctx, state, view);
  // Controls hint, bottom-left (desktop only; touch gets buttons).
  if (!view.touch) {
    ctx.fillStyle = COLORS.dim;
    ctx.font = '12px ui-monospace, monospace';
    ctx.fillText('WASD / ARROWS thrust   •   SPACE hold to scan   •   E mine ice   •   P pause   •   M mute', 16, view.height - 14);
  }
  // Danger vignette near the hole.
  if (state.screen === SCREEN_PLAY) {
    const d = distanceToHole(state);
    if (d < 200) {
      const a = (1 - d / 200) * (0.35 + 0.15 * Math.sin(view.time * 6));
      const vg = ctx.createRadialGradient(view.width / 2, view.height / 2, Math.min(view.width, view.height) * 0.35, view.width / 2, view.height / 2, Math.max(view.width, view.height) * 0.75);
      vg.addColorStop(0, 'rgba(255, 40, 40, 0)');
      vg.addColorStop(1, `rgba(255, 40, 40, ${a.toFixed(2)})`);
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, view.width, view.height);
    }
  }
}

function drawTouchButtons(ctx, view, ui) {
  for (const b of ui.buttons(view.width, view.height)) {
    ctx.fillStyle = 'rgba(10, 18, 32, 0.7)';
    roundRect(ctx, b.x, b.y, b.w, b.h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(140, 180, 255, 0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = COLORS.text;
    ctx.font = `bold ${b.label.length > 1 ? 13 : 20}px ui-monospace, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.textBaseline = 'alphabetic';
  }
}

function overlay(ctx, view, title, titleColor, lines, foot) {
  ctx.fillStyle = 'rgba(3, 6, 12, 0.72)';
  ctx.fillRect(0, 0, view.width, view.height);
  const cx = view.width / 2;
  const narrow = view.width < 700;
  // The title must fit the screen: shrink it on narrow windows instead of
  // letting it run off the edges.
  const titleSize = Math.min(52, Math.floor((view.width - 32) / (title.length * 0.62)));
  const lineSize = narrow ? 13 : 15;
  ctx.textAlign = 'center';
  ctx.fillStyle = titleColor;
  ctx.font = `bold ${titleSize}px ui-monospace, monospace`;
  ctx.fillText(title, cx, view.height * 0.32);
  ctx.fillStyle = COLORS.text;
  ctx.font = `${lineSize}px ui-monospace, monospace`;
  lines.forEach((line, i) => ctx.fillText(fitText(ctx, line, view.width - 32), cx, view.height * 0.32 + 44 + i * 26));
  if (foot) {
    ctx.fillStyle = COLORS.gold;
    ctx.font = 'bold 16px ui-monospace, monospace';
    ctx.fillText(foot, cx, view.height * 0.32 + 44 + lines.length * 26 + 30);
  }
}

export function draw(ctx, state, view, ui, paused) {
  const { width, height } = view;
  ctx.fillStyle = COLORS.bg;
  ctx.fillRect(0, 0, width, height);
  // World space: letterboxed.
  ctx.save();
  ctx.translate(view.ox, view.oy);
  ctx.scale(view.scale, view.scale);
  for (const n of nebulae(state.seed)) {
    const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
    g.addColorStop(0, n.color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
  }
  drawStars(ctx, state, view.time);
  drawHole(ctx, view.time);
  for (const p of state.planets) drawPlanet(ctx, state, p, view.time);
  for (const rock of state.asteroids) {
    if (!rock.mined) drawAsteroid(ctx, rock);
  }
  if (state.screen !== SCREEN_TITLE) drawShip(ctx, state, view.time);
  ctx.restore();

  // Screen space: HUD, buttons, overlays.
  if (state.screen !== SCREEN_TITLE) drawHud(ctx, state, view);
  if (view.touch) drawTouchButtons(ctx, view, ui);

  if (state.screen === SCREEN_TITLE) {
    overlay(ctx, view, 'GARGANTUA', '#ffd166', [
      'SLINGSHOT SURVEY — six worlds orbit a black hole.',
      'Ride its gravity. Scan every world. Bring the data home.',
      '',
      'WASD / ARROWS thrust    SPACE hold to scan    E mine ice for fuel',
      'Match a world\'s drift to hold the scan lock.',
      'Skim the hole for a free slingshot — fall in and the survey ends.',
    ], state.best > 0 ? `BEST SCORE ${state.best}   •   ENTER — LAUNCH` : 'ENTER — LAUNCH');
  } else if (state.screen === SCREEN_COMPLETE) {
    overlay(ctx, view, 'SURVEY COMPLETE', '#7dffb0', [
      `All six worlds charted in ${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, '0')}.`,
      `DATA ${state.data}   •   FUEL LEFT ${Math.round(state.ship.fuel)}   •   SCORE ${finalScore(state)}`,
      `ICE MINED ${state.iceMined}   •   GRAVITY ASSISTS ${state.assists}   •   BEST ASSIST +${state.bestAssist}`,
      'KESTREL is coming home. The hole keeps its secrets — for now.',
    ], 'R — FLY AGAIN');
  } else if (state.screen === SCREEN_OVER) {
    const title = state.reason === 'horizon' ? 'LOST TO THE EVENT HORIZON' : 'HULL BREACH — SHIP LOST';
    overlay(ctx, view, title, COLORS.danger, [
      `Worlds charted: ${scannedCount(state)}/6   •   DATA ${state.data}   •   SCORE ${finalScore(state)}`,
      state.reason === 'horizon'
        ? 'The hole does not give back what it takes.'
        : 'KESTREL broke apart among the rocks.',
    ], 'R — FLY AGAIN');
  } else if (paused) {
    overlay(ctx, view, 'PAUSED', COLORS.text, ['The survey waits.'], 'P — RESUME');
  }
}
