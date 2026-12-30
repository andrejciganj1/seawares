// The sea chart, laid out on the captain's table. Explored islands stand up from the paper in relief, every known port is a
// little model that grows with the real one, and the player's ship is a carved token.
import * as THREE from '../../vendor/three/three.module.js';
import { WORLD, TAU, GOODS } from '../config.js';
import { h2 } from '../random.js';
import { clamp } from '../util.js';
import { state, player, ships } from '../state.js';
import { sampleHf } from '../world/terrain.js';
import { ports, route } from '../world/ports.js';
import { trend } from '../world/growth.js';
import { ctx, W, H } from '../render/canvas.js';
import { freshChart } from '../render/chart.js';
import { drawQuestsOnChart, drawSeal } from '../render/questMarks.js';
import { spyRanges } from '../render/spyglass.js';
import { R, fit } from './renderer.js';
import { solid } from './land.js';
import { shape, shapeGeometry, Batch, linear } from './geometry.js';
import { Kit, OAK, BRASS, IRON, PALE } from './kit.js';

const SIDE = 100, GRID = 260, K = SIDE / WORLD, RELIEF = 7.5, INK = '#3b2614', PAPER = 'rgba(244, 230, 196, 0.94)';
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, 10, 900);
scene.background = new THREE.Color(0x20140c);
const lamp = new THREE.DirectionalLight(0xffe2b4, 2.5), air = new THREE.HemisphereLight(0xfff0da, 0x7a5c40, 1.75), candle = new THREE.PointLight(0xffa850, 900, 120, 1.7);
lamp.position.set(-70, 95, 20); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.bias = -0.0006; lamp.shadow.normalBias = 0.08; lamp.shadow.radius = 3;
Object.assign(lamp.shadow.camera, { left: -115, right: 115, top: 75, bottom: -75, near: 10, far: 260 });
lamp.shadow.autoUpdate = false; // almost nothing moves, so shadows are redrawn only a few times a second
scene.add(lamp, air, candle);

const picture = paint => { const c = document.createElement('canvas'); c.width = c.height = 512; paint(c.getContext('2d'), 512); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
{ // The table: long oak planks
  const k = new Kit(8000);
  for (let i = -9; i <= 9; i++) for (let j = 0; j < 3; j++) k.box(-130 + j * 130 + (i % 2) * 38, -2, i * 12.4, 129.4, 1.4 + h2(i, j) * 0.07, 12.1, [[112, 74, 46], [126, 84, 52], [102, 66, 42]][(i * 2 + j + 30) % 3]);
  const m = new THREE.Mesh(k.geometry(), solid); m.receiveShadow = true; scene.add(m);
}

// --- The chart itself ---
let texture = null;
const paper = new THREE.Mesh(new THREE.PlaneGeometry(SIDE, SIDE, GRID, GRID).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial());
const EVERY_CELL = paper.geometry.index, TILE = 10; // TILE divides GRID
paper.castShadow = paper.receiveShadow = true; scene.add(paper);
{ const edge = new THREE.Mesh(new THREE.BoxGeometry(SIDE + 0.5, 0.5, SIDE + 0.5), new THREE.MeshLambertMaterial({ color: 0xcdb487 })); edge.position.y = -0.32; edge.castShadow = true; scene.add(edge); }
const rise = h => h > 0.18 ? 0.12 + (h - 0.18) * RELIEF : 0;
/** Height of the relief at a place in the world. */
const heightAt = (x, y) => rise(sampleHf(clamp(x, 1, WORLD - 2), clamp(y, 1, WORLD - 2)));
function layPaper() {
  const chart = freshChart();
  if (!chart) return;
  if (!texture) { texture = new THREE.CanvasTexture(chart.picture); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 8; paper.material.map = texture; }
  texture.needsUpdate = true;
  const pos = paper.geometry.attributes.position, { seen, size } = chart;
  for (let j = 0, i = 0; j <= GRID; j++) for (let k = 0; k <= GRID; k++, i++) {
    const u = k / GRID, v = j / GRID, known = seen[(Math.min(size - 1, Math.floor(v * size)) * size + Math.min(size - 1, Math.floor(u * size))) * 4 + 3] / 255;
    pos.setY(i, known > 0.02 ? heightAt(u * WORLD, v * WORLD) * known : 0);
  }
  pos.needsUpdate = true; paper.geometry.setIndex(EVERY_CELL); paper.geometry.computeVertexNormals(); paper.geometry.setIndex(flatten(pos));
}
/** The triangles of the relief, with every tile of the paper that is quite flat, which most are, laid as just two of them. */
function flatten(pos) {
  const index = [], row = GRID + 1, flat = (x, z) => { for (let j = z; j <= z + TILE; j++) for (let k = x; k <= x + TILE; k++) if (pos.getY(j * row + k)) return false; return true; };
  const quad = (x, z, n) => { const a = z * row + x, b = a + n * row; index.push(a, b, a + n, b, b + n, a + n); };
  for (let z = 0; z < GRID; z += TILE) for (let x = 0; x < GRID; x += TILE) if (flat(x, z)) quad(x, z, TILE); else for (let j = 0; j < TILE; j++) for (let k = 0; k < TILE; k++) quad(x + k, z + j, 1);
  return index;
}

// --- What stands on it ---
// Buildings of a port's model: [type, x, y, prosperity it appears at]
const MODEL = [['home', -13, -9, 66], ['home', 5, -10, 52], ['church', -4, -8, 44], ['home', 14, -7, 76], ['home', -19, -3, 82], ['home', -9, -3, 22], ['hall', 7, -3, 66],
  ['home', 18, -1, 88], ['home', 0, 1, 0], ['home', -15, 3, 34], ['home', 9, 4, 12], ['warehouse', -5, 6, 30], ['lighthouse', 19, 7, 54], ['fort', -25, 5, 84]];
let towns = null, townKey = '';
const at = (x, y) => [x * K - SIDE / 2, y * K - SIDE / 2];
function layTowns() {
  const key = ports.map(p => p.charted ? `${p.pirate ? 'x' : Math.round(p.town.dev / 3)}${p.visited ? 'v' : ''}${p.town.works ?? ''}${p.town.seat ? 'g' : ''}${p.town.rule ? 'G' : ''}${p.town.raid > 0.7 ? 'r' : ''}` : '').join();
  if (key === townKey) return;
  townKey = key;
  if (towns) { scene.remove(towns); towns.geometry.dispose(); }
  const b = new Batch(40000);
  for (const p of ports) {
    if (!p.charted) continue;
    const [x, y] = at(p.x, p.y), z = heightAt(p.x, p.y) + 0.05, { dev, raid } = p.town;
    if (p.pirate) { for (const [dx, a] of [[-0.8, 0.4], [0.9, -0.5]]) b.add(shape('shed', 0, 0, true, '', 0), x + dx, y, z, { a, scale: 0.1 }); b.box(x, y - 0.8, z, 0.12, 0.12, 3, 0, [40, 30, 28]); b.box(x + 0.65, y - 0.8, z + 2, 1.3, 0.08, 0.9, 0, [40, 32, 32]); continue; }
    const wide = 1 + dev * 0.018; // the ground the town stands on
    b.face(Array.from({ length: 14 }, (_, i) => [x + Math.cos(i / 14 * TAU) * wide * 1.35, y + 0.1 + Math.sin(i / 14 * TAU) * wide * 0.72, z + 0.02]), [0, 0, 1], linear([214, 186, 136]));
    MODEL.forEach(([type, dx, dy, from], i) => { if (dev >= from) b.add(shape(type, i % 4, type === 'home' ? (dev - from > 40 ? 2 : 1) : p.size - 1, false, raid > 0.7 && i % 3 === 0 ? 'burnt' : '', 0), x + dx * 0.135, y + dy * 0.135, z, { a: type === 'fort' ? 0.4 : (i % 3 - 1) * 0.35, scale: type === 'fort' ? 0.052 : type === 'home' ? 0.115 : 0.095 }); });
    (p.town.works ?? []).forEach((type, i) => b.add(shape(type, 0, 0, false, '', 0), x - 2.6 + i * 1.8, y + 2, z, { scale: 0.075 }));
    if (p.town.seat) b.add(shape('residence', p.town.rule ? 1 : 0, 0, false, '', 0), x + 3.1, y - 1.3, z, { scale: 0.1 });
    if (p.visited) { b.box(x + 0.2, y - 1.6, z, 0.1, 0.1, 3.6, 0, [92, 60, 38]); b.box(x + 0.85, y - 1.6, z + 2.7, 1.3, 0.07, 0.85, 0, p.town.rule ? [232, 190, 98] : [196, 58, 42]); }
  }
  towns = new THREE.Mesh(b.geometry(), solid); towns.castShadow = towns.receiveShadow = true; scene.add(towns);
}
const token = new THREE.Mesh(shapeGeometry('player', 0, 2), solid); token.castShadow = true; scene.add(token);

// --- Lying beside it ---
const props = new THREE.Group(); scene.add(props);
const round = picture((c, n) => {
  const r = n * 0.33; c.fillStyle = '#efe0ba'; c.fillRect(0, 0, n, n); c.translate(n / 2, n / 2);
  c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, n * 0.46, 0, TAU); c.stroke(); c.lineWidth = 2; for (let i = 0; i < 64; i++) { const a = i / 64 * TAU, k = i % 8 ? 0.44 : 0.42; c.beginPath(); c.moveTo(Math.cos(a) * n * k, Math.sin(a) * n * k); c.lineTo(Math.cos(a) * n * 0.46, Math.sin(a) * n * 0.46); c.stroke(); }
  for (const odd of [1, 0]) for (let i = odd; i < 8; i += 2) { c.save(); c.rotate(i / 8 * TAU - Math.PI / 2); const l = odd ? r * 0.66 : r, w = l * 0.19; for (const [s, col] of [[-1, INK], [1, '#c4a46c']]) { c.fillStyle = col; c.beginPath(); c.moveTo(l, 0); c.lineTo(l * 0.16, w * s); c.lineTo(0, 0); c.fill(); } c.strokeStyle = INK; c.beginPath(); c.moveTo(l, 0); c.lineTo(l * 0.16, -w); c.lineTo(0, 0); c.lineTo(l * 0.16, w); c.closePath(); c.stroke(); c.restore(); }
  c.fillStyle = INK; c.font = 'bold 44px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (const [s, x, y] of [['N', 0, -1], ['E', 1, 0], ['S', 0, 1], ['W', -1, 0]]) c.fillText(s, x * n * 0.375, y * n * 0.375);
});
const compass = new THREE.Group();
{
  const k = new Kit(3000); k.tube(0, -0.6, 0, 9.6, 1.9, BRASS, { n: 40, top: 0.96 }); k.tube(0, 1.3, 0, 9.2, 0.1, [120, 86, 44], { n: 40 });
  const face = new THREE.Mesh(new THREE.CircleGeometry(8.5, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: round })), rim = new THREE.Mesh(new THREE.TorusGeometry(8.9, 0.5, 8, 48).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0xd6a84e })); face.position.y = 1.43; rim.position.y = 1.5;
  compass.add(new THREE.Mesh(k.geometry(), solid), face, rim);
}
const card = new THREE.Mesh(new THREE.BoxGeometry(31, 0.25, 18), [0, 1, 2, 3, 4, 5].map(i => new THREE.MeshLambertMaterial(i === 2 ? { map: picture((c, n) => {
  c.scale(n / 310, n / 180); c.fillStyle = '#f2e2bc'; c.fillRect(0, 0, 310, 180); c.strokeStyle = '#5a3d20'; c.lineWidth = 2; c.strokeRect(6, 6, 298, 168); c.lineWidth = 1; c.strokeRect(11, 11, 288, 158);
  c.fillStyle = INK; c.textAlign = 'center'; c.font = 'italic bold 23px Georgia'; c.fillText('Chart of the Archipelago', 155, 42); c.font = '17px Georgia'; c.textAlign = 'left';
  drawTrend(c, 30, 72, 1, 1.5); drawTrend(c, 122, 72, -1, 1.5); drawFlame(c, 226, 79, 1.5); c.fillStyle = INK; c.fillText('growing', 43, 78); c.fillText('shrinking', 135, 78); c.fillText('raided', 239, 78);
  c.strokeStyle = 'rgb(122, 52, 30)'; c.lineWidth = 3.4; c.lineCap = 'round'; c.setLineDash([0.5, 8]); c.beginPath(); c.moveTo(24, 106); c.lineTo(72, 106); c.stroke(); c.setLineDash([]); c.fillText('merchants', 82, 112); drawSeal(c, 190, 106, 9); c.fillStyle = INK; c.fillText('your quests', 205, 112);
  c.font = 'italic 17px Georgia'; c.textAlign = 'center'; c.fillText('Press M or Esc to fold the chart', 155, 150);
}) } : { color: 0xcdb487 })));
const things = new THREE.Group(), flame = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd98a }));
{
  const k = new Kit(6000);
  k.tube(0, -0.6, 0, 4.4, 0.7, BRASS, { n: 20 }); k.tube(0, 0.1, 0, 1.7, 1.5, BRASS, { n: 12 }); k.tube(0, 0.9, 0, 1.25, 7, [246, 236, 208], { n: 12 }); k.tube(0, 7.9, 0, 0.12, 0.6, [50, 40, 36]);
  // A spyglass and a pair of dividers
  k.tube(-6, 0.9, 25, 1.7, 9, BRASS, { rz: -Math.PI / 2, ry: 0.5, n: 14 }); k.tube(1.6, 0.9, 20.8, 1.35, 8, OAK, { rz: -Math.PI / 2, ry: 0.5, n: 14 }); k.tube(8.4, 0.9, 17.1, 1.6, 1.2, BRASS, { rz: -Math.PI / 2, ry: 0.5, n: 14 });
  k.beam([-7, -0.2, 45], [2, 0.6, 37], 0.45, IRON); k.beam([-1, -0.2, 47], [2, 0.6, 37], 0.45, IRON); k.ball(2, 0.6, 37, 0.9, 0.5, 0.9, BRASS);
  for (let i = 0; i < 5; i++) k.tube(6 + (i % 3) * 2.3 + (i > 2) * 0.8, -0.6 + (i > 2) * 0.35, 5 + (i > 2) * 1.2 + i * 0.3, 1.2, 0.35, [232, 188, 84], { n: 14 });
  const m = new THREE.Mesh(k.geometry(), solid); flame.scale.set(0.6, 1.4, 0.6); flame.position.y = 9.3; things.add(m, flame);
}
{ // Lead weights hold the corners down
  const k = new Kit(1200); for (const x of [-1, 1]) for (const z of [-1, 1]) if (x < 0 || z < 0) { k.tube(x * 48.6, 0, z * 48.6, 1.9, 1.1, BRASS, { n: 14 }); k.ball(x * 48.6, 1.3, z * 48.6, 0.7, 0.7, 0.7, PALE); }
  const m = new THREE.Mesh(k.geometry(), solid); m.castShadow = true; props.add(m);
}
props.add(compass, card, things); props.traverse(m => { if (m.isMesh && m !== flame) m.castShadow = m.receiveShadow = true; });

// --- Written over it ---
function drawTrend(c, x, y, way, s = 1) {
  c.fillStyle = way > 0 ? '#3d7a34' : '#a8321f'; c.strokeStyle = PAPER; c.lineWidth = 2;
  c.beginPath(); c.moveTo(x, y - 5 * way * s); c.lineTo(x + 4.5 * s, y + 3 * way * s); c.lineTo(x - 4.5 * s, y + 3 * way * s); c.closePath(); c.stroke(); c.fill();
}
function drawFlame(c, x, y, s = 1, lick = 0) {
  for (const [f, col] of [[1, '#c2401f'], [0.55, '#f2b04a']]) { const k = f * s; c.fillStyle = col; c.beginPath(); c.moveTo(x + lick * k, y - 12 * k); c.quadraticCurveTo(x + 6 * k, y - 4 * k, x + 3 * k, y); c.lineTo(x - 3 * k, y); c.quadraticCurveTo(x - 6 * k, y - 4 * k, x + lick * k, y - 12 * k); c.fill(); }
}
const v = new THREE.Vector3();
const screen = (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H]; };
/** Where a spot in the world lies on screen, `up` above the paper. */
const place = (x, y, up = 0) => { const [a, b] = at(x, y); return screen(a, up, b); };
const write = (text, x, y, col) => { ctx.strokeText(text, x, y); ctx.fillStyle = col; ctx.fillText(text, x, y); };
/** Dotted lanes between known ports, heavier where more merchants are sailing right now. */
function drawLanes() {
  const lanes = new Map();
  for (const s of ships) {
    if (s.kind !== 'trader' || s.dead || s.state !== 'sailing' || !ports[s.port]?.charted || !ports[s.dest]?.charted) continue;
    const key = Math.min(s.port, s.dest) * 100 + Math.max(s.port, s.dest), lane = lanes.get(key);
    if (lane) lane.n++; else lanes.set(key, { n: 1, a: s.port, b: s.dest });
  }
  ctx.save(); ctx.lineCap = ctx.lineJoin = 'round'; ctx.setLineDash([0.5, 5.5]); ctx.lineDashOffset = -state.time * 5;
  for (const { n, a, b } of lanes.values()) {
    ctx.strokeStyle = `rgba(122, 52, 30, ${Math.min(0.85, 0.4 + n * 0.12)})`; ctx.lineWidth = Math.min(3.6, 1.4 + n * 0.45);
    ctx.beginPath(); ctx.moveTo(...place(ports[a].dx, ports[a].dy)); for (const q of route(a, b)) ctx.lineTo(...place(q.x, q.y)); ctx.stroke();
  }
  ctx.restore();
}
function drawRings() {
  const range = spyRanges(), h = SIDE / 2 - 1.4;
  ctx.save(); ctx.beginPath(); for (const [x, z] of [[-h, -h], [h, -h], [h, h], [-h, h]]) ctx.lineTo(...screen(x, 0, z)); ctx.clip();
  ctx.font = 'italic 11px Georgia'; ctx.textAlign = 'left';
  for (const [r, text, col, line, dash] of [[range.island, 'Spyglass: islands', '#4a3219', 'rgba(78, 52, 24, 0.6)', [6, 5]], [range.ship, 'Spyglass: ships', '#1e5680', 'rgba(30, 86, 128, 0.75)', [4, 4]]]) {
    ctx.strokeStyle = line; ctx.lineWidth = 1.3; ctx.setLineDash(dash); ctx.beginPath(); for (let i = 0; i <= 60; i++) ctx.lineTo(...place(player.x + Math.cos(i / 60 * TAU) * r, player.y + Math.sin(i / 60 * TAU) * r)); ctx.stroke(); ctx.setLineDash([]);
    ctx.lineWidth = 3; ctx.strokeStyle = PAPER; const west = r === range.ship && player.x > 3500, low = r === range.ship && !west; ctx.textAlign = west ? 'right' : 'left'; write(text, ...place(player.x + r * (west ? -0.76 : 0.76), player.y + r * (low ? 0.9 : -0.72)), col);
  }
  ctx.restore();
}
/** Where to write beside an island: the northern point that stands tallest on screen, and the southern shore. */
const edges = new WeakMap();
function edge(p) {
  let e = edges.get(p);
  if (!e) {
    e = { top: [p.y, 0], south: p.y + 200 }; let best = 0;
    for (let y = p.y; y > p.y - 1100 && sampleHf(p.x, Math.max(1, y)) > 0.18; y -= 50) { const h = heightAt(p.x, y), up = (p.y - y) * K * 0.85 + h * 0.52; if (up > best) { best = up; e.top = [y, h]; } }
    while (e.south < p.y + 1100 && sampleHf(p.x, Math.min(WORLD - 2, e.south)) > 0.18) e.south += 50;
    edges.set(p, e);
  }
  return e;
}
function drawNames() {
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const p of ports) {
    if (!p.charted) continue;
    const base = heightAt(p.x, p.y), e = edge(p), [px, py] = place(p.x, e.south + 60), top = Math.min(place(p.x, e.top[0], e.top[1])[1], place(p.x, p.y - 200, base + (p.visited || p.pirate ? 3.8 : 1.6 + p.town.dev * 0.012))[1]);
    const left = place(0, p.y)[0] + 60, right = place(WORLD, p.y)[0] - 60, x = clamp(px, left, right); // names stay on the paper
    ctx.lineWidth = 3.4; ctx.strokeStyle = PAPER;
    ctx.font = `italic bold ${p.pirate ? 13 : 13 + p.size}px Georgia`; const name = p.town.rule ? `★ ${p.name}` : p.name; write(name, x, top - 5, p.pirate ? '#8c1a12' : p.town.rule ? '#7a4a08' : '#2d1c0d');
    const side = x + ctx.measureText(name).width / 2 + 9; ctx.font = '11px Georgia';
    if (p.pirate) { write('Pirate Cove', x, py + 10, '#8c1a12'); continue; }
    write(p.produces.map(g => GOODS[g].n).join(', '), x, py + 10, '#2d5a27');
    if (p.visited) { // three to a line, so that neighbours do not run into each other
      const wants = p.wants.map(g => GOODS[g].n);
      for (let i = 0; i < wants.length; i += 3) write(`${i ? '' : 'Wants: '}${wants.slice(i, i + 3).join(', ')}${i + 3 < wants.length ? ',' : ''}`, x, py + 22 + i * 4, '#8a2b1c');
    }
    const way = trend(p.town);
    if (way) drawTrend(ctx, side, top - 9, way);
    if (p.town.raid > 0.7) drawFlame(ctx, side + (way ? 12 : 0), top - 4, 1, Math.sin(state.time * 8 + p.x) * 1.2);
  }
}

let framed = '', beside = false, shaded = 0;
/** Stand the viewer so that the whole chart fits the window, leaning over the table a little. */
function frame() {
  if (framed === `${W}x${H}`) return;
  framed = `${W}x${H}`;
  cam.aspect = W / H; const lean = 0.52, up = Math.cos(lean), back = Math.sin(lean), fits = d => {
    cam.position.set(0, up * d, back * d + 1); cam.lookAt(0, 0, 1); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const [x0, y0] = screen(-51, 0, 51), [, y1] = screen(-51, 0, -51); return x0 > 8 && y0 < H - 8 && y1 > 16;
  };
  let d = 130; while (!fits(d) && d < 700) d += 3;
  // What lies beside the chart is centred between its edge and the edge of the window, at that depth of the table
  const side = z => W / 2 / (screen(1, 0, z)[0] - W / 2), lie = (thing, z, wide, sign) => { const gap = side(z + wide * 0.3) - 51; thing.position.set(sign * (51 + gap / 2), 0, z); thing.scale.setScalar(clamp((gap - 3) / wide, 0.3, 1.25)); return gap; };
  beside = lie(compass, 33, 21, -1) > 17; lie(things, -34, 24, -1); compass.visible = things.visible = beside;
  if (beside) { lie(card, 34, 32, 1); card.rotation.y = -0.05; } else { card.position.set(34.5, 0.2, 42); card.rotation.y = 0; card.scale.setScalar(0.9); }
  candle.position.set(things.position.x, 14, things.position.z);
}
export function drawTable() {
  layPaper(); layTowns(); frame();
  const t = performance.now() / 1000, [x, z] = at(player.x, player.y);
  token.geometry = shapeGeometry(state.ship === 'sloop' ? 'player' : state.ship, 0, 2);
  token.position.set(x, 0.12, z); token.rotation.set(0, -player.a, 0); token.scale.setScalar(0.19);

  flame.scale.y = 1.4 + Math.sin(t * 13) * 0.12; candle.visible = beside; candle.intensity = 900 * (0.93 + Math.sin(t * 11) * 0.04 + Math.sin(t * 17) * 0.03);
  if (t > shaded) { shaded = t + 0.4; lamp.shadow.needsUpdate = true; }
  const px = Math.min(devicePixelRatio || 1, 1.5);
  fit(Math.round(W * px), Math.round(H * px)); R.render(scene, cam); ctx.drawImage(R.domElement, 0, 0, W, H);
  ctx.save(); drawLanes(); drawRings(); drawNames(); drawQuestsOnChart((X, Y) => place(X, Y)); ctx.restore();
}
