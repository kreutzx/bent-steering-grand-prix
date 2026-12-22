// shots.js — deterministic staged scenes for screenshots (?shot=cover|drift|chaos|podium).
// Each stages real game state — grid, drift, item chaos, podium — then freezes it.
import { spawnParticles } from './particles.js';
import { announce } from './items.js';
import { rankKarts } from './karts.js';

function place(state, kart, frac, lateral, lap, angleOffset = 0, speed = 0) {
  const track = state.track;
  const idx = Math.floor(frac * track.n) % track.n;
  const s = track.samples[idx];
  kart.x = s.x + s.nx * lateral; kart.y = s.y + s.ny * lateral;
  kart.idx = idx;
  kart.progress = (lap - 1) * track.n + idx;
  kart.lap = lap;
  kart.angle = Math.atan2(s.ty, s.tx) + angleOffset;
  kart.vx = Math.cos(kart.angle - angleOffset) * speed;
  kart.vy = Math.sin(kart.angle - angleOffset) * speed;
  kart.speed = speed;
  return kart;
}

export function stageShot(state, name) {
  state.shot = name;
  const [player, vex, momo, ziggy, bram, noodle, capt, pesto] = state.karts;
  if (name === 'cover') {
    state.phase = 'racing'; state.goFlash = 0.6; state.raceTime = 0.4;
    state.view.zoom = 0.74;
    const start = state.track.samples[2];
    state.view.camX = start.x + 40; state.view.camY = start.y - 16;
    player.item = 'shield'; player.coins = 3;
    vex.item = 'banana'; momo.item = 'pepper';
    announce(state, '🚦 8 KARTS · 3 LAPS · 12 ITEMS — GO!', '#7bf1a8', 99);
  } else if (name === 'drift') {
    state.phase = 'racing'; state.raceTime = 31.2; state.view.zoom = 0.98;
    place(state, vex, 0.284, -48, 2, 0, 500);
    place(state, momo, 0.269, 54, 2, 0, 495);
    place(state, player, 0.25, 6, 2, 0.52, 545);
    place(state, ziggy, 0.233, 58, 2, 0.3, 520);
    place(state, bram, 0.221, -60, 2, 0, 470);
    place(state, noodle, 0.207, 34, 2, 0, 465);
    place(state, capt, 0.193, -38, 2, 0, 455);
    place(state, pesto, 0.18, 60, 2, 0, 445);
    player.drifting = true; player.driftDir = 1; player.driftCharge = 2.35;
    player.item = 'acorn'; player.coins = 7; player.boostT = 0;
    ziggy.drifting = true; ziggy.driftCharge = 1.35;
    for (let i = 0; i < 26; i++) {
      const back = i * 9;
      spawnParticles(state, player.x - Math.cos(player.angle - 0.52) * back, player.y - Math.sin(player.angle - 0.52) * back + (i % 3 - 1) * 14,
        { count: 2, color: ['#c77dff', '#ffffff', '#7b2ff7'], speed: 60, life: 0.9, size: 6 });
      state.skids.push({ x: player.x - Math.cos(player.angle - 0.52) * back, y: player.y - Math.sin(player.angle - 0.52) * back, a: player.angle - 0.52, life: 5 });
    }
    announce(state, '💨 PURPLE DRIFT BANKED — RELEASE SHIFT = MEGA BOOST!', '#c77dff', 99);
    state.view.camX = player.x + 60; state.view.camY = player.y + 10;
  } else if (name === 'chaos') {
    state.phase = 'racing'; state.raceTime = 38.6; state.view.zoom = 0.84;
    place(state, vex, 0.565, -34, 2, 0, 330); vex.shrinkT = 2.6; vex.bentSteering = 0.55;
    place(state, momo, 0.548, 52, 2, 0, 430); momo.shieldT = 9; momo.item = 'banana';
    place(state, ziggy, 0.531, -58, 2, 0.4, 380); ziggy.spinT = 0.5;
    place(state, bram, 0.514, 40, 2, 0, 500); bram.sunburstT = 4; bram.boostT = 4; bram.boostTier = 3;
    place(state, noodle, 0.498, -48, 2, 0, 470); noodle.magnetT = 5;
    place(state, player, 0.482, 20, 2, -0.18, 460);
    place(state, capt, 0.465, -54, 2, 0, 480); capt.item = 'acorn';
    place(state, pesto, 0.449, 56, 2, 0, 455);
    player.bentSteering = -0.55; player.item = 'swap'; player.coins = 4;
    state.hazards.push(
      { kind: 'banana', x: noodle.x - 66, y: noodle.y + 44, owner: 2, armT: 0, life: 40 },
      { kind: 'oil', x: bram.x + 58, y: bram.y + 70, owner: 1, armT: 0, life: 40 },
      { kind: 'mine', x: player.x - 92, y: player.y + 88, owner: 6, armT: 0, life: 40 },
    );
    state.projectiles.push({ kind: 'acorn', x: (capt.x + player.x) / 2, y: (capt.y + player.y) / 2 - 26, vx: 600, vy: 0, owner: 6, targetId: 0, life: 5 });
    for (const k of [vex, ziggy, bram])
      spawnParticles(state, k.x, k.y - 30, { count: 14, color: ['#ffe600', '#ffffff', '#c77dff'], speed: 190, shape: 'star', size: 8, life: 0.9 });
    spawnParticles(state, player.x, player.y, { count: 18, color: ['#00f5d4', '#ffffff'], speed: 200, shape: 'star', size: 7, life: 0.9 });
    announce(state, '⛈ STORM SHRUNK THE LEADERS — 🌀 SWAP READY, STEERING BENT!', '#c77dff', 99);
    state.view.camX = player.x - 30; state.view.camY = player.y + 150;
  } else if (name === 'podium') {
    state.phase = 'finished'; state.raceTime = 47.6; state.view.zoom = 0.8;
    const order = [player, vex, momo, ziggy, capt, noodle, bram, pesto];
    order.forEach((kart, i) => {
      place(state, kart, 0.01 + (7 - i) * 0.004, (i % 2 ? 46 : -46), 3, 0, 0);
      kart.finished = true;
      kart.finishTime = 47.6 + i * 1.4;
      kart.progress = 3 * state.track.n - i * 6;
      kart.lap = 3;
    });
    player.bestLap = 15.2; player.coins = 9;
    const start = state.track.samples[0];
    state.view.camX = start.x; state.view.camY = start.y;
    for (let i = 0; i < 130; i++)
      spawnParticles(state, start.x + (Math.random() - 0.5) * 1100, start.y + (Math.random() - 0.5) * 640,
        { count: 1, color: ['#ff5964', '#ffd23f', '#4cc9f0', '#7bf1a8', '#ff8fab'], speed: 40, life: 2.4, size: 7, shape: 'confetti', gravity: 60 });
  }
  rankKarts(state.karts);
  return state;
}
