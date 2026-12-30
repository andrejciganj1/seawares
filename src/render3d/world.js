// The game's world in 3D. There is one scene; the view from above, the spyglass and the harbour are only different cameras in it.
// The result is laid on the ordinary 2D canvas, so names, signs and instruments are drawn over it as before.
import * as THREE from '../../vendor/three/three.module.js';
import { TAU, HARBOUR_R, BALL_LIFE } from '../config.js';
import { clamp } from '../util.js';
import { h2 } from '../random.js';
import { ships, boats, balls, parts, crates, state, player, storms, shipLen } from '../state.js';
import { islands } from '../world/terrain.js';
import { ports } from '../world/ports.js';
import { afloat, netAt } from '../sim/fishing.js';
import { ctx, W, H, zoom, canvas } from '../render/canvas.js';
import { HAZE, mix } from '../render/style.js';
import { picture } from '../render/quality.js';
import { drawQuestsAtSea } from '../render/questMarks.js';
import { drawWeather, drawWind } from '../render/overlay.js';
import { R, fit, skyDome, cloudTexture } from './renderer.js';
import { FOLK } from '../render/figures.js';
import { shapeGeometry, walkerGeometry, speckGeometry } from './geometry.js';
import { makeWater } from './water.js';
import { tendDrift } from './drift.js';
import { Island, sites, groundAt, solid, along } from './land.js';
import { Puffs, Ribbons, Swarm, Crowd, Fleet } from './effects.js';

const scene = new THREE.Scene(), haze = new THREE.Color();
scene.fog = new THREE.Fog(0, 900, 2400);
const sun = new THREE.DirectionalLight(0xffffff, 3), sky = new THREE.HemisphereLight(new THREE.Color().setRGB(0.75, 0.84, 0.93, THREE.SRGBColorSpace), new THREE.Color().setRGB(0.67, 0.59, 0.46, THREE.SRGBColorSpace), 1.9);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.7; sun.shadow.radius = 2;
scene.add(sun, sun.target, sky);
const sea = makeWater(), puffs = new Puffs(), ribbons = new Ribbons();
const people = new Crowd(FOLK.map(walkerGeometry), 80), specks = new Crowd(FOLK.map(speckGeometry), 80, false), fleet = new Fleet(scene, solid);
const shot = new Swarm(new THREE.IcosahedronGeometry(1.9, 1), 120, [[30, 32, 36]]);
const chests = new Swarm(new THREE.BoxGeometry(9, 9, 9), 80, [[168, 116, 58], [255, 215, 106], [77, 85, 94]]);
const gulls = (() => { // two wings meeting at the body; flapping stretches them up and down
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([3, 0, 0, -2, 0, 0, -2, 1.6, 7, 3, 0, 0, -2, 1.6, -7, -2, 0, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  const s = new Swarm(g, 40, [[252, 250, 244]]); s.mesh.material.side = THREE.DoubleSide; s.mesh.castShadow = false; return s;
})();
scene.add(gulls.mesh, sea, puffs.points, ribbons.mesh, ...[...people.kinds, ...specks.kinds].map(k => k.mesh), shot.mesh, chests.mesh);

const dome = skyDome(); scene.add(dome);

// Storms are banks of dark cloud, looked down on from above and up at from the deck
const banks = [], bank = () => Array.from({ length: 9 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTexture, color: 0x3a4250, transparent: true, depthWrite: false, fog: false })); s.renderOrder = 6; scene.add(s); return s; });

// --- What is on the map
const built = new Map(); let sight = 1;
const tended = { x: 1e9, y: 0, reach: 0, sites: '', now: () => { let s = ''; for (const is of built.keys()) s += sites(portOn(is)); return s; } };
const onIsland = new Map(), portOn = is => { if (!onIsland.size) for (const p of ports) onIsland.set(p.island, p); return onIsland.get(is); };
/** How large one world px at a place looks to the viewer, in screen px. */
const magnified = (x, y, z = 0) => sight / Math.max(1, Math.hypot(cam.position.x - x, cam.position.y - z, cam.position.z - y));
/** How much detail shows at a size, with some slack so that it does not flicker between two. */
const grade = (size, was, some, full) => Math.min(picture().detail, size > full * (was > 1 ? 0.88 : 1) ? 2 : size > some * (was > 0 ? 0.88 : 1) ? 1 : 0);
function tendTowns(all) {
  for (const i of built.values()) if (i.group.visible && i.town) i.town.update(state.time, grade(magnified(i.town.p.x, i.town.p.y), i.town.detail, 1, 2.3), all);
}
function tendLand(x, y, reach, all) {
  let fresh = 0;
  if (Math.abs(x - tended.x) < 30 && Math.abs(y - tended.y) < 30 && reach === tended.reach && tended.sites === tended.now()) return tendTowns(all);
  const near = islands.map(is => [Math.hypot(is.x - x, is.y - y) - is.r * 1.3, is]).sort((a, b) => a[0] - b[0]);
  for (const [gap, is] of near) {
    let have = built.get(is);
    const port = portOn(is);
    if (have && have.sites !== sites(port)) { scene.remove(have.group); have.dispose(); built.delete(is); have = null; }
    if (gap > reach + 1200) { if (have) { scene.remove(have.group); have.dispose(); built.delete(is); } continue; }
    if (!have && (gap < 600 || !fresh) && gap < reach + 400) { const made = new Island(is, port); built.set(is, made); scene.add(made.group); fresh++; }
    const i = built.get(is);
    if (i) i.group.visible = gap < reach;
  }
  if (!fresh) Object.assign(tended, { x, y, reach, sites: tended.now() }); // look again next frame while islands are still going up
  tendTowns(all);
}
const frustum = new THREE.Frustum(), clip = new THREE.Matrix4(), bubble = new THREE.Sphere();
/** Is something of radius `r` in the picture, or near enough for its shadow to be? */
const inSight = (x, y, r) => { bubble.center.set(x, 10, y); bubble.radius = r + 40; return frustum.intersectsSphere(bubble); };
const SHIP_SCALE = 1.2;
const looksLike = s => s.kind === 'player' && state.ship !== 'sloop' ? state.ship : s.kind;
function drawFleet(list, x, y, reach) {
  const t = state.time, rough = 1 + state.playerStorm * 3;
  for (const s of list) {
    if (Math.hypot(s.x - x, s.y - y) > reach || !inSight(s.x, s.y, 90)) continue; // 90 takes in the wake
    const sails = s.sails ?? (s.sailNow > 0.7 ? 2 : s.sailNow > 0.25 ? 1 : 0), ph = (s.id ?? s.hp ?? 0) * 0.7 + (s.kind?.length ?? 0);
    const lean = sails * 0.035 * Math.sin(state.windA - s.a);
    fleet.add(shapeGeometry(looksLike(s), 0, sails, false, '', grade(magnified(s.x, s.y), 0, 0.8, 1.5)), s.x, s.y, -0.8 + Math.sin(t * 1.4 + ph) * 0.35 * rough, s.a, SHIP_SCALE, lean + Math.sin(t * 1.1 + ph) * 0.02 * rough, Math.sin(t * 0.9 + ph) * 0.012 * rough);
    const w = s.wake;
    if (w?.length >= 4) for (let i = 2; i < w.length; i += 2) { const f = i / w.length, g = (i - 2) / w.length; ribbons.strip(w[i - 2], w[i - 1], 1.5 + 4.5 * (1 - g), 0.3 * g, w[i], w[i + 1], 1.5 + 4.5 * (1 - f), 0.3 * f); }
  }
  for (const b of boats) {
    if (!afloat(b) || Math.hypot(b.x - x, b.y - y) > reach || !inSight(b.x, b.y, 40)) continue;
    const moving = b.state === 'out' || b.state === 'home';
    fleet.add(shapeGeometry('fisher', b.v, moving ? 1 : 0, false, '', grade(magnified(b.x, b.y), 0, 1.2, 2.2)), b.x, b.y, -0.3 + Math.sin(t * 1.8 + b.i) * 0.3, b.a, 1.2, Math.sin(t * 1.5 + b.i) * 0.05, 0);
    if (moving) for (const k of [-1, 1]) ribbons.strip(b.x + Math.cos(b.a) * 5, b.y + Math.sin(b.a) * 5, 0.4, 0.35, b.x + Math.cos(b.a + 2.75 * k) * 16, b.y + Math.sin(b.a + 2.75 * k) * 16, 1, 0);
    else if (b.state === 'fish') { const n = netAt(b); for (let i = 0; i < 9; i++) { const a = n.turn + i / 9 * TAU; puffs.add(n.x + Math.cos(a) * n.r, n.y + Math.sin(a) * n.r, 0.6, 2.4, 244, 224, 178, 1); } }
  }
}
/** Chimneys, burning ruins and townsfolk. */
function drawLife(x, y, reach) {
  const t = state.time, wx = Math.cos(state.windA), wy = Math.sin(state.windA);
  const plume = (px, py, z, n, tall, drift, size, dark, strength, seed) => {
    for (let k = 0; k < n; k++) { const f = (t * (dark ? 0.09 : 0.14) + k / n + seed) % 1, v = dark ? 46 + f * 70 : 250; puffs.add(px + wx * f * drift + Math.sin(f * 7 + seed * 9) * 2, py + wy * f * drift, z + f * tall, size * (0.35 + f), v, dark ? v - 4 : 244, dark ? v - 4 : 230, strength * (1 - f) * Math.min(1, f * 8)); }
  };
  const fire = (px, py, z, seed, big) => { for (let k = 0; k < 7; k++) { const f = (t * 1.1 + k / 7 + seed) % 1; puffs.add(px + Math.sin(k * 2.4 + seed * 7) * 3, py + Math.cos(k * 1.9) * 2.4, z + f * 11 * big, 9 * big * (1.1 - f), 255, 210 - f * 150, 90 - f * 60, 0.85 * (1 - f * 0.7)); } };
  for (const [is, { town }] of built) {
    if (Math.hypot(is.x - x, is.y - y) > reach + is.r) continue;
    if (state.playerStorm < 0.35) for (const g of is.gulls) { const a = g.a + t * g.sp; gulls.add(is.x + Math.cos(a) * g.r, is.y + Math.sin(a) * g.r, 82 + g.ph % 3 * 9, 1, 0, a + (g.sp > 0 ? 1 : -1) * Math.PI / 2, 0.6 + Math.sin(t * 7 + g.ph) * 2); }
    if (!town) continue;
    const p = town.p, { dev, raid } = p.town, close = Math.hypot(p.x - x, p.y - y) < 1000;
    if (p.pirate) fire(p.x, p.y, 25, 0.3, 0.6);
    if (!town.looks) continue;
    p.plan.lots.forEach((lot, i) => {
      const look = town.looks[i];
      if (!look) return;
      const seed = h2(Math.round(lot.x), 3), burnt = look.endsWith('burnt');
      if (burnt && raid > 0.4 && seed < 0.16) { plume(lot.x, lot.y, groundAt(lot.x, lot.y) + 4, 12, 90, 60, 40, true, 0.5, seed); if (raid > 1.2) fire(lot.x, lot.y, groundAt(lot.x, lot.y) + 2, seed, 0.8); }
      else if (close && look.startsWith('home') && !look.endsWith('shut') && lot.smoke && dev > lot.at + 14) plume(lot.x, lot.y, groundAt(lot.x, lot.y) + 14, 5, 22, 16, 8, false, 0.4, seed);
    });
    for (const { lot, until } of town.blazes) { const k = clamp((until - t) / 12, 0.2, 1), z = groundAt(lot.x, lot.y), seed = h2(Math.round(lot.x), 8); fire(lot.x, lot.y, z + 2, seed, 1.3 * k); plume(lot.x, lot.y, z + 8, 12, 110, 70, 48, true, 0.6 * k, seed); }
    if (!close) continue;
    const folk = dev * (raid > 1.2 ? 0.3 : clamp(p.town.trade / 14, 0.35, 2.4)), roads = p.plan.roads, crowd = magnified(p.x, p.y) > 2.2 ? people : specks;
    for (let k = 0; k < folk; k++) {
      const r = roads[Math.floor(h2(k, 3) * roads.length)], n = town.reach(r, dev);
      if (n < 3) continue;
      const u = h2(k, 91) * n * 2 + t * (0.35 + h2(k, 17) * 0.4), [px, py, way] = along(r, n, u), off = (0.12 + h2(k, 5) * 0.28) * r.w, wx = px - Math.sin(way) * off, wy = py + Math.cos(way) * off; // keeping to the right
      if (inSight(wx, wy, 2)) crowd.add(k, wx, wy, groundAt(wx, wy) + 1.3, way, u * 15, 0.92 + h2(k, 23) * 0.16);
    }
  }
  const mine = ports[state.nearPort];
  if (mine) for (let i = 0; i < 44; i++) { const a = i / 44 * TAU, b = a + 0.065; ribbons.strip(mine.dx + Math.cos(a) * HARBOUR_R, mine.dy + Math.sin(a) * HARBOUR_R, 1, 0.26, mine.dx + Math.cos(b) * HARBOUR_R, mine.dy + Math.sin(b) * HARBOUR_R, 1, 0.26); }
  for (const b of balls) shot.add(b.x, b.y, 3 + Math.sin(clamp(b.life / BALL_LIFE, 0, 1) * Math.PI) * 9, 1, 0);
  for (const q of parts) { const f = q.life / q.max, [r, g, b] = q.col.split(','); puffs.add(q.x, q.y, 5 + (1 - f) * 10, q.r * 2.6 * (1.7 - f), +r, +g, +b, f * 0.85); }
  for (const c of crates) chests.add(c.x, c.y, Math.sin(t * 2 + c.x) * 0.8, 1, c.good === -1 ? 1 : c.good === -2 ? 2 : 0);
}
function drawStorms(x, y, above) {
  storms.forEach((s, i) => (banks[i] ??= bank()).forEach((m, k) => {
    const a = s.phase + k * 0.698 + state.time * 0.06, far = k ? s.r * (k % 2 ? 0.42 : 0.74) : 0;
    m.visible = Math.hypot(s.x - x, s.y - y) < 4800;
    m.position.set(s.x + Math.cos(a) * far, above ? 95 + k * 2 : 230 + (k % 3) * 60, s.y + Math.sin(a) * far); m.scale.set(s.r * 1.15, s.r * (above ? 1.15 : 0.5), 1);
    m.material.opacity = above ? 0.3 : 0.62; m.material.color.setRGB(0.05 + s.flash * 0.6, 0.06 + s.flash * 0.62, 0.09 + s.flash * 0.66);
  }));
}

// --- Cameras
const cam = new THREE.PerspectiveCamera(), MOVERS = [puffs, ribbons, people, specks, fleet, shot, chests, gulls], aim = new THREE.Vector3();
function paint({ x, y, reach, list, light, focus, span, near, far, level, w, h, lens, px, night = 0, thorough = false }) {
  const cw = Math.round(w * px), ch = Math.round(h * px);
  const share = fit(cw, ch);
  sight = lens; frustum.setFromProjectionMatrix(clip.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  for (const k of MOVERS) k.begin();
  tendLand(x, y, reach, thorough); drawFleet(list, x, y, reach); drawLife(x, y, reach); drawStorms(x, y, !level);
  for (const k of MOVERS) k.end();
  const c = mix(HAZE, [104, 114, 124], night);
  haze.setRGB(c[0] / 255, c[1] / 255, c[2] / 255); // the sea and sky shaders work in display colours
  scene.fog.color.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace); scene.fog.near = near; scene.fog.far = far;
  const u = sea.material.uniforms;
  u.time.value = state.time; u.storm.value = state.playerStorm; const run = tendDrift(); u.drift.value.set(run.x, run.y); u.from.value.set(Math.cos(run.from), Math.sin(run.from)); u.to.value.set(Math.cos(run.to), Math.sin(run.to)); u.blend.value = run.blend; u.haze.value.copy(haze); u.near.value = near; u.far.value = far;
  sea.position.set(x, 0, y);
  dome.visible = level; dome.material.uniforms.time.value = state.time; dome.material.uniforms.gloom.value = night;
  R.setClearColor(scene.fog.color);
  sun.color.setRGB(1, 0.89 + night * 0.08, 0.71 + night * 0.24, THREE.SRGBColorSpace); sun.intensity = 3 - night * 1.5; sky.intensity = (level ? 2.5 : 1.9) - night * 0.4;
  // Shadows are drawn afresh every other frame, which nobody can tell, unless the view has jumped. Weaker machines keep them longer
  const jumped = Math.hypot(focus[0] - shade.x, focus[1] - shade.y) > 12 || shade.span !== span || shade.light !== light[0] || shade.size !== picture().shadow;
  if (jumped || ++shade.age >= picture().every) { castShadows(focus, span, light); Object.assign(shade, { x: focus[0], y: focus[1], span, light: light[0], size: picture().shadow, age: 0 }); }
  puffs.material.uniforms.lens.value = lens * px * share;
  R.render(scene, cam);
}
const shade = { x: 1e9, y: 0, span: 0, light: 0, size: 2048, age: 0 };
sun.shadow.autoUpdate = false;
function castShadows(focus, span, light) {
  const size = picture().shadow;
  sun.castShadow = size > 0;
  if (!size) return;
  if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
  sun.shadow.needsUpdate = true;
  // Move the shadows in whole texels, or their edges crawl as the ship sails
  const texel = span * 2 / size, fx = Math.round(focus[0] / texel) * texel, fy = Math.round(focus[1] / texel) * texel, s = sun.shadow.camera;
  sun.target.position.set(fx, 0, fy); sun.position.set(fx + light[0] * 900, light[2] * 900, fy + light[1] * 900);
  if (s.right !== span) { s.left = s.bottom = -span; s.right = s.top = span; s.near = 50; s.far = 1900; s.updateProjectionMatrix(); }
}
const SUN = [-0.56, 0.36, 0.75];

// The view while sailing. Dragging turns it and the wheel moves it closer; both are kept until C puts it back.
export const look = { yaw: 0, pitch: 0.92, near: 0.8 };
const FOV = 0.58;
export function resetLook() { Object.assign(look, { yaw: 0, pitch: 0.92, near: 0.8 }); }
{
  let from = null;
  canvas.addEventListener('pointerdown', e => { if (!state.spyglass && !state.showMap) { from = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); } });
  canvas.addEventListener('pointermove', e => { if (!from) return; look.yaw = (look.yaw - (e.clientX - from[0]) * 0.005) % TAU; look.pitch = clamp(look.pitch + (e.clientY - from[1]) * 0.004, 0.34, 1.45); from = [e.clientX, e.clientY]; });
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, () => { from = null; });
  canvas.addEventListener('wheel', e => { look.near = clamp(look.near * Math.exp(clamp(e.deltaY, -60, 60) * 0.0022), 0.32, 1.35); }, { passive: true });
  addEventListener('keydown', e => { if (e.key.toLowerCase() === 'c' && !e.ctrlKey && !e.metaKey) resetLook(); });
}
const density = () => Math.min(devicePixelRatio || 1, 1.5);

function sea3d() {
  const tall = H / zoom * look.near, d = tall / 2 / Math.tan(FOV / 2), cp = Math.cos(look.pitch), sp = Math.sin(look.pitch);
  aim.set(player.x, 6, player.y);
  cam.position.set(player.x + Math.sin(look.yaw) * cp * d, 6 + sp * d, player.y + Math.cos(look.yaw) * cp * d);
  cam.fov = FOV * 180 / Math.PI; cam.aspect = W / H; cam.near = 20; cam.far = 7000; cam.up.set(0, 1, 0); cam.lookAt(aim); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const reach = clamp(d * 2.6, 1500, 2600), wide = Math.max(tall, tall * W / H * 0.62) * 1.25;
  paint({ x: player.x, y: player.y, reach, list: ships.filter(s => !s.dead), light: SUN, focus: [player.x, player.y - cp * tall * 0.2], span: Math.max(320, Math.round(wide / 40) * 40), near: d + reach * 0.45, far: d + reach, level: false, w: W, h: H, lens: H / 2 / Math.tan(FOV / 2), px: density(), night: state.playerStorm * 0.5 });
  ctx.drawImage(R.domElement, 0, 0, W, H);

  const v = new THREE.Vector3(), project = (x, y, z = 0) => { v.set(x, z, y).project(cam); return [(v.x + 1) / 2 * W, (1 - v.y) / 2 * H, v.z]; };
  const inView = ([x, y, z], m = 60) => z < 1 && x > -m && x < W + m && y > -m && y < H + m;
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  ports.forEach((p, i) => {
    if (Math.hypot(p.x - player.x, p.y - player.y) > reach) return;
    const a = Math.atan2(p.dy - p.y, p.dx - p.x), at = project(p.x - Math.cos(a) * 90, p.y - Math.sin(a) * 90, groundAt(p.x - Math.cos(a) * 90, p.y - Math.sin(a) * 90) + 48);
    if (!inView(at)) return;
    ctx.font = `italic bold ${Math.round(23 + p.town.dev * 0.07)}px Georgia`; ctx.lineWidth = 4.5; ctx.strokeStyle = 'rgba(40,24,12,0.8)'; ctx.fillStyle = i === state.nearPort ? '#ffdc86' : p.pirate ? '#ff9e88' : '#fff4d8';
    const name = p.town.rule ? `★ ${p.name}` : p.name; ctx.strokeText(name, at[0], at[1]); ctx.fillText(name, at[0], at[1]);
  });
  for (const s of ships) if (!s.dead && s.hp < s.maxHp) {
    const at = project(s.x, s.y, 34 + shipLen(s) * 0.4); if (!inView(at)) continue;
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(at[0] - 21, at[1] - 3, 42, 6);
    ctx.fillStyle = s.hp / s.maxHp > 0.4 ? '#6fd66f' : '#ff5a4a'; ctx.fillRect(at[0] - 21, at[1] - 3, 42 * Math.max(0, s.hp / s.maxHp), 6);
  }
  drawQuestsAtSea(t => Math.hypot(t.x - player.x, t.y - player.y) < reach, t => project(t.x, t.y, 6));
  drawWeather(); drawWind(state.windA + look.yaw);
}

/**
 * The world from eye level, drawn from `view` = { x, y, z, a, fov, range } into a w × h area with the horizon at hy.
 * `list` holds ships as { x, y, a, kind, sails, bob }. Returns the camera so callers can place labels in the scene.
 */
function vista3d(g, view, w, h, hy, list) {
  const f = w / 2 / Math.tan(view.fov / 2), ca = Math.cos(view.a), sa = Math.sin(view.a), n = 6, far = view.range * 2.2;
  cam.position.set(view.x, view.z, view.y); cam.up.set(0, 1, 0); cam.lookAt(view.x + ca, view.z, view.y + sa); cam.updateMatrixWorld();
  cam.projectionMatrix.makePerspective(-n * w / 2 / f, n * w / 2 / f, n * hy / f, -n * (h - hy) / f, n, far); cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  // In harbour the sun stands behind the viewer's shoulder, whichever way the port faces
  const light = view.lit ? [-ca * 0.5 + sa * 0.42, -sa * 0.5 - ca * 0.42, 0.76] : SUN, ahead = view.lit ? 330 : 520;
  const t = g.getTransform?.(), px = clamp(t ? Math.hypot(t.a, t.b) : 1, 1, 1.5);
  paint({ x: view.x, y: view.y, reach: view.range, list, light, focus: [view.x + ca * ahead, view.y + sa * ahead], span: view.lit ? 420 : 640, near: view.range * 0.35, far: view.range * 1.15, level: true, thorough: !!view.lit, w, h, lens: f, px, night: state.stormDark * 0.8 });
  g.drawImage(R.domElement, 0, 0, w, h);
  return { a: view.a, f, eye: [view.x, view.y, view.z], project(x, y, z) { const dx = x - view.x, dy = y - view.y, d = Math.max(4, dx * ca + dy * sa); return [w / 2 + (dy * ca - dx * sa) / d * f, hy + (view.z - z) / d * f, d]; } };
}
export { sea3d as sea, vista3d as vista };
export { drawRoom as room } from './rooms.js';
export { drawTable as chart } from './table.js';
export const inspect = () => ({ ...R.info.render, islands: built.size, geometries: R.info.memory.geometries });
