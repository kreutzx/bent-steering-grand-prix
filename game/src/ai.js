// ai.js — rival drivers: racing line, corner braking, drift, shortcut gambles,
// rubber-banding, item use, and pit stops when their steering is bent.
import { clamp, wrapAngle, dist } from './rng.js';
import { useItem } from './items.js';

export function aiInput(state, kart, dt) {
  const track = state.track, samples = track.samples;
  kart.aiWobble += dt;
  // Bent steering? Head for the pit lane when it is coming up, else fight it.
  const pitSoon = ((track.n - kart.idx) % track.n) < 70 || kart.idx < 34;
  let target;
  if (kart.bentSteering !== 0 && pitSoon) {
    target = { x: track.pit.x, y: track.pit.y };
  } else if (nearShortcutMouth(state, kart) && kart.daring > 0.62 && !kart.tookShortcut) {
    kart.tookShortcut = true;
    target = { x: track.shortcut.midX, y: track.shortcut.midY };
  } else if (kart.tookShortcut && dist(kart.x, kart.y, track.shortcut.bx, track.shortcut.by) > 90) {
    target = { x: track.shortcut.bx, y: track.shortcut.by };
  } else {
    kart.tookShortcut = false;
    const look = Math.round(16 + kart.speed * 0.045);
    const s = samples[(kart.idx + look) % track.n];
    const lineOffset = kart.aiOffset + Math.sin(kart.aiWobble * 0.7) * 26;
    target = { x: s.x + s.nx * lineOffset, y: s.y + s.ny * lineOffset };
  }
  const want = Math.atan2(target.y - kart.y, target.x - kart.x);
  const err = wrapAngle(want - kart.angle);
  // Counter-steer against the bent pull, imperfectly.
  const steer = clamp(err * 2.4 - kart.bentSteering * 0.75, -1, 1);
  const aheadCurve = samples[(kart.idx + 26) % track.n].curve;
  const cornerSpeed = 470 - clamp(aheadCurve * 620, 0, 240);
  // Gentle rubber-band keeps the pack — and the comebacks — alive.
  const player = state.karts[0];
  const gap = (kart.progress - player.progress) / track.n;
  const pace = clamp(1 - gap * 0.22, 0.92, 1.08);
  const throttle = kart.speed < cornerSpeed * pace || Math.abs(err) < 0.25;
  const drift = Math.abs(err) > 0.42 && kart.speed > 300 && aheadCurve > 0.16;

  kart.aiItemT -= dt;
  if (kart.item && kart.roulette <= 0 && kart.aiItemT <= 0) {
    useItem(state, kart);
    kart.aiItemT = 2.5 + Math.random() * 4;
  }
  return { steer, throttle, brake: kart.speed > cornerSpeed * pace + 90 && Math.abs(err) > 0.5, drift };
}

function nearShortcutMouth(state, kart) {
  const sc = state.track.shortcut;
  let d = sc.fromIdx - kart.idx;
  if (d < -state.track.n / 2) d += state.track.n;
  return d > 4 && d < 26;
}
