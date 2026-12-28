import { TAU } from '../config.js';
import { clamp } from '../util.js';
import { h2 } from '../random.js';

// Pre-painted golden-hour watercolor canopy sprites (3 variations, warm NW sunlit tips & cool SE cast shadows)
export const treeSprites = [0, 1, 2].map(v => {
  const tc = document.createElement('canvas');
  tc.width = tc.height = 64;
  const g = tc.getContext('2d');
  // Longer cool-slate golden-hour SE cast shadow
  g.fillStyle = 'rgba(14, 24, 34, 0.32)';
  g.beginPath(); g.ellipse(38, 39, 22, 19, 0.25, 0, TAU); g.fill();
  // Deep cool-emerald shadow base -> warm olive midtones -> golden-hour NW sunlit crown
  const baseCols = v === 0 ? ['#1e4430', '#336838', '#5d8e42', '#9ab654', '#cfc868']
    : v === 1 ? ['#244c32', '#3f763c', '#709e48', '#abc458', '#dcd272']
    : ['#193d32', '#2b5e3c', '#4b804a', '#82aa54', '#b8c46a'];
  for (let i = 0; i < 42; i++) {
    const a = h2(i * 11 + v * 37, 19) * TAU;
    const rad = Math.sqrt(h2(i * 23 + v * 13, 41)) * 16.5;
    const bx = 29 + Math.cos(a) * rad, by = 29 + Math.sin(a) * rad;
    const dr = 4.5 + h2(i * 7 + v, 73) * 6.2;
    const nw = clamp((-Math.cos(a) - Math.sin(a)) * 0.5 + 0.5, 0, 1);
    const ci = Math.min(4, Math.floor((nw * 0.8 + h2(i, v + 5) * 0.3) * 4.4));
    g.fillStyle = baseCols[ci];
    g.globalAlpha = ci === 4 ? 0.65 : 0.78;
    g.beginPath(); g.arc(bx, by, dr, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  return tc;
});

// Pre-rendered soft radial sprites (eliminates per-frame createRadialGradient allocations)
function mkRadialSpr(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), h = size / 2;
  const gr = g.createRadialGradient(h, h, size * 0.06, h, h, h);
  for (const [t, col] of stops) gr.addColorStop(t, col);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
}
export const cloudSpr = mkRadialSpr(128, [[0, 'rgba(18,30,46,0.11)'], [1, 'rgba(18,30,46,0)']]);
export const stormSpr = mkRadialSpr(256, [[0, 'rgba(10,18,28,0.52)'], [0.62, 'rgba(14,24,36,0.28)'], [1, 'rgba(14,24,36,0)']]);
export const puffSpr = mkRadialSpr(128, [[0, 'rgba(14,22,34,0.28)'], [1, 'rgba(14,22,34,0)']]);
export const flashSpr = mkRadialSpr(128, [[0, 'rgba(215,238,255,0.55)'], [1, 'rgba(180,215,255,0)']]);
export const lanternSpr = mkRadialSpr(32, [[0, 'rgba(255,220,120,0.9)'], [1, 'rgba(255,190,80,0)']]);
export const beamSpr = (() => {
  const c = document.createElement('canvas'); c.width = 96; c.height = 48;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 24, 96, 24);
  gr.addColorStop(0, 'rgba(255, 232, 150, 0.42)');
  gr.addColorStop(0.55, 'rgba(255, 224, 130, 0.14)');
  gr.addColorStop(1, 'rgba(255, 220, 120, 0)');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(0, 22); g.lineTo(96, 4); g.lineTo(96, 44); g.lineTo(0, 26); g.closePath(); g.fill();
  return c;
})();

// Pre-rendered painterly golden-hour island prop sprites (palm, pine, crag, bush)
export const palmSpr = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  // Long warm-hour SE shadow
  g.fillStyle = 'rgba(16, 26, 30, 0.28)'; g.beginPath(); g.ellipse(39, 40, 17, 13, 0.3, 0, TAU); g.fill();
  // Curved warm-umber trunk
  g.strokeStyle = '#6e4a28'; g.lineWidth = 3.6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(20, 36); g.quadraticCurveTo(27, 30, 33, 31); g.stroke();
  g.strokeStyle = '#9e7444'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(20, 35); g.quadraticCurveTo(26, 29, 32, 30); g.stroke();
  // 7 feathery fronds with golden-hour NW sunlit tips & darker emerald undersides
  for (let f = 0; f < 7; f++) {
    const fa = f * (TAU / 7) + 0.25;
    const nw = (-Math.cos(fa) - Math.sin(fa)) > 0;
    const ex = 33 + Math.cos(fa) * 21, ey = 31 + Math.sin(fa) * 21;
    const cx = 33 + Math.cos(fa + 0.22) * 11, cy = 31 + Math.sin(fa + 0.22) * 11;
    g.strokeStyle = nw ? '#568d3a' : '#2d6130'; g.lineWidth = 3.8;
    g.beginPath(); g.moveTo(33, 31); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
    g.strokeStyle = nw ? '#b4c658' : '#4a853c'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(33, 31); g.quadraticCurveTo(cx - 0.8, cy - 0.8, ex, ey); g.stroke();
  }
  g.fillStyle = '#5c381a'; g.beginPath(); g.arc(33, 31, 2.8, 0, TAU); g.fill();
  return c;
})();
export const pineSpr = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  // Soft cool SE shadow
  g.fillStyle = 'rgba(10, 20, 28, 0.34)'; g.beginPath(); g.ellipse(37, 38, 19, 17, 0.2, 0, TAU); g.fill();
  // Layered painterly spruce brush clusters (no spiky polygon star)
  const tiers = [
    { r: 19, n: 12, col: '#183d2c', off: 0 },
    { r: 14, n: 10, col: '#285c3a', off: -1.5 },
    { r: 9, n: 8, col: '#4a8046', off: -3 },
    { r: 5, n: 6, col: '#8cb058', off: -4.5 }
  ];
  for (const t of tiers) {
    g.fillStyle = t.col;
    for (let i = 0; i < t.n; i++) {
      const a = (i / t.n) * TAU + t.r;
      const bx = 31 + t.off + Math.cos(a) * t.r * 0.55;
      const by = 31 + t.off + Math.sin(a) * t.r * 0.55;
      g.beginPath(); g.arc(bx, by, t.r * 0.42, 0, TAU); g.fill();
    }
  }
  return c;
})();
export const cragSpr = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  // Cool slate-blue SE cast shadow
  g.fillStyle = 'rgba(16, 22, 32, 0.36)'; g.beginPath(); g.ellipse(38, 39, 21, 15, 0.22, 0, TAU); g.fill();
  // Shaded limestone base
  g.fillStyle = '#6f6a62'; g.beginPath();
  g.moveTo(11, 33); g.lineTo(23, 14); g.lineTo(44, 18); g.lineTo(52, 36); g.lineTo(36, 49); g.lineTo(17, 44); g.closePath(); g.fill();
  // Warm golden-hour NW sunlit face
  g.fillStyle = '#cbbba0'; g.beginPath();
  g.moveTo(12, 32); g.lineTo(24, 15); g.lineTo(41, 22); g.lineTo(30, 35); g.closePath(); g.fill();
  // Warm sunlit ridge highlight
  g.fillStyle = '#e8dcc2'; g.beginPath();
  g.moveTo(16, 28); g.lineTo(24, 17); g.lineTo(34, 22); g.lineTo(25, 29); g.closePath(); g.fill();
  // Subtle mossy crevice dab
  g.fillStyle = 'rgba(72, 108, 54, 0.55)'; g.beginPath(); g.arc(28, 37, 4.5, 0, TAU); g.arc(38, 32, 3.5, 0, TAU); g.fill();
  return c;
})();
export const bushSpr = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(14, 24, 26, 0.25)'; g.beginPath(); g.ellipse(27, 27, 13, 11, 0.2, 0, TAU); g.fill();
  g.fillStyle = '#3c6e34'; g.beginPath(); g.arc(22, 24, 11, 0, TAU); g.arc(29, 22, 8.5, 0, TAU); g.fill();
  g.fillStyle = '#6e9e42'; g.beginPath(); g.arc(20, 21, 7.5, 0, TAU); g.fill();
  g.fillStyle = '#b4c25a'; g.beginPath(); g.arc(17, 18, 4.2, 0, TAU); g.fill();
  return c;
})();

// Pre-rendered painterly colonial harbour buildings (3 terracotta variants + 2 weathered pirate shacks)
function mkHouseSpr(wall, roofLit, roofDark, ridge, isPirate) {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d');
  // Warm golden-hour SE cast shadow
  g.fillStyle = 'rgba(14, 20, 30, 0.38)';
  g.beginPath(); g.roundRect(14, 15, 26, 24, 3); g.fill();
  // Stucco / timber walls
  g.fillStyle = wall;
  g.fillRect(10, 11, 25, 23);
  // Subtle wall shade on bottom/right edge
  g.fillStyle = 'rgba(42, 28, 16, 0.22)';
  g.fillRect(10, 30, 25, 4); g.fillRect(31, 11, 4, 23);
  // Pitched terracotta / timber roof (NW sunlit slope + SE shaded slope)
  g.fillStyle = roofLit;
  g.beginPath(); g.moveTo(8, 10); g.lineTo(37, 10); g.lineTo(37, 22); g.lineTo(8, 22); g.closePath(); g.fill();
  g.fillStyle = roofDark;
  g.beginPath(); g.moveTo(8, 22); g.lineTo(37, 22); g.lineTo(37, 34); g.lineTo(8, 34); g.closePath(); g.fill();
  // Painterly roof tile / plank texture lines
  g.strokeStyle = isPirate ? 'rgba(30,20,14,0.32)' : 'rgba(110,36,18,0.28)'; g.lineWidth = 1;
  for (let x = 12; x <= 34; x += 4.5) {
    g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 34); g.stroke();
  }
  // Sunlit ridge beam + tiny stone chimney
  g.strokeStyle = ridge; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(8, 22); g.lineTo(37, 22); g.stroke();
  g.fillStyle = isPirate ? '#4e3c2e' : '#d6c4a4';
  g.fillRect(27, 13, 5, 5);
  g.fillStyle = '#2a201a'; g.fillRect(28.2, 14.2, 2.6, 2.6);
  // Soft inked painterly outline
  g.strokeStyle = 'rgba(36, 22, 12, 0.45)'; g.lineWidth = 1.2;
  g.strokeRect(8.5, 10.5, 28, 23);
  return c;
}
export const houseSprs = [
  mkHouseSpr('#f0dfc0', '#d96c45', '#a64228', '#f0a06a', false),
  mkHouseSpr('#ead2aa', '#c95c38', '#8f3620', '#e6905c', false),
  mkHouseSpr('#f5e8cc', '#c87e3c', '#945622', '#e8b068', false)
];
export const pirateHouseSprs = [
  mkHouseSpr('#7a5b3e', '#5a4332', '#3a2a20', '#8c6b4e', true),
  mkHouseSpr('#6c523c', '#6a3c2c', '#45241a', '#965c42', true)
];

// Pre-rendered painterly top-down Iron Mine & Quarry sprite (terraced rock pit, tunnel adit, rail tracks, ore heap & shed)
export const mineSpr = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d');
  // Soft dusty quarry apron blending into surrounding terrain
  const bg = g.createRadialGradient(48, 48, 12, 48, 48, 44);
  bg.addColorStop(0, 'rgba(132, 114, 88, 0.72)');
  bg.addColorStop(0.68, 'rgba(132, 114, 88, 0.36)');
  bg.addColorStop(1, 'rgba(132, 114, 88, 0)');
  g.fillStyle = bg; g.fillRect(0, 0, 96, 96);

  // Irregular terraced quarry rock walls (outer sunlit rim -> mid ledge -> deep pit)
  const poly = (pts, col) => {
    g.fillStyle = col; g.beginPath();
    pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
    g.closePath(); g.fill();
  };
  // Outer rocky cliff lip (warm sunlit NW, shaded SE)
  poly([[20,42],[28,22],[50,16],[72,24],[78,44],[70,66],[48,72],[26,64]], '#8c7d66');
  poly([[20,42],[28,22],[50,16],[66,22],[54,34],[32,38]], '#b8a88c'); // NW sunlit lip
  // Mid excavated terrace
  poly([[28,44],[34,29],[52,24],[66,32],[68,48],[60,60],[44,63],[30,56]], '#5e554a');
  // Deep shaded quarry floor & tunnel adit opening
  poly([[36,44],[42,33],[56,31],[62,42],[56,52],[42,53]], '#2e2924');
  poly([[41,37],[51,33],[55,41],[44,44]], '#161311'); // dark shaft entrance

  // Heavy timber portal framing the mine adit
  g.strokeStyle = '#6e4724'; g.lineWidth = 2.6; g.lineCap = 'butt';
  g.beginPath();
  g.moveTo(41, 34); g.lineTo(54, 34); // cross lintel
  g.moveTo(43, 34); g.lineTo(43, 43); // left post
  g.moveTo(52, 34); g.lineTo(52, 43); // right post
  g.stroke();

  // Narrow wooden mine-cart rails curving out of the pit to the south-west
  g.strokeStyle = '#5c3b1e'; g.lineWidth = 1.4;
  for (let t = 0; t <= 1; t += 0.14) {
    const rx = 47 - t * 18, ry = 43 + t * 28;
    g.beginPath(); g.moveTo(rx - 3.5, ry - 1.5); g.lineTo(rx + 3.5, ry + 1.5); g.stroke();
  }
  g.strokeStyle = '#8f8880'; g.lineWidth = 1.1;
  g.beginPath();
  g.moveTo(45.5, 42); g.lineTo(27.5, 70);
  g.moveTo(49.5, 43.5); g.lineTo(31.5, 71.5);
  g.stroke();

  // Tiny iron ore cart on the rails
  g.save(); g.translate(38, 56); g.rotate(0.55);
  g.fillStyle = 'rgba(14,18,24,0.35)'; g.fillRect(-3.5, -2.5, 9, 7);
  g.fillStyle = '#6e4522'; g.fillRect(-4.5, -3.5, 9, 7);
  g.fillStyle = '#4a4e54'; g.fillRect(-3, -2, 6, 4);
  g.restore();

  // Jagged dark-iron ore & rubble boulders heaped beside the pit
  const rocks = [
    [66, 58, 6.5, '#464a50', '#7e848c'],
    [73, 52, 5.2, '#3d4046', '#6e737a'],
    [62, 65, 4.8, '#544e46', '#8c8376'],
    [24, 52, 5.0, '#5a534a', '#968b7a'],
    [29, 25, 4.5, '#665e52', '#a89c88']
  ];
  for (const [rx, ry, rr, dark, lit] of rocks) {
    g.fillStyle = 'rgba(14,18,26,0.3)';
    g.beginPath(); g.ellipse(rx + 2, ry + 2.5, rr, rr * 0.78, 0.2, 0, TAU); g.fill();
    g.fillStyle = dark;
    g.beginPath();
    g.moveTo(rx - rr, ry + 1); g.lineTo(rx - rr * 0.4, ry - rr * 0.85);
    g.lineTo(rx + rr * 0.7, ry - rr * 0.5); g.lineTo(rx + rr, ry + rr * 0.35);
    g.lineTo(rx + rr * 0.1, ry + rr * 0.85); g.closePath(); g.fill();
    g.fillStyle = lit;
    g.beginPath();
    g.moveTo(rx - rr * 0.85, ry); g.lineTo(rx - rr * 0.35, ry - rr * 0.75);
    g.lineTo(rx + rr * 0.35, ry - rr * 0.35); g.lineTo(rx - rr * 0.1, ry + rr * 0.2);
    g.closePath(); g.fill();
  }

  // Small weathered timber mine shed on the upper-right rim
  g.drawImage(pirateHouseSprs[0], 56, 12, 24, 24);
  return c;
})();
