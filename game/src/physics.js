// physics.js — arcade kart handling: drift charges banked boost tiers, bent
// steering pull, surfaces (road/kerb/grass/dirt/mud/pit), ramp jumps, bumps.
import { clamp, wrapAngle, dist, TAU } from './rng.js';
import { surfaceAt } from './tracks.js';
import { spawnParticles, driftSparkColor } from './particles.js';
import { hitKart, announce } from './items.js';

export const DRIFT_TIERS = [
  { charge: 0.45, boost: 0.55, label: 'BLUE BOOST' },
  { charge: 1.2, boost: 1.05, label: 'ORANGE BOOST' },
  { charge: 2.2, boost: 1.7, label: 'PURPLE BOOST' },
];
const SURFACE = {
  road: { top: 1.0, grip: 7.5, accel: 1.0 },
  kerb: { top: 0.92, grip: 6.5, accel: 0.95 },
  dirt: { top: 0.88, grip: 5.2, accel: 0.9 },   // shortcut: shorter, slower
  pit: { top: 0.55, grip: 7.0, accel: 0.8 },
  grass: { top: 0.52, grip: 4.2, accel: 0.62 },
  mud: { top: 0.38, grip: 3.4, accel: 0.5 },    // mud cut: boost through or bog down
};

export function topSpeedOf(kart) {
  let top = 468 * kart.skill + kart.coins * 7;    // coins raise top speed
  if (kart.shrinkT > 0) top *= 0.62;
  if (kart.boostT > 0) top += 150 + kart.boostTier * 45;
  return top;
}

export function stepKart(state, kart, input, dt) {
  const track = state.track;
  const surf = surfaceAt(track, kart.x, kart.y, kart.idx);
  kart.surface = surf.kind;
  // Progress along the centre-line, unwrapped so laps accumulate.
  let delta = surf.idx - kart.idx;
  if (delta > track.n / 2) delta -= track.n;
  if (delta < -track.n / 2) delta += track.n;
  if (Math.abs(delta) <= 46) kart.progress += delta;
  kart.idx = surf.idx;
  kart.wrongWay = Math.cos(kart.angle - Math.atan2(surf.sample.ty, surf.sample.tx)) < -0.35 && kart.speed > 90;

  for (const key of ['boostT', 'shieldT', 'shrinkT', 'sunburstT', 'magnetT', 'hitFlash'])
    kart[key] = Math.max(0, kart[key] - dt);
  if (kart.roulette > 0) kart.roulette -= dt;

  // Pit lane straightens bent steering (slow zone beside the start).
  if (surf.kind === 'pit' && kart.bentSteering !== 0) {
    kart.bentSteering = 0;
    spawnParticles(state, kart.x, kart.y, { count: 16, color: '#8ecae6', shape: 'star', size: 6 });
    if (kart.isPlayer) announce(state, '🔧 PIT CREW FIXED YOUR STEERING!', '#8ecae6');
    state.sound?.play('pitFix');
  }
  // Ramp at the shortcut mouth launches you over the infield.
  const sc = track.shortcut;
  if (sc.kind === 'ramp' && kart.airborneT <= 0 && kart.speed > 300 &&
      dist(kart.x, kart.y, sc.ax + (sc.bx - sc.ax) * 0.16, sc.ay + (sc.by - sc.ay) * 0.16) < 62) {
    kart.airborneT = 0.85;
    if (kart.isPlayer) announce(state, '🚀 RAMP JUMP!', '#ffd23f', 1.4);
    state.sound?.play('jump');
  }
  const wasAirborne = kart.airborneT > 0;
  kart.airborneT = Math.max(0, kart.airborneT - dt);
  if (wasAirborne && kart.airborneT === 0) {
    kart.boostT = Math.max(kart.boostT, 0.6); kart.boostTier = Math.max(kart.boostTier, 1);
    spawnParticles(state, kart.x, kart.y, { count: 14, color: '#ffffff', speed: 170, size: 5 });
  }

  const fwdX = Math.cos(kart.angle), fwdY = Math.sin(kart.angle);
  let fwdSpeed = kart.vx * fwdX + kart.vy * fwdY;
  let latSpeed = -kart.vx * fwdY + kart.vy * fwdX;
  kart.speed = Math.hypot(kart.vx, kart.vy);

  if (kart.spinT > 0) {
    // Exactly one full spin, then control returns (steering stays bent).
    kart.spinT -= dt;
    kart.angle += kart.spinDir * (TAU / 0.85) * dt;
    kart.vx *= Math.pow(0.12, dt); kart.vy *= Math.pow(0.12, dt);
    kart.x += kart.vx * dt; kart.y += kart.vy * dt;
    return;
  }

  const spec = SURFACE[surf.kind] || SURFACE.road;
  const boosting = kart.boostT > 0;
  const top = topSpeedOf(kart) * (boosting ? 1 : spec.top);
  if (input.throttle) fwdSpeed += 430 * spec.accel * dt * (boosting ? 1.5 : 1);
  if (input.brake) fwdSpeed -= (fwdSpeed > 30 ? 560 : 240) * dt;
  fwdSpeed -= fwdSpeed * (kart.airborneT > 0 ? 0.05 : 0.42) * dt;         // drag
  if (!input.throttle && !boosting) fwdSpeed -= fwdSpeed * 0.55 * dt;      // coast-down
  fwdSpeed = clamp(fwdSpeed, -150, Math.max(top, fwdSpeed - 320 * dt));

  // Steering: speed-sensitive, plus the bent-steering pull after a hit.
  const steerAuthority = clamp(Math.abs(fwdSpeed) / 210, 0, 1) * (fwdSpeed < 0 ? -1 : 1);
  const wantsDrift = input.drift && input.steer !== 0 && fwdSpeed > 255 && kart.airborneT <= 0;
  if (wantsDrift && !kart.drifting) { kart.drifting = true; kart.driftDir = input.steer; kart.driftCharge = 0; }
  if (kart.drifting) {
    if (!input.drift || fwdSpeed < 170) releaseDrift(state, kart);
    else {
      kart.driftCharge += dt * (surf.kind === 'road' ? 1 : 0.75);
      kart.angle += kart.driftDir * 2.05 * dt * steerAuthority;
      latSpeed += kart.driftDir * 265 * dt;                                // slide outward
      if (Math.random() < 0.85)
        spawnParticles(state, kart.x - fwdX * 24, kart.y - fwdY * 24,
          { count: 3, color: driftSparkColor(kart.driftCharge), speed: 130, life: 0.45, size: 4.5 });
      if (Math.random() < 0.4) state.skids.push({ x: kart.x, y: kart.y, a: kart.angle, life: 5 });
    }
  }
  if (!kart.drifting) kart.angle += input.steer * 2.55 * dt * steerAuthority;
  if (kart.bentSteering !== 0 && Math.abs(fwdSpeed) > 60) {
    kart.angle += kart.bentSteering * dt * clamp(Math.abs(fwdSpeed) / 300, 0, 1);
    if (Math.random() < 0.25)
      spawnParticles(state, kart.x, kart.y - 14, { count: 1, color: '#9aa0a6', speed: 36, life: 0.7, size: 6 });
  }
  kart.steerVis += ((input.steer * 0.5) - kart.steerVis) * Math.min(1, dt * 10);

  const grip = kart.drifting ? 2.1 : spec.grip;
  latSpeed -= latSpeed * Math.min(1, grip * dt);
  const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
  kart.vx = nfx * fwdSpeed - nfy * latSpeed;
  kart.vy = nfy * fwdSpeed + nfx * latSpeed;
  kart.x += kart.vx * dt; kart.y += kart.vy * dt;
  kart.x = clamp(kart.x, 30, 2370); kart.y = clamp(kart.y, 30, 1770);
  kart.wheelSpin += fwdSpeed * dt * 0.09;
  kart.speed = Math.hypot(kart.vx, kart.vy);

  if (boosting && Math.random() < 0.9)
    spawnParticles(state, kart.x - nfx * 30, kart.y - nfy * 30,
      { count: 2, color: ['#4cc9f0', '#ffd23f', '#ff8c42'], speed: 60, life: 0.32, size: 7,
        angle: kart.angle + Math.PI, spread: 0.5 });
  if ((surf.kind === 'mud' || surf.kind === 'grass') && kart.speed > 130 && Math.random() < 0.6)
    spawnParticles(state, kart.x, kart.y, { count: 2, color: surf.kind === 'mud' ? '#7a5230' : '#3f9142',
      speed: 120, life: 0.5, size: 5, angle: kart.angle + Math.PI, spread: 1.1 });
}

export function releaseDrift(state, kart) {
  const tier = [...DRIFT_TIERS].reverse().find((t) => kart.driftCharge >= t.charge);
  kart.drifting = false;
  if (tier) {
    kart.boostT = Math.max(kart.boostT, tier.boost);
    kart.boostTier = DRIFT_TIERS.indexOf(tier) + 1;
    spawnParticles(state, kart.x, kart.y, { count: 18, color: driftSparkColor(kart.driftCharge), speed: 240, size: 5 });
    if (kart.isPlayer) announce(state, `💨 ${tier.label}!`, '#ffd23f', 1.1);
    state.sound?.play('boost');
  }
  kart.driftCharge = 0;
}

// Kart-to-kart bumps: shove apart; a Sunburst ram spins the other kart once.
export function collideKarts(state) {
  const karts = state.karts;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      if (a.airborneT > 0 || b.airborneT > 0) continue;
      const d = dist(a.x, a.y, b.x, b.y);
      if (d >= 52 || d === 0) continue;
      const nx = (b.x - a.x) / d, ny = (b.y - a.y) / d, push = (52 - d) / 2;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        a.vx += nx * rel * 0.55; a.vy += ny * rel * 0.55;
        b.vx -= nx * rel * 0.55; b.vy -= ny * rel * 0.55;
      }
      if (a.sunburstT > 0) hitKart(state, b, '☀ SUNBURST RAM');
      if (b.sunburstT > 0) hitKart(state, a, '☀ SUNBURST RAM');
    }
  }
}

export { wrapAngle };
