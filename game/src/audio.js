// GARGANTUA sound: every effect is synthesised with WebAudio. One clear job:
// noises and tones. No audio files, no network — the game loads nothing but code.
let ctx = null;
let muted = false;
let thrustNodes = null;

function audio() {
  if (ctx === null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function toggleMute() {
  muted = !muted;
  if (muted) stopThrust();
  return muted;
}

export function isMuted() {
  return muted;
}

function blip(freqA, freqB, seconds, type, gainValue) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqA, ac.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqB), ac.currentTime + seconds);
  gain.gain.setValueAtTime(gainValue, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + seconds);
  osc.connect(gain).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + seconds);
}

function noiseBurst(seconds, gainValue, filterFreq) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * seconds);
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(gainValue, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + seconds);
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
}

// A quiet engine hum while thrusting; called every frame with the thrust state.
export function setThrust(on) {
  if (muted) { stopThrust(); return; }
  if (on && !thrustNodes) {
    const ac = audio();
    if (!ac) return;
    const osc = ac.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = 52;
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;
    const gain = ac.createGain();
    gain.gain.value = 0.045;
    osc.connect(filter).connect(gain).connect(ac.destination);
    osc.start();
    thrustNodes = { osc, gain };
  } else if (!on) {
    stopThrust();
  }
}

function stopThrust() {
  if (!thrustNodes) return;
  try { thrustNodes.osc.stop(); } catch { /* already stopped */ }
  thrustNodes = null;
}

// One sound per world event, named for what happened.
export function playEvent(event) {
  if (muted) return;
  if (event === 'scan') blip(880, 990, 0.09, 'sine', 0.05);
  else if (event === 'discover') {
    blip(523, 523, 0.12, 'triangle', 0.09);
    setTimeout(() => blip(659, 659, 0.12, 'triangle', 0.09), 110);
    setTimeout(() => blip(784, 784, 0.22, 'triangle', 0.1), 220);
  } else if (event === 'mine') blip(300, 140, 0.18, 'square', 0.07);
  else if (event === 'hit') noiseBurst(0.25, 0.22, 900);
  else if (event === 'alarm') blip(620, 460, 0.16, 'square', 0.06);
  else if (event === 'complete') {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, f, 0.3, 'triangle', 0.1), i * 140));
  } else if (event === 'over') {
    blip(220, 40, 0.9, 'sawtooth', 0.12);
    noiseBurst(0.7, 0.14, 500);
  }
}
