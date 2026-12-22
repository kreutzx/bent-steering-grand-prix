// items.js — twelve original items, position-weighted comeback rolls, and the
// one-spin hit that bends your steering until the pit lane or a wrench fixes it.
import { clamp, dist, TAU } from './rng.js';
import { spawnParticles } from './particles.js';

export const ITEMS = {
  pepper:   { name: 'Turbo Pepper', icon: '🌶', color: '#ff5964', blurb: 'instant boost' },
  triple:   { name: 'Triple Pepper', icon: '🌶🌶', color: '#ff8c42', blurb: '3 boosts, tap 3×' },
  shield:   { name: 'Bubble Shield', icon: '🫧', color: '#4cc9f0', blurb: 'blocks one hit' },
  acorn:    { name: 'Homing Acorn', icon: '🌰', color: '#b08968', blurb: 'hunts the kart ahead' },
  banana:   { name: 'Banana Peel', icon: '🍌', color: '#ffd23f', blurb: 'drop it behind you' },
  oil:      { name: 'Oil Slick', icon: '🛢', color: '#343a40', blurb: 'wide spin trap' },
  storm:    { name: 'Storm Bell', icon: '⛈', color: '#7b5ea7', blurb: 'shrinks everyone ahead' },
  swap:     { name: 'Swap Portal', icon: '🌀', color: '#00f5d4', blurb: 'trade places with a rival' },
  magnet:   { name: 'Coin Magnet', icon: '🧲', color: '#ef476f', blurb: 'coins fly to you' },
  sunburst: { name: 'Sunburst', icon: '☀', color: '#ffb400', blurb: 'invincible + fast, ram them' },
  wrench:   { name: 'Pit Wrench', icon: '🔧', color: '#8ecae6', blurb: 'fixes bent steering' },
  mine:     { name: 'Party Mine', icon: '💣', color: '#6a4c93', blurb: 'confetti blast trap' },
};
export const ITEM_KEYS = Object.keys(ITEMS);

// Leaders get defence and traps; the back of the pack gets comebacks.
export function rollItem(position, bentSteering, rnd = Math.random) {
  const table = position <= 2
    ? ['banana', 'oil', 'shield', 'pepper', 'mine', 'acorn', 'wrench']
    : position <= 5
      ? ['pepper', 'acorn', 'shield', 'banana', 'magnet', 'triple', 'oil', 'wrench']
      : ['storm', 'swap', 'sunburst', 'triple', 'acorn', 'magnet', 'pepper', 'shield'];
  if (bentSteering && rnd() < 0.4) return 'wrench';
  return table[Math.floor(rnd() * table.length)];
}

export function announce(state, text, color = '#ffffff', seconds = 2.2) {
  state.banner = { text, color, until: state.time + seconds };
}

// A hit spins you exactly once (one full 360°) and bends the steering:
// a constant pull to one side until the pit lane or a Pit Wrench straightens it.
export function hitKart(state, kart, cause) {
  if (kart.spinT > 0 || kart.sunburstT > 0 || kart.airborneT > 0) return false;
  if (kart.shieldT > 0) {
    kart.shieldT = 0;
    spawnParticles(state, kart.x, kart.y, { count: 18, color: '#4cc9f0', speed: 220, shape: 'star', size: 6 });
    if (kart.isPlayer) announce(state, 'SHIELD POPPED — NO SPIN!', '#4cc9f0');
    state.sound?.play('shieldPop');
    return false;
  }
  kart.spinT = 0.85;
  kart.spinDir = Math.random() < 0.5 ? -1 : 1;
  kart.bentSteering = kart.spinDir * 0.55;
  kart.boostT = 0; kart.driftCharge = 0; kart.drifting = false;
  kart.coins = Math.max(0, kart.coins - 3);
  kart.hitFlash = 0.4;
  spawnParticles(state, kart.x, kart.y, { count: 16, color: ['#ffd23f', '#ffffff'], speed: 200, shape: 'star', size: 7, life: 0.8 });
  if (kart.isPlayer) announce(state, `${cause}! SPUN ONCE — STEERING BENT → PIT LANE / 🔧`, '#ff5964', 3);
  state.sound?.play('hit');
  return true;
}

export function useItem(state, kart) {
  if (!kart.item || kart.roulette > 0 || kart.spinT > 0) return false;
  const key = kart.item;
  const ahead = state.karts.filter((k) => k !== kart && k.progress > kart.progress)
    .sort((a, b) => a.progress - b.progress);
  const behindX = kart.x - Math.cos(kart.angle) * 46, behindY = kart.y - Math.sin(kart.angle) * 46;
  switch (key) {
    case 'pepper': kart.boostT = Math.max(kart.boostT, 1.15); kart.boostTier = 2; break;
    case 'triple':
      kart.boostT = Math.max(kart.boostT, 1.0); kart.boostTier = 2;
      kart.itemCharges -= 1;
      if (kart.itemCharges > 0) { state.sound?.play('boost'); return true; }
      break;
    case 'shield': kart.shieldT = 14; break;
    case 'wrench':
      kart.bentSteering = 0; kart.shieldT = Math.max(kart.shieldT, 4);
      spawnParticles(state, kart.x, kart.y, { count: 14, color: '#8ecae6', shape: 'star', size: 6 });
      if (kart.isPlayer) announce(state, '🔧 STEERING STRAIGHT AGAIN!', '#8ecae6');
      break;
    case 'magnet': kart.magnetT = 7; break;
    case 'sunburst': kart.sunburstT = 5.5; kart.boostT = Math.max(kart.boostT, 5.5); kart.boostTier = 3; break;
    case 'banana': case 'oil': case 'mine':
      state.hazards.push({ kind: key, x: behindX, y: behindY, owner: kart.id, armT: 0.9, life: 45 });
      break;
    case 'acorn': {
      const target = ahead[0] || null;
      state.projectiles.push({
        kind: 'acorn', x: kart.x + Math.cos(kart.angle) * 40, y: kart.y + Math.sin(kart.angle) * 40,
        vx: Math.cos(kart.angle) * 620, vy: Math.sin(kart.angle) * 620,
        owner: kart.id, targetId: target ? target.id : -1, life: 6,
      });
      break;
    }
    case 'storm': {
      let struck = 0;
      for (const rival of ahead) {
        rival.shrinkT = 3.2; struck++;
        spawnParticles(state, rival.x, rival.y, { count: 12, color: ['#ffe600', '#ffffff'], speed: 260, shape: 'star', size: 8, life: 0.5 });
      }
      if (struck && (kart.isPlayer || ahead.some((k) => k.isPlayer)))
        announce(state, `⛈ STORM BELL — ${struck} AHEAD SHRUNK!`, '#c77dff');
      state.sound?.play('storm');
      break;
    }
    case 'swap': {
      const target = kart.position >= 7 ? ahead[ahead.length - 1] : ahead[0];
      if (!target) { kart.boostT = Math.max(kart.boostT, 1.2); break; }
      for (const k of [kart, target])
        spawnParticles(state, k.x, k.y, { count: 26, color: ['#00f5d4', '#ffffff', '#7b5ea7'], speed: 280, shape: 'star', size: 7 });
      [kart.x, target.x] = [target.x, kart.x];
      [kart.y, target.y] = [target.y, kart.y];
      [kart.idx, target.idx] = [target.idx, kart.idx];
      [kart.progress, target.progress] = [target.progress, kart.progress];
      kart.angle = target.angle;
      kart.boostT = Math.max(kart.boostT, 0.7);
      if (kart.isPlayer || target.isPlayer)
        announce(state, `🌀 SWAP! ${kart.name.toUpperCase()} ↔ ${target.name.toUpperCase()}`, '#00f5d4');
      state.sound?.play('swap');
      break;
    }
    default: break;
  }
  kart.item = null; kart.itemCharges = 0;
  state.sound?.play(key === 'pepper' || key === 'triple' || key === 'sunburst' ? 'boost' : 'itemUse');
  return true;
}

export function updateProjectilesAndHazards(state, dt) {
  for (const p of state.projectiles) {
    p.life -= dt;
    const target = state.karts.find((k) => k.id === p.targetId);
    if (target && target.spinT <= 0) {
      const want = Math.atan2(target.y - p.y, target.x - p.x);
      const now = Math.atan2(p.vy, p.vx);
      let turn = want - now;
      while (turn > Math.PI) turn -= TAU;
      while (turn < -Math.PI) turn += TAU;
      const speed = Math.min(760, Math.hypot(p.vx, p.vy) + 500 * dt);
      const ang = now + clamp(turn, -3.4 * dt, 3.4 * dt);
      p.vx = Math.cos(ang) * speed; p.vy = Math.sin(ang) * speed;
    }
    p.x += p.vx * dt; p.y += p.vy * dt;
    if (Math.random() < 0.7)
      spawnParticles(state, p.x, p.y, { count: 1, color: '#d8b48f', speed: 20, life: 0.35, size: 4 });
    for (const kart of state.karts) {
      if (kart.id === p.owner || kart.airborneT > 0) continue;
      if (dist(p.x, p.y, kart.x, kart.y) < 34) {
        hitKart(state, kart, '🌰 HOMING ACORN HIT');
        p.life = 0;
        break;
      }
    }
  }
  state.projectiles = state.projectiles.filter((p) => p.life > 0);

  for (const h of state.hazards) {
    h.life -= dt; h.armT -= dt;
    for (const kart of state.karts) {
      if (kart.airborneT > 0 || kart.spinT > 0) continue;
      if (kart.id === h.owner && h.armT > 0) continue;
      const radius = h.kind === 'oil' ? 44 : 30;
      if (dist(h.x, h.y, kart.x, kart.y) < radius) {
        const cause = h.kind === 'banana' ? '🍌 BANANA SLIP' : h.kind === 'oil' ? '🛢 OIL SLICK' : '💣 PARTY MINE';
        if (h.kind === 'mine')
          spawnParticles(state, h.x, h.y, { count: 34, color: ['#ff5964', '#ffd23f', '#4cc9f0', '#7bf1a8'], speed: 340, shape: 'confetti', size: 6, life: 0.9 });
        hitKart(state, kart, cause);
        h.life = 0;
        break;
      }
    }
  }
  state.hazards = state.hazards.filter((h) => h.life > 0);
}
