import { Game, clamp, riverCenterX } from '../core/state.js';
import { screenToWorld } from '../render/camera.js';

let audioCtx = null;
let masterGain = null;
let riverGain = null;
let trafficGain = null;
let natureGain = null;
let initialized = false;
let chimeTimer = 0;

function createNoiseBuffer(ctx, type = 'pink') {
  const size = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, size, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < size; i++) {
    const white = Math.random() * 2 - 1;
    if (type === 'brown') {
      b0 = (b0 + (0.02 * white)) / 1.02;
      data[i] = b0 * 3.2;
    } else {
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.045;
      b6 = white * 0.115926;
    }
  }
  return buffer;
}

export function unlockAudio() {
  if (initialized) {
    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return;
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;

  try {
    audioCtx = new Ctx();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = Game.soundEnabled ? 0.32 : 0;
    masterGain.connect(audioCtx.destination);

    // 1. River Stream Bus (Bandpass pink noise)
    const riverSrc = audioCtx.createBufferSource();
    riverSrc.buffer = createNoiseBuffer(audioCtx, 'pink');
    riverSrc.loop = true;
    const riverFilter = audioCtx.createBiquadFilter();
    riverFilter.type = 'bandpass';
    riverFilter.frequency.value = 540;
    riverFilter.Q.value = 1.4;
    riverGain = audioCtx.createGain();
    riverGain.gain.value = 0;
    riverSrc.connect(riverFilter);
    riverFilter.connect(riverGain);
    riverGain.connect(masterGain);
    riverSrc.start();

    // 2. City Traffic Bus (Low-pass brown noise)
    const trafSrc = audioCtx.createBufferSource();
    trafSrc.buffer = createNoiseBuffer(audioCtx, 'brown');
    trafSrc.loop = true;
    const trafFilter = audioCtx.createBiquadFilter();
    trafFilter.type = 'lowpass';
    trafFilter.frequency.value = 210;
    trafficGain = audioCtx.createGain();
    trafficGain.gain.value = 0;
    trafSrc.connect(trafFilter);
    trafFilter.connect(trafficGain);
    trafficGain.connect(masterGain);
    trafSrc.start();

    // 3. Park / Nature Air Bed
    const natSrc = audioCtx.createBufferSource();
    natSrc.buffer = createNoiseBuffer(audioCtx, 'pink');
    natSrc.loop = true;
    const natFilter = audioCtx.createBiquadFilter();
    natFilter.type = 'highpass';
    natFilter.frequency.value = 1200;
    natureGain = audioCtx.createGain();
    natureGain.gain.value = 0;
    natSrc.connect(natFilter);
    natFilter.connect(natureGain);
    natureGain.connect(masterGain);
    natSrc.start();

    initialized = true;
  } catch (_) {}
}

export function setSoundEnabled(enabled) {
  Game.soundEnabled = Boolean(enabled);
  try { localStorage.setItem('cityOnHorizon_sound', Game.soundEnabled ? '1' : '0'); } catch (_) {}
  if (masterGain && audioCtx) {
    masterGain.gain.setTargetAtTime(Game.soundEnabled ? 0.32 : 0, audioCtx.currentTime, 0.08);
  }
}

export function updateSpatialAudio(dt) {
  if (!initialized || !audioCtx || !Game.soundEnabled || Game.speed === 0) {
    if (riverGain && audioCtx) {
      riverGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.15);
      trafficGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.15);
      natureGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.15);
    }
    return;
  }

  const centerWorld = screenToWorld(Game.width * 0.5, Game.height * 0.5);
  const zoomFocus = clamp((Game.camera.zoom - 0.55) / 1.35, 0.15, 1.0);

  // Compute proximity scores for each zone type
  const riverDist = Math.abs(centerWorld.x - riverCenterX(centerWorld.y));
  const riverProx = clamp(1 - riverDist / 260, 0, 1);

  let nearbyCars = 0;
  for (const v of Game.vehicles) {
    if (Math.hypot(v.x - centerWorld.x, v.y - centerWorld.y) < 280) nearbyCars++;
  }
  const trafficProx = clamp(nearbyCars / 10, 0, 1);

  let civicProx = 0;
  for (const b of Game.buildings) {
    if (b.type === 'park' || b.type === 'school') {
      const d = Math.hypot(b.x - centerWorld.x, b.y - centerWorld.y);
      civicProx = Math.max(civicProx, clamp(1 - d / 240, 0, 1));
    }
  }

  // Dominant-source ducking so audio never turns into noisy clutter
  const dominant = Math.max(riverProx, trafficProx, civicProx, 0.01);
  const riverWeight = (riverProx / dominant) * riverProx;
  const trafficWeight = (trafficProx / dominant) * trafficProx;
  const civicWeight = (civicProx / dominant) * civicProx;

  const now = audioCtx.currentTime;
  riverGain.gain.setTargetAtTime(riverWeight * zoomFocus * 0.24, now, 0.18);
  trafficGain.gain.setTargetAtTime(trafficWeight * zoomFocus * 0.22, now, 0.18);
  natureGain.gain.setTargetAtTime(civicWeight * zoomFocus * 0.09, now, 0.18);

  // Subtle cheerful chime/chirp when zoomed in on School or Park
  if (civicWeight * zoomFocus > 0.45) {
    chimeTimer -= dt;
    if (chimeTimer <= 0) {
      chimeTimer = 2.4 + Math.random() * 2.6;
      playSoftNote(523.25 * [1, 1.125, 1.25, 1.5, 1.66][Math.floor(Math.random() * 5)], 0.16, 0.035);
    }
  }
}

function playSoftNote(freq, dur = 0.14, vol = 0.08) {
  if (!initialized || !audioCtx || !Game.soundEnabled) return;
  const now = audioCtx.currentTime;
  const osc = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(vol, now + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(g);
  g.connect(masterGain);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

export function playSfx(type) {
  unlockAudio();
  if (!initialized || !audioCtx || !Game.soundEnabled) return;

  if (type === 'click') {
    playSoftNote(640, 0.045, 0.04);
  } else if (type === 'build') {
    playSoftNote(440, 0.11, 0.09);
    setTimeout(() => playSoftNote(587.33, 0.13, 0.08), 55);
  } else if (type === 'confirm') {
    playSoftNote(523.25, 0.12, 0.1);
    setTimeout(() => playSoftNote(659.25, 0.16, 0.1), 70);
  } else if (type === 'bulldoze') {
    playSoftNote(155, 0.18, 0.12);
  } else if (type === 'milestone') {
    playSoftNote(523.25, 0.14, 0.11);
    setTimeout(() => playSoftNote(659.25, 0.14, 0.11), 90);
    setTimeout(() => playSoftNote(783.99, 0.24, 0.12), 180);
  }
}