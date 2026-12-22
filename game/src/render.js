// render.js — top-down race rendering: kerbed track, shortcut dirt, pit lane,
// grandstand, trees, banners, item boxes, coins, hazards and detailed karts.
import { TAU, clamp } from './rng.js';
import { TRACK_WIDTH } from './tracks.js';
import { drawParticles } from './particles.js';
import { ITEMS } from './items.js';

export function drawWorld(ctx, state, view) {
  const { track } = state, def = track.def;
  ctx.save();
  ctx.translate(view.w / 2, view.h / 2);
  ctx.scale(view.zoom, view.zoom);
  ctx.translate(-view.camX, -view.camY);
  drawGround(ctx, state, view);
  drawShortcutAndPit(ctx, state);
  drawTrackSurface(ctx, state);
  drawSkidMarks(ctx, state);
  drawPickups(ctx, state);
  drawHazardsAndProjectiles(ctx, state);
  const sorted = [...track.scenery].sort((a, b) => a.y - b.y);
  for (const item of sorted) if (inView(item, view)) drawScenery(ctx, state, item);
  drawStartGantry(ctx, state);
  const karts = [...state.karts].sort((a, b) => a.y - b.y);
  for (const kart of karts) drawKart(ctx, state, kart);
  drawParticles(ctx, state.particles);
  ctx.restore();
}

function inView(p, view) {
  const hw = view.w / view.zoom / 2 + 220, hh = view.h / view.zoom / 2 + 220;
  return Math.abs(p.x - view.camX) < hw && Math.abs(p.y - view.camY) < hh;
}

function drawGround(ctx, state, view) {
  const def = state.track.def;
  ctx.fillStyle = def.grass;
  ctx.fillRect(view.camX - view.w / view.zoom, view.camY - view.h / view.zoom,
    view.w / view.zoom * 2, view.h / view.zoom * 2);
  // Mowing stripes + speckle, deterministic from world coordinates.
  const x0 = Math.floor((view.camX - 900) / 120) * 120;
  for (let x = x0; x < view.camX + 1000; x += 120) {
    if (((x / 120) % 2 + 2) % 2 === 0) continue;
    ctx.fillStyle = def.grassDark; ctx.globalAlpha = 0.35;
    ctx.fillRect(x, view.camY - 800, 120, 1600);
    ctx.globalAlpha = 1;
  }
  const [px, py, prx, pry] = def.pond;
  ctx.fillStyle = def.sand;
  ctx.beginPath(); ctx.ellipse(px, py, prx + 26, pry + 22, 0.3, 0, TAU); ctx.fill();
  ctx.fillStyle = def.water;
  ctx.beginPath(); ctx.ellipse(px, py, prx, pry, 0.3, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    const wob = Math.sin(state.time * 1.6 + i * 2.1) * 8;
    ctx.beginPath();
    ctx.ellipse(px - prx * 0.4 + i * prx * 0.2, py + wob, 42, 10, 0.2, 0.2, Math.PI - 0.2);
    ctx.stroke();
  }
  ctx.font = '34px system-ui'; ctx.fillText('🦆', px - 60 + Math.sin(state.time * 0.5) * 30, py - 20);
  ctx.fillText('⛵', px + 90, py + 40 + Math.cos(state.time * 0.7) * 8);
}

function strokePath(ctx, samples, width, style, dash = null) {
  ctx.strokeStyle = style; ctx.lineWidth = width;
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  ctx.setLineDash(dash || []);
  ctx.beginPath();
  samples.forEach((s, i) => ctx[i ? 'lineTo' : 'moveTo'](s.x, s.y));
  ctx.closePath(); ctx.stroke(); ctx.setLineDash([]);
}

function drawTrackSurface(ctx, state) {
  const { track } = state, def = track.def, s = track.samples;
  strokePath(ctx, s, TRACK_WIDTH + 34, 'rgba(0,0,0,0.18)');
  // Red/white kerbs: alternating segment strokes under the asphalt edge.
  for (let i = 0; i < track.n; i += 4) {
    const a = s[i], b = s[(i + 4) % track.n];
    ctx.strokeStyle = (i / 4) % 2 ? '#f8f9fa' : def.accent;
    ctx.lineWidth = TRACK_WIDTH + 26; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  strokePath(ctx, s, TRACK_WIDTH, '#3d4451');
  strokePath(ctx, s, TRACK_WIDTH - 26, '#454e5e');
  strokePath(ctx, s, 5, 'rgba(255,255,255,0.75)', [34, 30]);
  // Direction arrows + boost pads.
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 20; i < track.n; i += 42) {
    const p = s[i];
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(Math.atan2(p.ty, p.tx));
    ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(-16, -20); ctx.lineTo(-6, 0); ctx.lineTo(-16, 20);
    ctx.closePath(); ctx.fill(); ctx.restore();
  }
  for (const pad of track.boostPads) {
    ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
    const pulse = 0.75 + Math.sin(state.time * 6) * 0.25;
    ctx.fillStyle = `rgba(0,245,212,${pulse})`;
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(-34 + k * 4, -30); ctx.lineTo(6, 0); ctx.lineTo(-34 + k * 4, 30);
      ctx.lineTo(-18 + k * 4, 0); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
  drawStartLine(ctx, state);
}

function drawStartLine(ctx, state) {
  const s = state.track.samples[0];
  ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.ty, s.tx));
  const cell = TRACK_WIDTH / 8;
  for (let r = 0; r < 2; r++) for (let c = 0; c < 8; c++) {
    ctx.fillStyle = (r + c) % 2 ? '#16181d' : '#ffffff';
    ctx.fillRect(-cell / 2 + r * cell / 2, -TRACK_WIDTH / 2 + c * cell, cell / 2, cell);
  }
  ctx.restore();
}

function drawShortcutAndPit(ctx, state) {
  const { track } = state, sc = track.shortcut, def = track.def;
  ctx.strokeStyle = '#b08968'; ctx.lineWidth = 118; ctx.lineCap = 'round';
  ctx.setLineDash([46, 18]);
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(122,82,48,0.5)'; ctx.lineWidth = 84;
  ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
  if (sc.kind === 'mud') {
    ctx.fillStyle = '#6f4a2a';
    ctx.beginPath(); ctx.ellipse(sc.midX, sc.midY, 150, 104, Math.atan2(sc.by - sc.ay, sc.bx - sc.ax), 0, TAU); ctx.fill();
    ctx.fillStyle = '#845c36';
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, r = 34 + (i % 3) * 36;
      ctx.beginPath(); ctx.arc(sc.midX + Math.cos(a) * r, sc.midY + Math.sin(a) * r * 0.65, 17, 0, TAU); ctx.fill();
    }
    signPost(ctx, sc.ax, sc.ay, '🟤 MUD CUT — BOOST THROUGH!', '#6f4a2a');
  } else {
    const rx = sc.ax + (sc.bx - sc.ax) * 0.16, ry = sc.ay + (sc.by - sc.ay) * 0.16;
    ctx.save(); ctx.translate(rx, ry); ctx.rotate(Math.atan2(sc.by - sc.ay, sc.bx - sc.ax));
    ctx.fillStyle = '#8d6e63'; ctx.fillRect(-16, -58, 58, 116);
    ctx.fillStyle = '#ffd23f';
    for (let i = 0; i < 4; i++) ctx.fillRect(-8 + i * 13, -58, 6, 116);
    ctx.fillStyle = '#16181d'; ctx.font = 'bold 30px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('▲▲', 14, 10); ctx.restore();
    signPost(ctx, sc.ax, sc.ay, '🚀 RAMP JUMP SHORTCUT!', '#c1443c');
  }
  // Pit lane: wrenches fix bent steering.
  const pit = track.pit;
  ctx.fillStyle = '#5b8e7d';
  ctx.beginPath(); ctx.arc(pit.x, pit.y, pit.r, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.setLineDash([18, 14]);
  ctx.beginPath(); ctx.arc(pit.x, pit.y, pit.r - 8, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 30px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('🔧 PIT LANE', pit.x, pit.y - 12);
  ctx.font = 'bold 19px system-ui';
  ctx.fillText('fixes bent steering', pit.x, pit.y + 20);
  for (let i = 0; i < 3; i++) {
    const bx = pit.x - 70 + i * 70, by = pit.y + 62;
    ctx.fillStyle = ['#ff5964', '#ffd23f', '#4cc9f0'][i];
    ctx.fillRect(bx - 24, by - 16, 48, 32);
    ctx.fillStyle = '#16181d'; ctx.font = '22px system-ui'; ctx.fillText('🧑‍🔧', bx, by + 8);
  }
  ctx.fillStyle = def.banner;
}

export function signPost(ctx, x, y, text, bg) {
  ctx.save();
  ctx.fillStyle = '#6b4f35'; ctx.fillRect(x - 4, y, 8, 44);
  ctx.font = 'bold 21px system-ui';
  const w = ctx.measureText(text).width + 26;
  ctx.fillStyle = bg;
  roundRect(ctx, x - w / 2, y - 46, w, 40, 10); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.fillText(text, x, y - 18);
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSkidMarks(ctx, state) {
  ctx.strokeStyle = 'rgba(20,20,25,0.4)'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  for (const skid of state.skids) {
    ctx.globalAlpha = clamp(skid.life / 5, 0, 1) * 0.7;
    ctx.beginPath();
    ctx.moveTo(skid.x - Math.cos(skid.a) * 10, skid.y - Math.sin(skid.a) * 10);
    ctx.lineTo(skid.x + Math.cos(skid.a) * 10, skid.y + Math.sin(skid.a) * 10);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawPickups(ctx, state) {
  for (const coin of state.track.coins) {
    if (coin.taken > 0) continue;
    const bob = Math.sin(state.time * 4 + coin.x * 0.05) * 3;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(coin.x, coin.y + 12, 13, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffd23f'; ctx.strokeStyle = '#d9a404'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(coin.x, coin.y + bob, 14, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b97e00'; ctx.font = 'bold 16px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('¢', coin.x, coin.y + bob + 6);
  }
  for (const box of state.track.itemRows) {
    if (box.taken > 0) continue;
    const bob = Math.sin(state.time * 3.2 + box.x * 0.04) * 5;
    const hue = (state.time * 90 + box.x) % 360;
    ctx.save(); ctx.translate(box.x, box.y + bob); ctx.rotate(Math.sin(state.time * 2 + box.y) * 0.16);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.ellipse(0, 26 - bob, 24, 8, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = `hsl(${hue} 85% 62%)`;
    roundRect(ctx, -24, -24, 48, 48, 10); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#ffffff'; ctx.font = 'bold 34px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('?', 0, 13);
    ctx.restore();
  }
}

function drawHazardsAndProjectiles(ctx, state) {
  for (const h of state.hazards) {
    if (h.kind === 'oil') {
      ctx.fillStyle = 'rgba(25,25,35,0.82)';
      ctx.beginPath(); ctx.ellipse(h.x, h.y, 46, 34, 0.4, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(120,180,255,0.5)';
      ctx.beginPath(); ctx.ellipse(h.x - 12, h.y - 8, 18, 8, 0.4, 0, TAU); ctx.fill();
      ctx.font = '24px system-ui'; ctx.textAlign = 'center'; ctx.fillText('🛢', h.x, h.y + 8);
    } else {
      ctx.font = '40px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(h.kind === 'banana' ? '🍌' : '💣', h.x, h.y + 14);
      if (h.kind === 'mine') {
        ctx.fillStyle = Math.sin(state.time * 10) > 0 ? '#ff5964' : '#ffd23f';
        ctx.beginPath(); ctx.arc(h.x + 12, h.y - 16, 6, 0, TAU); ctx.fill();
      }
    }
  }
  for (const p of state.projectiles) {
    ctx.font = '42px system-ui'; ctx.textAlign = 'center';
    ctx.fillText('🌰', p.x, p.y + 14);
    ctx.strokeStyle = 'rgba(255,89,100,0.8)'; ctx.lineWidth = 3; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.arc(p.x, p.y, 30 + Math.sin(state.time * 12) * 4, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawScenery(ctx, state, item) {
  const def = state.track.def;
  ctx.save(); ctx.translate(item.x, item.y); ctx.scale(item.s, item.s);
  switch (item.kind) {
    case 'tree': {
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath(); ctx.ellipse(10, 14, 34, 12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#6b4f35'; ctx.fillRect(-5, 0, 10, 26);
      ctx.fillStyle = def.tree;
      ctx.beginPath(); ctx.arc(0, -12, 36, 0, TAU); ctx.fill();
      ctx.fillStyle = def.treeTop;
      ctx.beginPath(); ctx.arc(-13, -24, 24, 0, TAU); ctx.arc(15, -20, 21, 0, TAU); ctx.fill();
      ctx.fillStyle = item.hue > 0.6 ? '#ff8fab' : '#ffd23f';
      for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(-20 + i * 11, -30 + (i % 3) * 13, 4, 0, TAU); ctx.fill(); }
      break;
    }
    case 'flowers': {
      const colors = ['#ff8fab', '#ffd23f', '#ffffff', '#c77dff'];
      for (let i = 0; i < 14; i++) {
        const a = i * 2.39, r = 8 + (i % 4) * 11;
        ctx.fillStyle = colors[i % 4];
        ctx.beginPath(); ctx.arc(Math.cos(a) * r, Math.sin(a) * r * 0.7, 5, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'rock':
      ctx.fillStyle = '#8d99ae';
      ctx.beginPath(); ctx.moveTo(-30, 14); ctx.lineTo(-12, -20); ctx.lineTo(16, -26); ctx.lineTo(32, 12); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#aebacd';
      ctx.beginPath(); ctx.moveTo(-12, -20); ctx.lineTo(16, -26); ctx.lineTo(8, 8); ctx.closePath(); ctx.fill();
      break;
    case 'house': {
      const roofs = ['#c1443c', '#7b5ea7', '#118ab2', '#e07a5f'];
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(-36, -24, 84, 66);
      ctx.fillStyle = '#fff3e0'; ctx.fillRect(-42, -32, 84, 62);
      ctx.fillStyle = roofs[Math.floor(item.hue * 4) % 4];
      ctx.beginPath(); ctx.moveTo(-50, -30); ctx.lineTo(0, -66); ctx.lineTo(50, -30); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#6b4f35'; ctx.fillRect(-10, 2, 20, 28);
      ctx.fillStyle = '#8ecae6'; ctx.fillRect(-34, -16, 16, 16); ctx.fillRect(20, -16, 16, 16);
      break;
    }
    case 'bush':
      ctx.fillStyle = def.treeTop;
      ctx.beginPath(); ctx.arc(-16, 0, 20, 0, TAU); ctx.arc(14, -4, 23, 0, TAU); ctx.arc(0, 10, 19, 0, TAU); ctx.fill();
      break;
    case 'bannerPole': {
      ctx.fillStyle = '#5a4632'; ctx.fillRect(-3, -58, 6, 84);
      ctx.fillStyle = ['#ff5964', '#ffd23f', '#4cc9f0', '#7bf1a8'][Math.floor(item.hue * 4) % 4];
      ctx.beginPath(); ctx.moveTo(3, -58); ctx.lineTo(52, -46 + Math.sin(state.time * 4 + item.x) * 4); ctx.lineTo(3, -32); ctx.closePath(); ctx.fill();
      break;
    }
    case 'tires': {
      const cols = ['#ff5964', '#f8f9fa', '#118ab2'];
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = cols[(i + Math.floor(item.hue * 3)) % 3];
        ctx.beginPath(); ctx.arc(0, -i * 13, 17, 0, TAU); ctx.fill();
        ctx.fillStyle = '#2b2d42'; ctx.beginPath(); ctx.arc(0, -i * 13, 8, 0, TAU); ctx.fill();
      }
      break;
    }
    case 'grandstand': {
      ctx.rotate(item.angle);
      ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.fillRect(-170, -64, 360, 150);
      ctx.fillStyle = '#e9ecef'; ctx.fillRect(-180, -78, 360, 142);
      const crowd = ['#ff5964', '#ffd23f', '#4cc9f0', '#7bf1a8', '#ff8fab', '#ffffff'];
      for (let row = 0; row < 5; row++) for (let i = 0; i < 26; i++) {
        ctx.fillStyle = crowd[(i * 7 + row * 3) % crowd.length];
        const bounce = Math.sin(state.time * 5 + i * 1.3 + row) * 2.5;
        ctx.beginPath(); ctx.arc(-164 + i * 13.2, -56 + row * 24 + bounce, 5.6, 0, TAU); ctx.fill();
      }
      ctx.fillStyle = def.accent; ctx.fillRect(-190, -104, 380, 34);
      ctx.fillStyle = '#ffffff'; ctx.font = 'bold 24px system-ui'; ctx.textAlign = 'center';
      ctx.fillText(`★ ${def.name.toUpperCase()} ★`, 0, -80);
      break;
    }
    default: break;
  }
  ctx.restore();
}

function drawStartGantry(ctx, state) {
  const s = state.track.samples[0], def = state.track.def;
  const ax = s.x + s.nx * (TRACK_WIDTH / 2 + 26), ay = s.y + s.ny * (TRACK_WIDTH / 2 + 26);
  const bx = s.x - s.nx * (TRACK_WIDTH / 2 + 26), by = s.y - s.ny * (TRACK_WIDTH / 2 + 26);
  ctx.strokeStyle = '#343a40'; ctx.lineWidth = 12; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax, ay - 86); ctx.moveTo(bx, by); ctx.lineTo(bx, by - 86); ctx.stroke();
  ctx.save(); ctx.translate(s.x, s.y - 92); ctx.rotate(Math.atan2(s.ty, s.tx) + Math.PI / 2);
  ctx.fillStyle = def.accent; roundRect(ctx, -190, -30, 380, 58, 12); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
  ctx.fillStyle = '#ffffff'; ctx.font = 'bold 27px system-ui'; ctx.textAlign = 'center';
  ctx.fillText('🏁 BENT-STEERING GP 🏁', 0, 9);
  ctx.restore();
  // Start lights.
  if (state.phase === 'countdown') {
    const lit = state.countdown > 2 ? 1 : state.countdown > 1 ? 2 : state.countdown > 0 ? 3 : 0;
    ctx.save(); ctx.translate(s.x, s.y - 150);
    ctx.fillStyle = '#16181d'; roundRect(ctx, -64, -26, 128, 52, 14); ctx.fill();
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < lit ? '#ff2e2e' : '#4a4a52';
      ctx.beginPath(); ctx.arc(-38 + i * 38, 0, 15, 0, TAU); ctx.fill();
    }
    ctx.restore();
  }
}

export function drawKart(ctx, state, kart, scaleBoost = 1) {
  const air = kart.airborneT > 0 ? Math.sin((0.85 - kart.airborneT) / 0.85 * Math.PI) : 0;
  const shrink = kart.shrinkT > 0 ? 0.62 : 1;
  const scale = shrink * (1 + air * 0.35) * scaleBoost;
  ctx.save(); ctx.translate(kart.x, kart.y);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(4 + air * 26, 16 + air * 20, 34 * shrink, 13 * shrink, kart.angle, 0, TAU); ctx.fill();
  ctx.translate(0, -air * 34);
  ctx.rotate(kart.angle); ctx.scale(scale, scale);
  if (kart.sunburstT > 0) {
    ctx.fillStyle = `rgba(255,196,0,${0.35 + Math.sin(state.time * 14) * 0.15})`;
    ctx.beginPath(); ctx.arc(0, 0, 52, 0, TAU); ctx.fill();
  }
  // Wheels (front pair steers).
  const wheel = (x, y, steer) => {
    ctx.save(); ctx.translate(x, y); ctx.rotate(steer);
    ctx.fillStyle = '#16181d'; roundRect(ctx, -11, -7, 22, 14, 6); ctx.fill();
    ctx.fillStyle = '#e9ecef'; ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, TAU); ctx.fill();
    ctx.restore();
  };
  wheel(24, -25, kart.steerVis); wheel(24, 25, kart.steerVis);
  wheel(-24, -26, 0); wheel(-24, 26, 0);
  // Body, nose, seat, spoiler.
  ctx.fillStyle = kart.hitFlash > 0 ? '#ffffff' : kart.color;
  roundRect(ctx, -36, -23, 76, 46, 16); ctx.fill();
  ctx.fillStyle = kart.dark;
  ctx.beginPath(); ctx.moveTo(40, -16); ctx.lineTo(58, 0); ctx.lineTo(40, 16); ctx.closePath(); ctx.fill();
  roundRect(ctx, -44, -30, 14, 60, 6); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  roundRect(ctx, -8, -19, 30, 38, 10); ctx.fill();
  ctx.fillStyle = kart.dark; ctx.font = 'bold 21px system-ui'; ctx.textAlign = 'center';
  ctx.fillText(String(kart.id + 1), 7, 8);
  // Driver: suit, arms, helmet with visor.
  ctx.fillStyle = kart.dark;
  ctx.beginPath(); ctx.arc(-14, 0, 15, 0, TAU); ctx.fill();
  ctx.strokeStyle = kart.dark; ctx.lineWidth = 8; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-12, -10); ctx.lineTo(12, -13); ctx.moveTo(-12, 10); ctx.lineTo(12, 13); ctx.stroke();
  ctx.fillStyle = kart.helmet;
  ctx.beginPath(); ctx.arc(-15, 0, 13.5, 0, TAU); ctx.fill();
  ctx.fillStyle = '#22303c';
  ctx.beginPath(); ctx.arc(-9, 0, 8.5, -1.05, 1.05); ctx.fill();
  ctx.fillStyle = kart.color; ctx.fillRect(-27, -3.5, 15, 7);
  if (kart.boostT > 0) {
    const flame = 26 + Math.sin(state.time * 42 + kart.id) * 10 + kart.boostTier * 8;
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath(); ctx.moveTo(-44, -13); ctx.lineTo(-44 - flame, 0); ctx.lineTo(-44, 13); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#4cc9f0';
    ctx.beginPath(); ctx.moveTo(-44, -7); ctx.lineTo(-44 - flame * 0.62, 0); ctx.lineTo(-44, 7); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  // Shield bubble + name plate + status icons (screen-upright).
  ctx.save(); ctx.translate(kart.x, kart.y - air * 34);
  if (kart.shieldT > 0) {
    ctx.strokeStyle = 'rgba(76,201,240,0.95)'; ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(76,201,240,0.18)';
    ctx.beginPath(); ctx.arc(0, 0, 52 * shrink, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(-18, -24, 8, 0, TAU); ctx.fill();
  }
  if (kart.magnetT > 0) { ctx.font = '26px system-ui'; ctx.textAlign = 'center'; ctx.fillText('🧲', 34, -30); }
  if (kart.bentSteering !== 0) { ctx.font = '24px system-ui'; ctx.textAlign = 'center'; ctx.fillText('↩⚠', 0, -58); }
  if (kart.spinT > 0) { ctx.font = '26px system-ui'; ctx.textAlign = 'center'; ctx.fillText('💫', 0, -56); }
  if (kart.shrinkT > 0) { ctx.font = '24px system-ui'; ctx.textAlign = 'center'; ctx.fillText('⛈', 0, -52); }
  ctx.font = `bold ${kart.isPlayer ? 19 : 16}px system-ui`;
  const label = `${kart.position}. ${kart.title}`;
  const w = ctx.measureText(label).width + 18;
  ctx.fillStyle = kart.isPlayer ? 'rgba(0,105,95,0.92)' : 'rgba(20,24,32,0.72)';
  roundRect(ctx, -w / 2, -86, w, 25, 12); ctx.fill();
  ctx.fillStyle = kart.color; ctx.beginPath(); ctx.arc(-w / 2 + 13, -73.5, 6, 0, TAU); ctx.fill();
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
  ctx.fillText(label, 6, -68);
  if (kart.item && !kart.isPlayer) {
    ctx.font = '22px system-ui';
    ctx.fillText(ITEMS[kart.item].icon, 0, 52);
  }
  ctx.restore();
}
