// tracks.js — three original circuits: spline centre-lines, shortcuts, pit lane,
// boost pads, item rows, coin arcs and seeded scenery placement.
import { mulberry32, clamp, dist } from './rng.js';

export const TRACK_WIDTH = 196;

export const TRACK_DEFS = [
  {
    id: 'harbor', name: 'Sunny Harbor Loop', tag: 'Mud-cut hairpin · grandstand straight',
    sky: '#8fd8f2', grass: '#58b368', grassDark: '#4aa35c', infield: '#63bd72',
    water: '#2e9fd8', sand: '#f2d492', tree: '#1e7d46', treeTop: '#35a35f',
    accent: '#ff5964', banner: '#ffd23f', seed: 1234,
    points: [[300,1050],[300,520],[620,300],[1120,330],[1420,180],[1850,300],[2050,650],[1780,900],[1960,1250],[1550,1480],[1050,1330],[700,1500],[420,1330]],
    shortcut: { from: 0.30, to: 0.43, kind: 'mud', label: 'MUD CUT →' },
    pond: [1250, 820, 300, 190],
  },
  {
    id: 'canyon', name: 'Copper Canyon Circuit', tag: 'Ramp jump over the gulch · tight S-bends',
    sky: '#ffd9a0', grass: '#d9a05b', grassDark: '#c98d47', infield: '#e0aa63',
    water: '#3aa6c9', sand: '#f6cf8b', tree: '#7a8c3a', treeTop: '#9aa84c',
    accent: '#c1443c', banner: '#ffe8a3', seed: 777,
    points: [[350,1200],[280,650],[650,380],[1050,560],[1250,260],[1700,300],[2050,600],[1850,980],[2100,1330],[1650,1520],[1150,1280],[760,1520],[470,1400]],
    shortcut: { from: 0.55, to: 0.68, kind: 'ramp', label: 'RAMP JUMP →' },
    pond: [1180, 950, 240, 150],
  },
  {
    id: 'alpine', name: 'Alpine Meadow GP', tag: 'Flower fields · long drift sweepers',
    sky: '#a5e3ff', grass: '#4fae62', grassDark: '#419754', infield: '#5cb96e',
    water: '#35b6d9', sand: '#efe0b0', tree: '#14663c', treeTop: '#2b8a52',
    accent: '#7b5ea7', banner: '#ffffff', seed: 4242,
    points: [[320,900],[520,420],[980,300],[1350,520],[1750,280],[2080,560],[1900,1020],[2050,1380],[1500,1500],[1080,1240],[650,1460],[330,1280]],
    shortcut: { from: 0.72, to: 0.84, kind: 'mud', label: 'MEADOW CUT →' },
    pond: [1250, 850, 280, 170],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def) {
  const pts = def.points, per = 26, samples = [];
  for (let i = 0; i < pts.length; i++) {
    const p0 = pts[(i - 1 + pts.length) % pts.length], p1 = pts[i];
    const p2 = pts[(i + 1) % pts.length], p3 = pts[(i + 2) % pts.length];
    for (let j = 0; j < per; j++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, j / per);
      samples.push({ x, y, tx: 1, ty: 0, nx: 0, ny: 1, curve: 0 });
    }
  }
  const n = samples.length;
  for (let i = 0; i < n; i++) {
    const a = samples[(i - 2 + n) % n], b = samples[(i + 2) % n], s = samples[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    s.tx = (b.x - a.x) / len; s.ty = (b.y - a.y) / len;
    s.nx = -s.ty; s.ny = s.tx;
    const ahead = samples[(i + 14) % n];
    s.curve = Math.abs(Math.atan2(ahead.y - s.y, ahead.x - s.x) - Math.atan2(s.ty, s.tx));
  }
  const at = (frac, lateral = 0) => {
    const s = samples[Math.floor(frac * n) % n];
    return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, s };
  };
  const scA = at(def.shortcut.from), scB = at(def.shortcut.to);
  const track = {
    def, samples, n, width: TRACK_WIDTH,
    start: samples[0],
    shortcut: {
      ...def.shortcut, ax: scA.x, ay: scA.y, bx: scB.x, by: scB.y,
      fromIdx: Math.floor(def.shortcut.from * n), toIdx: Math.floor(def.shortcut.to * n),
      midX: (scA.x + scB.x) / 2, midY: (scA.y + scB.y) / 2,
    },
    pit: (() => { const p = at(0.048, TRACK_WIDTH * 0.98); return { x: p.x, y: p.y, r: 135 }; })(),
    boostPads: [0.12, 0.38, 0.62, 0.87].map((f, i) => ({ ...at(f, i % 2 ? -42 : 42), angle: Math.atan2(at(f).s.ty, at(f).s.tx) })),
    itemRows: [0.08, 0.27, 0.5, 0.74, 0.93].map((f) => [-66, -22, 22, 66].map((lat) => ({ ...at(f, lat), taken: 0 }))).flat(),
    coins: [],
    scenery: [],
  };
  for (const f of [0.05, 0.18, 0.34, 0.46, 0.58, 0.7, 0.82, 0.97]) {
    for (let k = 0; k < 5; k++) {
      const c = at(f + k * 0.006, Math.sin(k * 1.2) * 48);
      track.coins.push({ x: c.x, y: c.y, taken: 0, magnet: null });
    }
  }
  track.scenery = scatterScenery(track);
  return track;
}

function scatterScenery(track) {
  const rnd = mulberry32(track.def.seed);
  const out = [];
  const clearOfTrack = (x, y, margin) => {
    for (let i = 0; i < track.n; i += 3) {
      const s = track.samples[i];
      if (dist(x, y, s.x, s.y) < TRACK_WIDTH / 2 + margin) return false;
    }
    return dist(x, y, track.shortcut.midX, track.shortcut.midY) > 130 &&
      dist(x, y, track.pit.x, track.pit.y) > 170;
  };
  for (let tries = 0; tries < 900 && out.length < 190; tries++) {
    const x = 60 + rnd() * 2280, y = 60 + rnd() * 1680;
    const r = rnd();
    if (!clearOfTrack(x, y, r >= 0.76 && r < 0.84 ? 78 : 30)) continue;
    if (r >= 0.76 && r < 0.84 && dist(x, y, track.samples[0].x, track.samples[0].y) < 340) continue;
    if (r < 0.52) out.push({ kind: 'tree', x, y, s: 0.75 + rnd() * 0.9, hue: rnd() });
    else if (r < 0.66) out.push({ kind: 'flowers', x, y, s: 0.7 + rnd(), hue: rnd() });
    else if (r < 0.76) out.push({ kind: 'rock', x, y, s: 0.6 + rnd() * 0.9, hue: rnd() });
    else if (r < 0.84) out.push({ kind: 'house', x, y, s: 0.85 + rnd() * 0.5, hue: rnd() });
    else if (r < 0.92) out.push({ kind: 'bush', x, y, s: 0.7 + rnd() * 0.8, hue: rnd() });
    else out.push({ kind: 'bannerPole', x, y, s: 1, hue: rnd() });
  }
  // Tire stacks hug the outside of the sharpest corners.
  const corners = [...track.samples].map((s, i) => ({ s, i })).sort((a, b) => b.s.curve - a.s.curve);
  const used = [];
  for (const { s, i } of corners) {
    if (used.some((u) => Math.abs(u - i) < 26) || used.length >= 9) continue;
    used.push(i);
    for (let k = -1; k <= 1; k++) {
      out.push({ kind: 'tires', x: s.x + s.nx * (TRACK_WIDTH / 2 + 34) + s.tx * k * 34,
                 y: s.y + s.ny * (TRACK_WIDTH / 2 + 34) + s.ty * k * 34, s: 1, hue: (k + 1) / 2 });
    }
  }
  // Grandstand + crowd beside the start straight, opposite the pit lane.
  const st = track.samples[6];
  out.push({ kind: 'grandstand', x: st.x - st.nx * (TRACK_WIDTH / 2 + 120), y: st.y - st.ny * (TRACK_WIDTH / 2 + 120),
             angle: Math.atan2(st.ty, st.tx), s: 1, hue: 0.5 });
  return out;
}

// Nearest centre-line sample near a kart's last index (local window keeps
// shortcut chords from teleporting progress across the infield).
export function nearestSample(track, x, y, hintIdx) {
  let best = hintIdx, bestD = Infinity;
  for (let k = -46; k <= 46; k++) {
    const i = ((hintIdx + k) % track.n + track.n) % track.n;
    const s = track.samples[i];
    const d = (x - s.x) ** 2 + (y - s.y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  return { idx: best, dist: Math.sqrt(bestD), sample: track.samples[best] };
}

export function distanceToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}

// What surface is under a kart? Drives grip, top speed and the mud/ramp rules.
export function surfaceAt(track, x, y, hintIdx) {
  const near = nearestSample(track, x, y, hintIdx);
  const sc = track.shortcut;
  const onShortcut = distanceToSegment(x, y, sc.ax, sc.ay, sc.bx, sc.by) < 78;
  if (dist(x, y, track.pit.x, track.pit.y) < track.pit.r) return { kind: 'pit', ...near };
  if (onShortcut && sc.kind === 'mud' && dist(x, y, sc.midX, sc.midY) < 150) return { kind: 'mud', ...near };
  if (onShortcut) return { kind: 'dirt', ...near };
  if (near.dist <= TRACK_WIDTH / 2) return { kind: 'road', ...near };
  if (near.dist <= TRACK_WIDTH / 2 + 26) return { kind: 'kerb', ...near };
  return { kind: 'grass', ...near };
}
