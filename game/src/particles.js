// particles.js — drift sparks, boost flames, confetti, lightning, mud spray.
import { TAU } from './rng.js';

export function spawnParticles(state, x, y, opts = {}) {
  const { count = 10, color = '#ffffff', speed = 160, life = 0.6, size = 4,
          angle = null, spread = TAU, gravity = 0, shape = 'dot' } = opts;
  for (let i = 0; i < count; i++) {
    const a = angle === null ? Math.random() * TAU : angle + (Math.random() - 0.5) * spread;
    const v = speed * (0.35 + Math.random() * 0.85);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.6 + Math.random() * 0.8), maxLife: life,
      size: size * (0.6 + Math.random() * 0.9),
      color: Array.isArray(color) ? color[i % color.length] : color,
      gravity, shape, rot: Math.random() * TAU,
    });
  }
  if (state.particles.length > 900) state.particles.splice(0, state.particles.length - 900);
}

export function driftSparkColor(charge) {
  if (charge >= 2.2) return ['#c77dff', '#ffffff', '#7b2ff7'];   // tier 3 purple
  if (charge >= 1.2) return ['#ff9e00', '#ffd23f', '#ff5964'];   // tier 2 orange
  if (charge >= 0.45) return ['#4cc9f0', '#ffffff', '#4361ee'];  // tier 1 blue
  return ['#e8e8e8', '#bbbbbb'];
}

export function updateParticles(state, dt) {
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += p.gravity * dt;
    p.vx *= 0.985; p.vy *= 0.985; p.rot += dt * 6;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
}

export function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = p.color;
    if (p.shape === 'confetti') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillRect(-p.size, -p.size / 3, p.size * 2, p.size / 1.5);
      ctx.restore();
    } else if (p.shape === 'star') {
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 ? p.size * 0.45 : p.size, ang = (i / 10) * TAU;
        ctx[i ? 'lineTo' : 'moveTo'](Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath(); ctx.fill(); ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
