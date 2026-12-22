// karts.js — the eight racers: names, colours, personalities and grid slots.
export const RACERS = [
  { name: 'Pip',    title: 'YOU',   color: '#00b8a9', dark: '#00796f', helmet: '#ffd23f', skill: 1.0,  daring: 0.6 },
  { name: 'Vex',    title: 'VEX',   color: '#ff5964', dark: '#b03040', helmet: '#ffffff', skill: 0.99, daring: 0.9 },
  { name: 'Momo',   title: 'MOMO',  color: '#ffb400', dark: '#b97e00', helmet: '#6a4c93', skill: 0.97, daring: 0.5 },
  { name: 'Ziggy',  title: 'ZIGGY', color: '#6a4c93', dark: '#46316b', helmet: '#ff8fab', skill: 0.98, daring: 0.8 },
  { name: 'Bramble',title: 'BRAM',  color: '#2e933c', dark: '#1c6128', helmet: '#ffe8a3', skill: 0.96, daring: 0.4 },
  { name: 'Noodle', title: 'NOODLE',color: '#ff8fab', dark: '#c25e7d', helmet: '#118ab2', skill: 0.97, daring: 0.7 },
  { name: 'Captain',title: 'CAPT',  color: '#118ab2', dark: '#0b5f7a', helmet: '#ffd23f', skill: 0.98, daring: 0.55 },
  { name: 'Pesto',  title: 'PESTO', color: '#f15bb5', dark: '#a83a7e', helmet: '#00f5d4', skill: 0.95, daring: 0.85 },
];

export function createKarts(track) {
  const start = track.samples[0];
  const startAngle = Math.atan2(start.ty, start.tx);
  // Player starts 4th on the grid: three rivals to chase, four behind.
  const gridOrder = [1, 2, 3, 0, 4, 5, 6, 7];
  return gridOrder.map((racerIdx, slot) => {
    const row = Math.floor(slot / 2), col = slot % 2;
    const back = 70 + row * 86, lateral = col === 0 ? -46 : 46;
    const x = start.x - start.tx * back + start.nx * lateral;
    const y = start.y - start.ty * back + start.ny * lateral;
    return {
      ...RACERS[racerIdx], id: racerIdx, isPlayer: racerIdx === 0, slot,
      x, y, vx: 0, vy: 0, angle: startAngle, steerVis: 0, wheelSpin: 0,
      idx: ((-(row * 4 + 3)) % track.n + track.n) % track.n,
      progress: -(row * 4 + 3) - (col === 0 ? 0.4 : 0), lap: 1, position: slot + 1, finished: false, finishTime: Infinity,
      coins: 0, item: null, itemCharges: 0, roulette: 0,
      boostT: 0, boostTier: 0, driftCharge: 0, drifting: false, driftDir: 0,
      spinT: 0, spinDir: 1, bentSteering: 0, shieldT: 0, shrinkT: 0, sunburstT: 0,
      magnetT: 0, airborneT: 0, surface: 'road', speed: 0, wrongWay: false,
      aiOffset: (slot - 3.5) * 13, aiItemT: 3 + slot * 1.7, aiWobble: slot * 1.37,
      bestLap: Infinity, lapStart: 0, lastLapTime: 0, hitFlash: 0,
    };
  }).sort((a, b) => a.id - b.id);
}

export function rankKarts(karts) {
  const sorted = [...karts].sort((a, b) =>
    (a.finished === b.finished ? b.progress - a.progress : a.finished ? -1 : 1));
  sorted.forEach((k, i) => { k.position = i + 1; });
  return sorted;
}
