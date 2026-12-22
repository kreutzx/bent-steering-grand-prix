// main.js — race flow: title → countdown grid → 3 laps vs 7 rivals → podium.
// Owns pickups (item boxes, coins, boost pads), laps, camera and the loop.
import { TRACK_DEFS, buildTrack } from './tracks.js';
import { createKarts, rankKarts } from './karts.js';
import { rollItem, useItem, announce, updateProjectilesAndHazards } from './items.js';
import { stepKart, collideKarts } from './physics.js';
import { aiInput } from './ai.js';
import { drawWorld } from './render.js';
import { drawHUD, drawTitle, drawPodium, W, H } from './hud.js';
import { createInput } from './input.js';
import { SoundEngine } from './audio.js';
import { updateParticles, spawnParticles } from './particles.js';
import { stageShot } from './shots.js';
import { clamp, dist } from './rng.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const TOTAL_LAPS = 3;

function createState(trackIndex, sound = null) {
  const track = buildTrack(TRACK_DEFS[trackIndex]);
  return {
    track, trackIndex, karts: createKarts(track),
    phase: 'title', time: 0, raceTime: 0, countdown: 0, goFlash: 0,
    particles: [], hazards: [], projectiles: [], skids: [],
    banner: null, paused: false, shot: null, lastCountBeep: 4,
    view: { w: W, h: H, camX: track.samples[0].x, camY: track.samples[0].y, zoom: 0.95 },
    sound: sound || new SoundEngine(),
  };
}

let state = createState(0);
if (params.get('shot')) {
  state = createState(params.get('shot') === 'chaos' ? 1 : 0);
  stageShot(state, params.get('shot'));
}

function startRace(trackIndex = state.trackIndex) {
  const sound = state.sound;
  state = createState(trackIndex);
  state.sound = sound;
  state.phase = 'countdown';
  state.countdown = 3.4;
  state.lastCountBeep = 4;
  announce(state, `${state.track.def.name} — 3 LAPS!`, '#ffd23f', 3);
  document.getElementById('status').textContent = `Race starting on ${state.track.def.name}`;
}

const input = createInput(canvas, {
  onKey(code) {
    state.sound.unlock();
    if (code === 'KeyM') announce(state, state.sound.toggleMute() ? '🔇 MUTED' : '🔊 SOUND ON', '#fff', 1.2);
    if (code === 'KeyP' && (state.phase === 'racing' || state.phase === 'countdown')) state.paused = !state.paused;
    if (state.phase === 'title') {
      if (['Digit1', 'Digit2', 'Digit3'].includes(code)) {
        const keep = state.sound;
        state = createState(Number(code.slice(-1)) - 1); state.sound = keep;
      }
      if (code === 'Enter' || code === 'Space') startRace();
    } else if (state.phase === 'finished') {
      if (code === 'Enter') startRace();
      if (code === 'KeyT') startRace((state.trackIndex + 1) % TRACK_DEFS.length);
      if (['Digit1', 'Digit2', 'Digit3'].includes(code)) startRace(Number(code.slice(-1)) - 1);
    } else if (state.phase === 'racing' || state.phase === 'countdown') {
      if (code === 'Space' || code === 'KeyE' || code === 'KeyL') useItem(state, state.karts[0]);
      if (code === 'KeyR') resetKartToTrack(state.karts[0]);
    }
  },
  onClick(x, y) {
    state.sound.unlock();
    if (state.phase === 'title') {
      for (let i = 0; i < 3; i++)
        if (x > 120 + i * 370 && x < 450 + i * 370 && y > 216 && y < 412) {
          const keep = state.sound;
          state = createState(i); state.sound = keep;
          return;
        }
      if (x > W / 2 - 230 && x < W / 2 + 230 && y > 590 && y < 662) startRace();
    } else if (state.phase === 'racing') {
      if (x > W - 196 && y > H - 196) useItem(state, state.karts[0]);  // click item slot
    } else if (state.phase === 'finished') startRace();
  },
});

function resetKartToTrack(kart) {
  const s = state.track.samples[kart.idx];
  kart.x = s.x; kart.y = s.y;
  kart.angle = Math.atan2(s.ty, s.tx);
  kart.vx = 0; kart.vy = 0; kart.spinT = 0;
  spawnParticles(state, kart.x, kart.y, { count: 12, color: '#ffffff', speed: 150, size: 5 });
}

function updatePickups(dt) {
  const track = state.track;
  for (const box of track.itemRows) {
    box.taken = Math.max(0, box.taken - dt);
    if (box.taken > 0) continue;
    for (const kart of state.karts) {
      if (kart.item || kart.roulette > 0 || kart.airborneT > 0) continue;
      if (dist(box.x, box.y, kart.x, kart.y) < 42) {
        box.taken = 6;
        kart.roulette = 0.9;
        kart.pendingItem = rollItem(kart.position, kart.bentSteering !== 0);
        if (kart.isPlayer) state.sound.play('itemBox');
        spawnParticles(state, box.x, box.y, { count: 12, color: ['#ffd23f', '#ff8fab', '#4cc9f0'], speed: 180, shape: 'star', size: 6 });
        break;
      }
    }
  }
  for (const kart of state.karts) {
    if (kart.roulette > 0 && kart.roulette - dt <= 0 && kart.pendingItem) {
      kart.item = kart.pendingItem; kart.pendingItem = null;
      kart.itemCharges = kart.item === 'triple' ? 3 : 1;
    }
  }
  for (const coin of track.coins) {
    coin.taken = Math.max(0, coin.taken - dt);
    if (coin.taken > 0) continue;
    for (const kart of state.karts) {
      const d = dist(coin.x, coin.y, kart.x, kart.y);
      if (kart.magnetT > 0 && d < 230 && d > 34) {
        coin.x += (kart.x - coin.x) * dt * 6;
        coin.y += (kart.y - coin.y) * dt * 6;
      }
      if (d < 36 && kart.coins < 10) {
        kart.coins++; coin.taken = 14;
        if (kart.isPlayer) { state.sound.play('coin'); announce(state, `🪙 ${kart.coins}/10 — top speed up!`, '#ffd23f', 1.1); }
        spawnParticles(state, coin.x, coin.y, { count: 8, color: '#ffd23f', speed: 140, shape: 'star', size: 5 });
        break;
      }
    }
  }
  for (const pad of track.boostPads)
    for (const kart of state.karts)
      if (kart.airborneT <= 0 && dist(pad.x, pad.y, kart.x, kart.y) < 52 && kart.boostT < 0.5) {
        kart.boostT = 0.85; kart.boostTier = Math.max(kart.boostTier, 2);
        if (kart.isPlayer) state.sound.play('boost');
      }
}

function updateLapsAndFinish() {
  for (const kart of state.karts) {
    const lap = clamp(Math.floor(kart.progress / state.track.n) + 1, 1, TOTAL_LAPS);
    if (lap > kart.lap && !kart.finished) {
      kart.lastLapTime = state.raceTime - kart.lapStart;
      kart.bestLap = Math.min(kart.bestLap, kart.lastLapTime);
      kart.lapStart = state.raceTime;
      kart.lap = lap;
      if (kart.isPlayer) {
        state.sound.play('lap');
        announce(state, lap === TOTAL_LAPS ? '🔔 FINAL LAP!' : `LAP ${lap}/${TOTAL_LAPS} · ${kart.lastLapTime.toFixed(1)}s`,
          lap === TOTAL_LAPS ? '#ffd23f' : '#ffffff', 2.4);
      }
    }
    if (!kart.finished && kart.progress >= TOTAL_LAPS * state.track.n) {
      kart.finished = true;
      kart.finishTime = state.raceTime;
      kart.lastLapTime = state.raceTime - kart.lapStart;
      kart.bestLap = Math.min(kart.bestLap, kart.lastLapTime);
      if (kart.isPlayer) {
        state.phase = 'finished';
        state.sound.play('fanfare');
        for (let i = 0; i < 90; i++)
          spawnParticles(state, kart.x + (Math.random() - 0.5) * 700, kart.y + (Math.random() - 0.5) * 420,
            { count: 1, color: ['#ff5964', '#ffd23f', '#4cc9f0', '#7bf1a8'], speed: 60, life: 2.2, size: 7, shape: 'confetti', gravity: 90 });
      }
    }
  }
  // Rivals still out get projected times once the player finishes.
  if (state.phase === 'finished')
    for (const kart of state.karts)
      if (!kart.finished) {
        kart.finished = true;
        kart.finishTime = state.raceTime + (TOTAL_LAPS * state.track.n - kart.progress) * 0.16;
      }
  rankKarts(state.karts);
}

function update(dt) {
  state.time += dt;
  state.goFlash = Math.max(0, state.goFlash - dt);
  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const beep = Math.ceil(state.countdown);
    if (beep < state.lastCountBeep && beep >= 1) { state.lastCountBeep = beep; state.sound.play('count'); }
    if (state.countdown <= 0) {
      state.phase = 'racing'; state.goFlash = 0.9; state.raceTime = 0;
      state.sound.play('go');
      if (input.throttle) {  // rocket start
        const player = state.karts[0];
        player.boostT = 1.1; player.boostTier = 2;
        announce(state, '🚀 ROCKET START!', '#7bf1a8', 1.6);
      }
      for (const kart of state.karts) kart.lapStart = 0;
    }
  } else if (state.phase === 'racing') {
    state.raceTime += dt;
    stepKart(state, state.karts[0], input, dt);
    for (const kart of state.karts.slice(1)) stepKart(state, kart, aiInput(state, kart, dt), dt);
    collideKarts(state);
    updateProjectilesAndHazards(state, dt);
    updatePickups(dt);
    updateLapsAndFinish();
  } else if (state.phase === 'finished') {
    for (const kart of state.karts.slice(1))
      stepKart(state, kart, aiInput(state, kart, dt), dt);
  }
  updateParticles(state, dt);
  for (const skid of state.skids) skid.life -= dt;
  state.skids = state.skids.filter((s) => s.life > 0);
  // Camera leads the player slightly; title shows the start straight.
  const player = state.karts[0];
  const lead = state.phase === 'title' ? state.track.samples[10] : player;
  const tx = lead.x + (state.phase === 'title' ? 0 : player.vx * 0.32);
  const ty = lead.y + (state.phase === 'title' ? 0 : player.vy * 0.32);
  const ease = Math.min(1, dt * 4.5);
  state.view.camX += (tx - state.view.camX) * ease;
  state.view.camY += (ty - state.view.camY) * ease;
  state.view.zoom += ((state.phase === 'title' ? 0.72 : 0.95) - state.view.zoom) * ease;
  state.sound.updateEngine(clamp(player.speed / 640, 0, 1), state.phase === 'racing');
}

function render() {
  ctx.fillStyle = state.track.def.sky;
  ctx.fillRect(0, 0, W, H);
  if (state.phase === 'title' && !state.shot) { drawTitle(ctx, state); return; }
  drawWorld(ctx, state, state.view);
  if (state.phase === 'finished') drawPodium(ctx, state);
  else drawHUD(ctx, state);
}

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 1 / 30);
  last = now;
  if (!state.paused && !state.shot) update(dt);
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
