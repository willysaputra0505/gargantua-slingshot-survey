// GARGANTUA input: keyboard, mouse and touch in one place. One clear job: tell
// the game loop what the player is doing this frame. Buttons are drawn by the
// renderer from the same rectangles this file hit-tests, so they never drift apart.
export function createInput(canvas) {
  const keys = new Set();
  const heldButtons = new Set();
  const edges = new Set();
  let touchSeen = false;

  function press(action) {
    edges.add(action);
  }

  function keyName(e) {
    return e.key.length === 1 ? e.key.toLowerCase() : e.key;
  }

  window.addEventListener('keydown', (e) => {
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) e.preventDefault();
    const k = keyName(e);
    if (!e.repeat) {
      if (k === 'Enter') press('start');
      if (k === 'p' || k === 'P') press('pause');
      if (k === 'r' || k === 'R') press('restart');
      if (k === 'm' || k === 'M') press('mute');
      if (k === 'e' || k === 'E') press('mine');
    }
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(keyName(e)));
  window.addEventListener('blur', () => keys.clear());

  // Touch buttons: bottom-left a thrust pad, bottom-right SCAN and MINE.
  // They show on touch devices and in portrait windows (the phone screenshot).
  function buttons(width, height) {
    const s = Math.min(64, Math.max(44, width * 0.09));
    const gap = 8;
    const y = height - s - 14;
    const x0 = 14;
    return [
      { id: 'up', x: x0 + s + gap, y: y - s - gap, w: s, h: s, label: '▲' },
      { id: 'left', x: x0, y, w: s, h: s, label: '◀' },
      { id: 'down', x: x0 + s + gap, y, w: s, h: s, label: '▼' },
      { id: 'right', x: x0 + (s + gap) * 2, y, w: s, h: s, label: '▶' },
      { id: 'scan', x: width - s * 2 - gap - 14, y, w: s, h: s, label: 'SCAN' },
      { id: 'mine', x: width - s - 14, y, w: s, h: s, label: 'MINE' },
    ];
  }

  function showButtons() {
    return touchSeen || window.innerHeight > window.innerWidth * 1.05;
  }

  function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  function hitButton(p) {
    for (const b of buttons(canvas.width, canvas.height)) {
      if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) return b.id;
    }
    return null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') touchSeen = true;
    const id = showButtons() ? hitButton(canvasPoint(e)) : null;
    if (id) {
      heldButtons.add(id);
      if (id === 'mine') press('mine');
      e.preventDefault();
    } else {
      press('tap');
    }
  });
  const release = (e) => {
    const id = showButtons() ? hitButton(canvasPoint(e)) : null;
    if (id) heldButtons.delete(id);
  };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('pointerleave', () => heldButtons.clear());

  function thrustFromKeys() {
    let x = 0;
    let y = 0;
    if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('d') || keys.has('ArrowRight')) x += 1;
    if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('s') || keys.has('ArrowDown')) y += 1;
    return { x, y };
  }

  function thrustFromButtons() {
    let x = 0;
    let y = 0;
    if (heldButtons.has('left')) x -= 1;
    if (heldButtons.has('right')) x += 1;
    if (heldButtons.has('up')) y -= 1;
    if (heldButtons.has('down')) y += 1;
    return { x, y };
  }

  return {
    buttons,
    showButtons,
    // The frame's input: thrust vector, held scan, and one-shot edges.
    read() {
      const k = thrustFromKeys();
      const b = thrustFromButtons();
      const tx = k.x + b.x;
      const ty = k.y + b.y;
      const mag = Math.hypot(tx, ty) || 1;
      return {
        thrustX: tx / mag,
        thrustY: ty / mag,
        thrusting: tx !== 0 || ty !== 0,
        scan: keys.has(' ') || heldButtons.has('scan'),
        mine: edges.has('mine'),
        start: edges.has('start') || edges.has('tap'),
        pause: edges.has('pause'),
        restart: edges.has('restart'),
        mute: edges.has('mute'),
      };
    },
    endFrame() {
      edges.clear();
    },
  };
}
