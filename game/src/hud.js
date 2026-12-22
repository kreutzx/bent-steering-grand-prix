// hud.js — position/lap/item HUD, standings tower, minimap, drift meter,
// title screen with track select, and the finish podium.
import { TAU, clamp, formatRaceTime, ordinal } from './rng.js';
import { roundRect, drawKart } from './render.js';
import { ITEMS, ITEM_KEYS } from './items.js';
import { TRACK_DEFS } from './tracks.js';
import { DRIFT_TIERS } from './physics.js';

export const W = 1280, H = 720;

function panel(ctx, x, y, w, h, fill = 'rgba(16,22,32,0.78)') {
  ctx.fillStyle = fill; roundRect(ctx, x, y, w, h, 16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 2; ctx.stroke();
}
function text(ctx, str, x, y, size = 20, color = '#ffffff', align = 'left', weight = 'bold') {
  ctx.fillStyle = color; ctx.font = `${weight} ${size}px system-ui`;
  ctx.textAlign = align; ctx.fillText(str, x, y);
}

export function drawHUD(ctx, state) {
  const player = state.karts[0];
  // Position + lap, big and readable at contact-sheet size.
  panel(ctx, 18, 16, 250, 104);
  text(ctx, `${ordinal(player.position)}`, 36, 78, 58, '#ffd23f');
  text(ctx, '/ 8', 150, 78, 30, '#cfd8dc');
  text(ctx, `LAP ${Math.min(player.lap, 3)}/3`, 36, 110, 27, '#ffffff');
  text(ctx, formatRaceTime(state.raceTime), 158, 110, 24, '#8ecae6');
  // Standings tower.
  panel(ctx, 18, 132, 196, 8 * 27 + 14);
  [...state.karts].sort((a, b) => a.position - b.position).forEach((k, i) => {
    const y = 160 + i * 27;
    ctx.fillStyle = k.color; roundRect(ctx, 30, y - 16, 20, 20, 6); ctx.fill();
    text(ctx, `${i + 1} ${k.title}`, 58, y, 18, k.isPlayer ? '#ffd23f' : '#ffffff');
    text(ctx, k.finished ? '🏁' : `L${Math.min(k.lap, 3)}`, 198, y, 16, '#cfd8dc', 'right');
  });
  drawMinimap(ctx, state);
  drawItemSlot(ctx, state, player);
  drawSpeedAndDrift(ctx, state, player);
  // Track name + coins top-centre.
  panel(ctx, W / 2 - 230, 16, 460, 52);
  text(ctx, `🏁 ${state.track.def.name} · 3 LAPS`, W / 2, 50, 24, '#ffffff', 'center');
  if (state.banner && state.time < state.banner.until) {
    let size = 32;
    ctx.font = `bold ${size}px system-ui`;
    while (ctx.measureText(state.banner.text).width > 720 && size > 19) {
      size -= 2; ctx.font = `bold ${size}px system-ui`;
    }
    const w = ctx.measureText(state.banner.text).width + 44;
    panel(ctx, W / 2 - w / 2, 78, w, 52, 'rgba(16,22,32,0.88)');
    text(ctx, state.banner.text, W / 2, 113, size, state.banner.color, 'center');
  }
  if (player.wrongWay && state.phase === 'racing')
    text(ctx, '⚠ WRONG WAY!', W / 2, 190, 44, '#ff5964', 'center');
  if (player.bentSteering !== 0) {
    panel(ctx, W / 2 - 300, 140, 600, 44, 'rgba(90,10,20,0.88)');
    text(ctx, `↩ STEERING BENT ${player.bentSteering > 0 ? 'RIGHT' : 'LEFT'} — pit lane / 🔧 fixes it`,
      W / 2, 170, 23, '#ffb3ba', 'center');
  }
  text(ctx, 'WASD/arrows drive · SHIFT drift (release = boost) · SPACE item · R reset · M mute · P pause',
    W / 2, H - 14, 17, 'rgba(255,255,255,0.92)', 'center', '600');
  if (state.phase === 'countdown') {
    const n = Math.ceil(state.countdown);
    text(ctx, state.countdown > 0 ? String(n) : 'GO!', W / 2, H / 2 - 60, 130,
      state.countdown > 0 ? '#ff5964' : '#7bf1a8', 'center');
    text(ctx, 'Hold W at GO for a rocket start!', W / 2, H / 2 + 4, 27, '#ffffff', 'center');
  }
  if (state.goFlash > 0) text(ctx, 'GO!', W / 2, H / 2 - 60, 110, '#7bf1a8', 'center');
  if (state.paused) {
    ctx.fillStyle = 'rgba(10,14,20,0.55)'; ctx.fillRect(0, 0, W, H);
    text(ctx, '⏸ PAUSED — P to resume', W / 2, H / 2, 52, '#ffffff', 'center');
  }
}

function drawMinimap(ctx, state) {
  const x = W - 268, y = 16, w = 250, h = 190;
  panel(ctx, x, y, w, h);
  const sx = (wx) => x + 14 + (wx / 2400) * (w - 28);
  const sy = (wy) => y + 12 + (wy / 1800) * (h - 24);
  ctx.strokeStyle = '#f8f9fa'; ctx.lineWidth = 9; ctx.lineJoin = 'round';
  ctx.beginPath();
  state.track.samples.forEach((s, i) => ctx[i ? 'lineTo' : 'moveTo'](sx(s.x), sy(s.y)));
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#b08968'; ctx.lineWidth = 4; ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.moveTo(sx(state.track.shortcut.ax), sy(state.track.shortcut.ay));
  ctx.lineTo(sx(state.track.shortcut.bx), sy(state.track.shortcut.by));
  ctx.stroke(); ctx.setLineDash([]);
  text(ctx, '🔧', sx(state.track.pit.x), sy(state.track.pit.y) + 6, 17, '#fff', 'center');
  for (const k of state.karts) {
    ctx.fillStyle = k.color; ctx.strokeStyle = k.isPlayer ? '#ffffff' : '#16181d';
    ctx.lineWidth = k.isPlayer ? 3.5 : 1.5;
    ctx.beginPath(); ctx.arc(sx(k.x), sy(k.y), k.isPlayer ? 8 : 6, 0, TAU); ctx.fill(); ctx.stroke();
  }
  text(ctx, 'shortcut - - -', x + w / 2, y + h - 8, 15, '#ffd9a0', 'center', '600');
}

function drawItemSlot(ctx, state, player) {
  const x = W - 196, y = H - 196;
  panel(ctx, x, y, 178, 150, 'rgba(16,22,32,0.85)');
  text(ctx, 'ITEM [SPACE]', x + 89, y + 30, 17, '#8ecae6', 'center');
  if (player.roulette > 0) {
    const key = ITEM_KEYS[Math.floor(state.time * 14) % ITEM_KEYS.length];
    text(ctx, ITEMS[key].icon, x + 89, y + 92, 54, '#fff', 'center');
    text(ctx, 'rolling…', x + 89, y + 128, 19, '#ffd23f', 'center');
  } else if (player.item) {
    const item = ITEMS[player.item];
    ctx.fillStyle = item.color; roundRect(ctx, x + 44, y + 40, 90, 66, 14); ctx.fill();
    text(ctx, item.icon, x + 89, y + 88, 44, '#fff', 'center');
    text(ctx, item.name + (player.itemCharges > 1 ? ` ×${player.itemCharges}` : ''), x + 89, y + 130, 18, '#ffffff', 'center');
  } else {
    text(ctx, '?', x + 89, y + 96, 58, 'rgba(255,255,255,0.4)', 'center');
    text(ctx, 'grab a ? box', x + 89, y + 130, 18, '#cfd8dc', 'center');
  }
  text(ctx, `🪙 ${player.coins}/10 · +top speed`, W - 18, y - 12, 19, '#ffd23f', 'right');
}

function drawSpeedAndDrift(ctx, state, player) {
  const x = 18, y = H - 118;
  panel(ctx, x, y, 300, 86);
  const kmh = Math.round(player.speed * 0.26);
  text(ctx, `${kmh}`, x + 22, y + 56, 48, player.boostT > 0 ? '#4cc9f0' : '#ffffff');
  text(ctx, 'km/h', x + 118, y + 56, 21, '#cfd8dc');
  if (player.boostT > 0) text(ctx, '💨 BOOST!', x + 190, y + 56, 24, '#ffd23f');
  // Drift charge meter with the three banked tiers marked.
  const bx = x + 20, bw = 260;
  ctx.fillStyle = 'rgba(255,255,255,0.18)'; roundRect(ctx, bx, y + 66, bw, 12, 6); ctx.fill();
  const frac = clamp(player.driftCharge / 2.4, 0, 1);
  ctx.fillStyle = player.driftCharge >= 2.2 ? '#c77dff' : player.driftCharge >= 1.2 ? '#ff9e00'
    : player.driftCharge >= 0.45 ? '#4cc9f0' : '#adb5bd';
  if (frac > 0) { roundRect(ctx, bx, y + 66, bw * frac, 12, 6); ctx.fill(); }
  ctx.fillStyle = '#ffffff';
  for (const tier of DRIFT_TIERS) ctx.fillRect(bx + bw * (tier.charge / 2.4) - 1.5, y + 63, 3, 18);
  text(ctx, player.drifting ? 'DRIFT! release = boost' : 'drift meter', x + 292, y + 30, 16, player.drifting ? '#c77dff' : '#cfd8dc', 'right', '700');
}

export function drawTitle(ctx, state) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#7fd4f7'); grad.addColorStop(0.55, '#b8ecff'); grad.addColorStop(1, '#58b368');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  for (let i = 0; i < 7; i++) {
    const cx = (i * 210 + state.time * 14) % (W + 220) - 110, cy = 52 + (i % 3) * 44;
    ctx.beginPath(); ctx.ellipse(cx, cy, 62, 22, 0, 0, TAU); ctx.ellipse(cx + 36, cy - 12, 42, 18, 0, 0, TAU); ctx.fill();
  }
  text(ctx, '🏁 BENT-STEERING GRAND PRIX 🏁', W / 2, 104, 56, '#123524', 'center');
  text(ctx, 'A hit spins you exactly once — and bends your steering until the pit lane fixes it.',
    W / 2, 146, 25, '#1d4d33', 'center', '600');
  text(ctx, 'Drift to bank blue → orange → purple boost. 8 karts · 3 laps · 12 items · shortcuts & comebacks.',
    W / 2, 180, 23, '#1d4d33', 'center', '600');
  TRACK_DEFS.forEach((def, i) => {
    const x = 120 + i * 370, y = 216, selected = state.trackIndex === i;
    panel(ctx, x, y, 330, 196, selected ? 'rgba(255,210,63,0.96)' : 'rgba(255,255,255,0.92)');
    text(ctx, `${i + 1}. ${def.name}`, x + 165, y + 42, 25, '#123524', 'center');
    text(ctx, def.tag, x + 165, y + 74, 17, '#38604a', 'center', '600');
    // Mini outline of each circuit.
    const pts = def.points;
    ctx.strokeStyle = selected ? '#c1443c' : '#3d4451'; ctx.lineWidth = 9; ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach(([px, py], j) => {
      const mx = x + 45 + (px / 2400) * 240, my = y + 92 + (py / 1800) * 88;
      ctx[j ? 'lineTo' : 'moveTo'](mx, my);
    });
    ctx.closePath(); ctx.stroke();
    if (selected) text(ctx, '✓ SELECTED', x + 165, y + 190, 19, '#b03040', 'center');
  });
  // Item legend: all twelve, readable before they hit you.
  panel(ctx, 120, 438, 1040, 118, 'rgba(16,22,32,0.82)');
  ITEM_KEYS.forEach((key, i) => {
    const x = 168 + (i % 6) * 172, y = 482 + Math.floor(i / 6) * 48;
    text(ctx, `${ITEMS[key].icon} ${ITEMS[key].name}`, x, y, 18, '#ffffff', 'center');
  });
  const pulse = 1 + Math.sin(state.time * 4) * 0.03;
  ctx.save(); ctx.translate(W / 2, 626); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#ff5964'; roundRect(ctx, -230, -36, 460, 72, 20); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.stroke();
  text(ctx, '▶ START RACE  [ENTER]', 0, 12, 34, '#ffffff', 'center');
  ctx.restore();
  text(ctx, 'WASD/arrows drive · SHIFT drift · SPACE item · click a track card · coins raise top speed · 🪙×10 max',
    W / 2, 700, 19, '#123524', 'center', '600');
}

export function drawPodium(ctx, state) {
  ctx.fillStyle = 'rgba(10,18,28,0.45)'; ctx.fillRect(0, 0, W, H);
  const ranked = [...state.karts].sort((a, b) => a.position - b.position);
  const player = state.karts[0];
  text(ctx, player.position === 1 ? '🏆 YOU WIN THE GRAND PRIX!' : `🏁 FINISHED ${ordinal(player.position).toUpperCase()}!`,
    W / 2, 84, 54, '#ffd23f', 'center');
  text(ctx, `${state.track.def.name} · your time ${formatRaceTime(player.finishTime)} · best lap ${formatRaceTime(player.bestLap)}`,
    W / 2, 124, 24, '#ffffff', 'center', '600');
  const steps = [
    { kart: ranked[1], x: W / 2 - 300, h: 130, medal: '🥈' },
    { kart: ranked[0], x: W / 2, h: 190, medal: '🥇' },
    { kart: ranked[2], x: W / 2 + 300, h: 96, medal: '🥉' },
  ];
  for (const step of steps) {
    if (!step.kart) continue;
    const baseY = 520;
    ctx.fillStyle = step.kart.color;
    roundRect(ctx, step.x - 120, baseY - step.h, 240, step.h, 12); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
    text(ctx, step.medal, step.x, baseY - 58, 42, '#fff', 'center');
    text(ctx, step.kart.title, step.x, baseY - 18, 28, '#ffffff', 'center');
    const ghost = { ...step.kart, x: step.x, y: baseY - step.h - 46, angle: -Math.PI / 2, item: null };
    drawKart(ctx, state, ghost, 1.25);
  }
  panel(ctx, W / 2 - 360, 540, 720, 122);
  ranked.forEach((k, i) => {
    const x = W / 2 - 338 + (i % 4) * 178, y = 578 + Math.floor(i / 4) * 40;
    ctx.fillStyle = k.color; roundRect(ctx, x - 8, y - 18, 20, 20, 6); ctx.fill();
    text(ctx, `${i + 1}. ${k.title} ${formatRaceTime(k.finishTime)}`, x + 20, y, 18,
      k.isPlayer ? '#ffd23f' : '#ffffff');
  });
  text(ctx, '[ENTER] race again · [T] next track · [1/2/3] pick track', W / 2, 700, 22, '#ffffff', 'center');
}
