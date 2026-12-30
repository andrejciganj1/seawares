// The places a player steps into while in port: market, tavern and shipyard. Each is a small scene of its own that shows how
// things stand: goods piled by what the port has in stock, sailors for hire at the table, the player's own ship in the dock.
import * as THREE from '../../vendor/three/three.module.js';
import { state, player } from '../state.js';
import { clamp } from '../util.js';
import { h2 } from '../random.js';
import { ballCap, sellsShips } from '../economy.js';
import { offersAt } from '../sim/quests.js';
import { musicianAt } from '../sim/morale.js';
import { ports } from '../world/ports.js';
import { R, fit, skyDome } from './renderer.js';
import { makeWater } from './water.js';
import { solid } from './land.js';
import { shapeGeometry } from './geometry.js';
import { Puffs } from './effects.js';
import { Kit, people, WOOD, OAK, PALE, IRON, STONE, BRASS, LINEN } from './kit.js';

const mesh = (k, material = solid, cast = true) => { const m = new THREE.Mesh(k.geometry(), material); m.castShadow = cast; m.receiveShadow = cast; return m; };
const glowing = new THREE.MeshBasicMaterial({ vertexColors: true });
const FLAME = [255, 214, 120];

/** Fire and the light it throws. */
function fire(puffs, x, y, z, size, t, seed = 0) {
  for (let i = 0; i < 9; i++) { const f = (t * 0.9 + i / 9 + seed) % 1; puffs.add(x + Math.sin(i * 2.4 + t * 2) * 0.35 * size * (1 - f), z + Math.cos(i * 1.7) * 0.2 * size, y + f * 1.7 * size, size * (1.15 - f), 255, 205 - f * 140, 96 - f * 70, 0.8 * (1 - f)); }
}
const smoke = (puffs, x, y, z, t, tall, size, strength) => { for (let i = 0; i < 7; i++) { const f = (t * 0.12 + i / 7) % 1; puffs.add(x + Math.sin(f * 5) * 0.4 + f * tall * 0.3, z, y + f * tall, size * (0.4 + f), 232, 224, 210, strength * (1 - f) * Math.min(1, f * 6)); } };
const flicker = (t, k) => 0.88 + Math.sin(t * 11 + k) * 0.06 + Math.sin(t * 17.3 + k * 2) * 0.06;

// --- Under open sky ---
function outdoors(eye, look, fov) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(fov, 16 / 9, 0.5, 5000), dome = skyDome(), water = makeWater(true), puffs = new Puffs(500);
  cam.position.set(...eye); cam.lookAt(...look);
  const sun = new THREE.DirectionalLight(0xffe6bd, 3), sky = new THREE.HemisphereLight(0xbcd6ee, 0xb09a78, 2.1);
  sun.position.set(-26, 38, 24); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.06;
  Object.assign(sun.shadow.camera, { left: -30, right: 30, top: 28, bottom: -28, near: 5, far: 110 });
  water.position.set(0, -3, -3012.6); water.scale.setScalar(0.1); // starts at the quay, so that the dry dock stays dry
  const u = water.material.uniforms; u.haze.value.setRGB(0.89, 0.85, 0.77); u.near.value = 160; u.far.value = 1500; u.to.value.set(0.4, 0.9);
  scene.add(sun, sky, dome, water, puffs.points);
  const gulls = Array.from({ length: 5 }, () => { const k = new Kit(80); k.box(-0.7, 0, 0, 1.4, 0.06, 0.4, [250, 248, 240], 0, 0.3); k.box(0.7, 0, 0, 1.4, 0.06, 0.4, [250, 248, 240], 0, -0.3); const m = mesh(k, solid, false); scene.add(m); return m; });
  const tick = (t, cove) => {
    dome.material.uniforms.time.value = t; u.time.value = t; u.drift.value.set(0, t * 1.2);
    dome.material.uniforms.gloom.value = cove ? 0.75 : state.stormDark * 0.8; sun.intensity = (cove ? 1.5 : 3) * (1 - state.stormDark * 0.5); sky.intensity = cove ? 1.35 : 2.1;
    gulls.forEach((g, i) => { const a = t * (0.16 + i * 0.02) + i * 2; g.position.set(Math.cos(a) * (18 + i * 7), 17 + i * 2.2, -46 + Math.sin(a) * 20); g.rotation.y = -a; g.scale.y = 0.4 + Math.sin(t * 7 + i * 2) * 1.6; });
  };
  return { scene, cam, puffs, tick, light: sun, rest: 0.5 };
}
/** The far side of the bay, and ships lying at anchor in it. */
function bay(k, cove, seed) {
  for (const [x, z, r, h] of [[-190, -330, 120, 26], [-60, -420, 90, 17], [150, -350, 130, 30], [260, -300, 80, 22]]) k.ball(x, -4, z, r, h, 50, cove ? [84, 92, 82] : [126, 156, 92]);
  if (!cove) for (let i = 0; i < 16; i++) { const x = (i < 8 ? -150 : 90) + (i % 8) * 13; k.model(['home', i % 4, i % 3, false, '', 1], x, i < 8 ? 5 + (i * 7) % 9 : 7 + (i * 5) % 10, -292 + (i * 5) % 9, h2(i, seed), 0.9); }
}
const ship = (type, x, z, a, scale, sails = 0) => { const m = new THREE.Mesh(shapeGeometry(type, 0, sails), solid); m.position.set(x, -3.2, z); m.rotation.y = a; m.scale.setScalar(scale); m.castShadow = true; return m; };

// --- Market ---
// Where each good stands, in the order of GOODS, and how high the marker over it floats
const STANDS = [[-8.9, 2.9, 3.4], [-4.1, 2.4, 3.6], [8.9, 3, 3.6], [-9.2, -4.2, 5.9], [4.2, 2.4, 3.2], [-3, -5.2, 5.9], [3.2, -5.2, 5.9], [9.4, -4.2, 5.9], [-12.2, -0.4, 3.6], [12.2, -0.4, 4.2], [-0.2, 0.4, 3.9]];
const CLOTHS = [[150, 58, 52], [66, 106, 138], [214, 164, 72], [96, 126, 76], [122, 74, 120], [226, 206, 170]];
const STEEL = [122, 130, 144];
const GOODS_AT = [
  (k, n) => { for (let i = 0; i < n; i++) k.sack([-1.5, 0, 1.5, -0.8, 0.8, 0, -1.6, 1.6, 0][i], i > 6 ? 1.05 : 0, [1, 1.2, 1, -0.2, -0.2, 0.5, -1.2, -1.2, -1.2][i], [226, 188, 92], 1.05); },
  (k, n) => { for (let i = 0; i < n * 3; i++) k.box(-1 + (i % 4) * 0.68, 0.3 + (i >> 2) * 0.36, 0, 0.6, 0.32, 4.4, [206, 160, 98]); k.box(0, 0, -1.3, 3, 0.3, 0.3, OAK); k.box(0, 0, 1.3, 3, 0.3, 0.3, OAK); },
  (k, n) => { for (let i = 0; i < n; i++) { const x = [-1.5, 0, 1.5, -0.7, 0.8, 0, -1.6, 1.6, 0.1][i], z = [1, 1.3, 1, -0.4, -0.4, 0.4, -1.4, -1.4, -1.5][i], y = i === 5 ? 1.75 : 0; k.barrel(x, y, z, 0.95); k.ball(x, y + 1.72, z, 0.6, 0.3, 0.6, [250, 248, 244]); } },
  (k, n) => { for (let i = 0; i < n * 2; i++) k.tube(-2.1 + (i % 6) * 0.82, 1.98 + (i / 6 | 0) * 0.5, 0.2 + (i % 2) * 0.05, 0.31, 1.5, CLOTHS[(i * 5 + (i / 6 | 0)) % 6], { rx: Math.PI / 2, n: 8 }); k.box(1.2, 0.5, 1.52, 1.1, 1.15, 0.06, CLOTHS[0]); k.box(-1.2, 0.7, 1.52, 0.9, 0.95, 0.06, CLOTHS[1]); },
  (k, n) => { k.box(0, 0, 0, 3.6, 0.28, 2.8, OAK); for (let i = 0; i < n * 3; i++) { const l = i < 12 ? 0 : i < 21 ? 1 : 2, j = l === 0 ? i : l === 1 ? i - 12 : i - 21, c = 4 - l; k.box(-1.2 + l * 0.4 + (j % c) * 0.82, 0.28 + l * 0.38, -0.85 + (j / c | 0) * 0.88, 0.7, 0.36, 0.76, [104, 112, 128]); } },
  (k, n) => { for (let i = 0; i < n; i++) k.crate(-2.05 + (i % 5) * 1.02, 1.69 + (i / 5 | 0) * 0.82, 0.55, 0.82, (i % 3 - 1) * 0.12, [120, 148, 104]); for (let i = 0; i < 3; i++) k.basket(-1.6 + i * 1.6, 0, 2.3, [72, 98, 58], 0.9); },
  (k, n) => { for (let i = 0; i < n; i++) { const x = -2.1 + (i % 5) * 1.05, z = 0.2 + (i / 5 | 0) * 0.95, c = [[214, 84, 40], [232, 176, 52], [168, 60, 40], [196, 140, 60], [138, 122, 56]][i % 5]; k.tube(x, 1.69, z, 0.3, 0.24, [170, 118, 76], { top: 1.45 }); k.ball(x, 1.93, z, 0.4, 0.34, 0.4, c); } k.sack(1.8, 0, 2.3, [214, 84, 40]); k.sack(-1.9, 0, 2.3, [232, 176, 52]); },
  (k, n) => { for (let i = 0; i < 3; i++) { k.box(-1.7 + i * 1.7, 1.69, 0.65, 1.45, 0.16, 1.2, [98, 44, 72]); for (let j = 0; j < Math.max(0, Math.min(8, n * 2.6 - i * 8)); j++) k.ball(-2.15 + i * 1.7 + (j % 4) * 0.3, 1.95, 0.4 + (j >> 2) * 0.5, 0.13, 0.13, 0.13, [250, 246, 240]); } k.box(0, 2.0, -0.4, 1.2, 0.8, 0.7, [122, 64, 44]); k.box(0, 2.8, -0.4, 1.26, 0.12, 0.76, BRASS); },
  // Molasses: open tubs with a ladle. Rum: casks on their sides, stacked, with one tapped in front
  (k, n) => { for (let i = 0; i < Math.ceil(n * 0.7); i++) { const x = [-1.1, 0.6, -0.3, 1.5, -1.9, 0.3][i % 6], z = [1, 1.2, -0.4, -0.3, -0.5, -1.8][i % 6]; k.tube(x, 0, z, 0.72, 1.1, [120, 78, 50], { top: 1.12 }); k.tube(x, 0.98, z, 0.72, 0.16, [58, 30, 18]); } k.beam([-1, 1.1, 1], [-0.5, 2.1, 1.2], 0.09, PALE); },
  (k, n) => { for (let i = 0; i < n; i++) { const l = i < 4 ? 0 : i < 7 ? 1 : 2, j = l === 0 ? i : l === 1 ? i - 4 : i - 7; k.cask(-1.7 + l * 0.6 + j * 1.18, 0.62 + l * 1.02, 0, 0.58); } if (n) { k.barrel(-0.5, 0, 1.9, 0.75); k.mug(-0.5, 1.4, 1.9); k.bottle(0.7, 0, 1.8, [120, 54, 44]); } },
  // Tools: axes and hoes against a rack, hammers and saws on the bench, and an anvil beside it
  (k, n) => {
    k.table(0, 0, 0.6, 3.6, 1.3, 1.5); for (const x of [-1.8, 1.8]) k.box(x, 0, -0.7, 0.2, 3, 0.2, OAK); k.box(0, 2.5, -0.7, 3.8, 0.18, 0.18, OAK);
    for (let i = 0; i < Math.min(n, 6); i++) { const x = -1.45 + i * 0.58; k.beam([x, 0.1, -0.2], [x, 3, -0.6], 0.11, PALE); if (i % 2) { k.box(x, 2.86, -0.3, 0.42, 0.1, 0.5, STEEL, 0, 0, 0.5); } else { k.box(x + 0.2, 2.6, -0.56, 0.5, 0.46, 0.1, STEEL); k.box(x + 0.46, 2.52, -0.56, 0.08, 0.62, 0.08, [186, 194, 206]); } }
    for (let i = 0; i < n; i++) { const x = -1.5 + (i % 5) * 0.75, z = 0.35 + (i / 5 | 0) * 0.55; k.box(x, 1.5, z, 0.09, 0.08, 0.5, PALE, 0.3); k.box(x + 0.06, 1.5, z - 0.24, 0.34, 0.16, 0.16, STEEL, 0.3); }
    k.tube(2.4, 0, 0, 0.42, 0.8, OAK); k.box(2.4, 0.8, 0, 0.4, 0.3, 0.36, STEEL); k.box(2.4, 1.1, 0, 0.8, 0.26, 0.42, STEEL); k.tube(2.75, 1.23, 0, 0.14, 0.5, STEEL, { top: 0.2, rz: -Math.PI / 2 });
  },
];
const AWNINGS = [[[196, 66, 52], [244, 230, 200]], [[72, 118, 152], [244, 230, 200]], [[214, 162, 74], [244, 230, 200]], [[108, 138, 88], [244, 230, 200]]], DARK_AWNINGS = [[[74, 52, 56], [112, 78, 66]], [[58, 66, 72], [104, 92, 80]], [[110, 44, 42], [70, 50, 48]], [[66, 72, 56], [98, 86, 68]]];
const market = {
  key: p => [p.pirate, p.stock.map(s => Math.ceil(clamp(s / p.maxStock * 2.2, 0, 1) * 9)), Math.round(p.town.dev / 12)].join(),
  make() {
    const o = outdoors([0, 9.4, 18.5], [0, 1.6, -4.5], 43), arrow = new Kit(60);
    arrow.tube(0, 0, 0, 0.02, 0.8, [255, 212, 96], { top: 30, n: 4 }); const pointer = mesh(arrow, glowing, false); o.scene.add(pointer);
    const ships = [ship('trader', -25, -30, 0.25, 1.05), ship('merchantman', 27, -34, 2.7, 1.05), ship('brig', 5, -120, 0.4, 1.2, 2)]; o.scene.add(...ships);
    return { ...o, pointer, ships };
  },
  build(r, p) {
    const k = new Kit(90000), cove = p.pirate, stock = p.stock.map(s => Math.ceil(clamp(s / p.maxStock * 2.2, 0, 1) * 9)), awn = cove ? DARK_AWNINGS : AWNINGS;
    bay(k, cove, p.x | 0);
    k.paving(-30, -12, 30, 15, 0, 1.5, cove ? [158, 136, 106] : [214, 196, 162], 3, 1.5); k.box(0, -3.6, -12.5, 60, 3.8, 1.2, STONE);
    for (let i = -5; i <= 5; i++) k.tube(i * 5.2 + 1, 0, -11.6, 0.34, 0.95, OAK, { top: 1.15 });
    STANDS.forEach(([x, z], g) => {
      if ([3, 5, 6, 7].includes(g)) k.stall(x, z, x < -5 ? 0.24 : x > 5 ? -0.24 : 0, awn[[3, 5, 6, 7].indexOf(g)], s => { GOODS_AT[g](s, stock[g]); s.person(0.2, 0, -1, 0, { ...people[(g * 3 + 1) % 8], pose: 'work', apron: true }); });
      else k.at(x, 0, z, x < -5 ? 0.3 : x > 5 ? -0.3 : x * 0.05, s => GOODS_AT[g](s, stock[g]));
    });
    // Provisions, nearest the viewer
    k.table(0, 0, 5.4, 4, 1.7); for (let i = 0; i < 7; i++) k.ball(-1.5 + i % 4 * 0.5, 1.86 + (i > 3) * 0.24, 5.2 + (i % 2) * 0.35, 0.36, 0.2, 0.2, [206, 142, 74]); for (let i = 0; i < 5; i++) k.ball(0.65 + (i % 3) * 0.36, 1.88, 5.1 + (i > 2) * 0.4, 0.19, 0.19, 0.19, [186, 56, 44]); k.bottle(1.75, 1.7, 5.2);
    // Bunting from post to post
    const flags = cove ? [[60, 48, 50], [96, 40, 40]] : [[196, 66, 52], [232, 180, 84], [72, 118, 152], [244, 230, 200]];
    for (const [x0, x1, z, y] of [[-15, 0, -7.6, 8.4], [0, 15, -7.6, 8.4]]) for (let i = 0; i < 16; i++) { const f = i / 16, g = (i + 1) / 16, Y = a => y - Math.sin(a * Math.PI) * 1.5; k.beam([x0 + (x1 - x0) * f, Y(f), z], [x0 + (x1 - x0) * g, Y(g), z], 0.05, OAK); k.tube(x0 + (x1 - x0) * f, Y(f) - 0.85, z, 0.02, 0.8, flags[i % flags.length], { top: 18, n: 3, flat: 0.15 }); }
    for (const x of [-15, 0, 15]) k.box(x, 0, -7.7, 0.26, 8.6, 0.26, OAK);
    // Buildings at either side, and as many shoppers as the port is lively
    k.model([cove ? 'shed' : 'inn', 0, 1], -23, 0, -3, 1.2, 1.05); k.model([cove ? 'shed' : 'home', 1, 2], 22, 0, -4, -1.3, 1.2); k.model(['warehouse', 0, 0], 25, 0, 7, -1.5, 1);
    const crowd = cove ? 6 : 4 + Math.round(p.town.dev / 9), spots = [[-6.4, -0.8, 2.6], [5.8, -1.6, 2.7], [-0.9, -2.5, 3.1], [1.1, -2.6, 3.4], [-6.2, -2.4, 3], [7.2, 0.8, 1.8], [-11.4, 1.6, 2.6], [11.2, 1.7, -2.6], [-6.2, -9, 0.4], [6.6, -9.4, 2.9], [0.3, -9.6, 0], [-13.4, -7, 2], [13.6, -8.4, -1], [-7.3, -8.2, 3.4], [2.8, -1.9, 3.4]];
    for (let i = 0; i < Math.min(crowd, spots.length); i++) { const [x, z, a] = spots[i], w = people[(i * 5 + 2) % 8]; k.person(x, 0, z, a, cove ? { ...w, skirt: false, hat: i % 2 ? 'scarf' : 'tricorn' } : w, 0.96 + h2(i, 4) * 0.08); }
    k.crate(-14, 0, 6, 1.5, 0.3); k.crate(-14.2, 1.5, 6, 1.2, 0.7); k.barrel(14.3, 0, 7); k.barrel(15.8, 0, 6.2);
    return mesh(k);
  },
  tick(r, t, p) {
    r.ships.forEach((s, i) => { s.position.y = -3.4 + Math.sin(t * 0.9 + i) * 0.18; s.rotation.x = Math.sin(t * 0.7 + i * 2) * 0.02; });
    const [x, z, y] = STANDS[state.marketSel] ?? [0, 5.4, 3.2];
    r.pointer.position.set(x, y + Math.sin(t * 3) * 0.16, z); r.pointer.rotation.y = t * 1.4;
    r.tickSky(t, p.pirate);
  },
};

// --- Tavern ---
const SEATS = [[-2.3, 1.7, 2.4], [2.4, 1.5, -2.3], [-2.9, -0.2, 1.6], [2.9, -0.4, -1.6], [-1.2, -2.1, 0.4], [1.2, -2.1, -0.4], [0.05, -2.3, 0], [-3.4, -2.4, 0.9]];
const lookingForShip = p => state.musician ? null : musicianAt(ports.indexOf(p));
const INSTRUMENTS = {
  fiddle(k) { k.ball(0.32, 1.95, 0.95, 0.24, 0.36, 0.12, [176, 96, 46]); k.ball(0.32, 2.32, 0.95, 0.19, 0.24, 0.11, [176, 96, 46]); k.beam([0.32, 2.4, 0.97], [0.32, 3.15, 0.97], 0.08, OAK); k.beam([-0.4, 1.8, 1.12], [0.75, 2.3, 1.12], 0.05, PALE); },
  pipe(k) { k.beam([0, 2.88, 0.36], [0, 1.9, 1.05], 0.12, PALE); k.tube(0, 1.82, 1.08, 0.13, 0.1, BRASS); },
  drum(k) { k.tube(0, 1.45, 0.95, 0.5, 0.7, [150, 52, 42]); k.tube(0, 2.13, 0.95, 0.53, 0.09, [240, 228, 200]); k.tube(0, 1.42, 0.95, 0.53, 0.09, BRASS); for (const s of [-1, 1]) k.beam([s * 0.3, 2.1, 0.85], [s * 0.1, 2.5, 1.35], 0.06, PALE); },
};
const tavern = {
  key: p => [p.pirate, Math.min(8, Math.floor(p.crewAvail)), offersAt(ports.indexOf(p)).length, lookingForShip(p)?.id].join(),
  make() {
    const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(43, 16 / 9, 0.5, 120), puffs = new Puffs(400);
    cam.position.set(0, 6.4, 17); cam.lookAt(0, 3.9, -4); scene.background = new THREE.Color(0x120c08);
    const air = new THREE.HemisphereLight(0xffe8cc, 0x6a5240, 1.35), lamp = new THREE.SpotLight(0xffe0b4, 400, 60, 1.25, 0.8, 1.7), hearth = new THREE.PointLight(0xff9a50, 105, 26, 1.6), bar = new THREE.PointLight(0xffd8a4, 50, 16, 1.6), back = new THREE.PointLight(0xffd8a4, 55, 18, 1.6);
    lamp.position.set(0.6, 10.2, 3); lamp.target.position.set(0, 0, -1.4); lamp.castShadow = true; lamp.shadow.mapSize.set(1024, 1024); lamp.shadow.bias = -0.002; lamp.shadow.normalBias = 0.05;
    hearth.position.set(9.6, 2.4, -2.2); bar.position.set(-7.4, 6, 1); back.position.set(-2.4, 7.4, -7.5);
    scene.add(air, lamp, lamp.target, hearth, bar, back, puffs.points);
    // The two who raise their mugs, and the bard, move
    const extras = [people[6], people[3]].map((w, i) => { const k = new Kit(3000); k.person(0, 0, 0, 0, { ...w, pose: 'cheer' }); const m = mesh(k); m.position.set(i ? 1.7 : -1.5, 0, -3.7 - i * 0.3); m.rotation.y = i ? -0.3 : 0.3; scene.add(m); return m; });
    const k = new Kit(4000); k.person(0, 0.35, 0, 0, { coat: [84, 104, 72], legs: [78, 62, 50], hat: 'none', hair: [112, 74, 44], pose: 'sit' });
    k.ball(0.15, 1.95, 0.62, 0.5, 0.52, 0.2, [206, 142, 76]); k.tube(0.15, 1.95, 0.83, 0.15, 0.02, [60, 38, 26], { rx: Math.PI / 2 }); k.beam([0.5, 2.15, 0.65], [1.75, 2.75, 0.55], 0.13, OAK);
    const bard = mesh(k); bard.position.set(6.6, 0, -0.4); bard.rotation.y = -0.45; scene.add(bard);
    const notes = Array.from({ length: 3 }, () => { const n = new Kit(200); n.ball(0, 0, 0, 0.14, 0.11, 0.08, [255, 222, 130]); n.box(0.12, 0, 0, 0.04, 0.55, 0.04, [255, 222, 130]); n.box(0.22, 0.45, 0, 0.22, 0.08, 0.04, [255, 222, 130], 0, -0.5); const m = mesh(n, glowing, false); scene.add(m); return m; });
    return { scene, cam, puffs, light: lamp, rest: 0.09, hearth, lamp, bar, extras, bard, notes };
  },
  build(r, p) {
    const k = new Kit(80000), g = new Kit(2000), cove = p.pirate, plaster = cove ? [112, 92, 76] : [214, 186, 142];
    k.paving(-13, -11, 13, 13, 0, 1.3, [160, 110, 70], 9, 5);
    k.box(0, 0, -11.3, 27, 11.6, 0.6, plaster); for (const s of [-1, 1]) k.box(s * 13.3, 0, 0, 0.6, 11.6, 24, plaster);
    for (let i = -4; i <= 4; i++) k.box(i * 3.1, 0, -10.96, i % 2 ? 0.3 : 0.5, 11, 0.16, OAK); for (const y of [0, 3.6, 10.6]) k.box(0, y, -10.94, 26, 0.45, 0.18, OAK);
    k.box(0, 11.2, 0, 27, 0.3, 24, [92, 62, 42]); for (let i = 0; i < 5; i++) k.box(0, 10.4, -9.5 + i * 4.4, 26, 0.75, 0.6, OAK);
    for (const s of [-1, 1]) { k.box(s * 5.6, 0, -6.6, 0.75, 10.6, 0.75, OAK); k.beam([s * 5.6, 7.6, -6.6], [s * 3.6, 10.5, -6.6], 0.45, OAK); k.beam([s * 5.6, 7.6, -6.6], [s * 7.6, 10.5, -6.6], 0.45, OAK); }
    // The bar, its casks and bottles, and the bartender with a chart to sell
    k.box(-6.6, 0, 1.4, 1.9, 2.05, 9.4, WOOD); k.box(-6.5, 2.05, 1.4, 2.4, 0.2, 9.8, PALE); for (let i = 0; i < 8; i++) k.box(-5.6, 0.15, -2.6 + i * 1.18, 0.1, 1.75, 0.95, i % 2 ? OAK : WOOD);
    for (let i = 0; i < 6; i++) k.at(-11.9, 0, -3.2 + (i % 3) * 2.4, Math.PI / 2, s => s.cask(0, 1.2 + (i > 2) * 2.35, 0, 1.05));
    k.box(-12.4, 5.9, -0.6, 1.3, 0.16, 8.4, OAK); for (let i = 0; i < 9; i++) k.bottle(-12.2, 6.06, -4.2 + i * 0.9, [[62, 98, 66], [120, 54, 44], [92, 116, 122]][i % 3]);
    k.person(-9.2, 0, 1.3, 1.1, { coat: LINEN, legs: [70, 58, 50], hair: cove ? [44, 36, 34] : [206, 204, 198], beard: true, apron: !cove, hat: cove ? 'scarf' : 'none', hatCol: [122, 38, 36], pose: 'work' }, 1.12);
    k.box(-6.5, 2.26, 2.6, 1.5, 0.03, 2.1, [236, 218, 174], 0.12); k.tube(-6.6, 2.34, 3.65, 0.12, 1.5, [246, 230, 192], { rz: Math.PI / 2, n: 7 }); k.tube(-6.1, 2.34, 1.52, 0.12, 1.5, [246, 230, 192], { rz: Math.PI / 2, n: 7 });
    k.mug(-6.2, 2.25, 0.4); k.mug(-6.9, 2.25, -1.4); k.bottle(-6.8, 2.25, 4.8); k.bottle(-6.2, 2.25, 5.2, [120, 54, 44]); k.person(-4.6, 0, -1.5, -1.4, { ...people[5], pose: 'work' });
    for (const [x, z] of [[-4.5, 2.9], [-4.4, 5]]) { k.tube(x, 1.35, z, 0.55, 0.16, PALE); for (let i = 0; i < 3; i++) k.beam([x + Math.cos(i * 2.1) * 0.5, 0, z + Math.sin(i * 2.1) * 0.5], [x, 1.38, z], 0.13, OAK); }
    // The table, with as many sailors as there are for hire
    k.table(0, 0, -0.2, 4, 2.7, 1.85, WOOD); k.table(3.4, 0, -8.3, 3, 1.7, 1.7); k.person(3, 0, -9.7, 0, { ...people[1], pose: 'sit' }); k.person(5, 0, -8.4, -1.4, { ...people[2], pose: 'sit' });
    for (let i = 0; i < Math.min(8, Math.floor(p.crewAvail)); i++) {
      const [x, z, a] = SEATS[i], w = people[(i * 3 + 2) % 8]; if (i < 6) k.tube(x, 0, z, 0.5, 1, OAK);
      k.person(x, 0, z - (i > 5 ? 0.6 : 0), a, { ...w, skirt: false, hat: cove ? (i % 2 ? 'tricorn' : 'scarf') : w.hat === 'bonnet' ? 'cap' : w.hat, pose: i > 5 ? 'work' : 'sit' });
      if (i < 6) k.mug(x * 0.62, 1.87, -0.2 + (z + 0.2) * 0.42);
    }
    for (const [x, z] of [[-0.5, 0.2], [0.3, -0.5], [0.6, 0.5]]) { k.candle(x, 1.87, z); g.ball(x, 2.5, z, 0.08, 0.17, 0.08, FLAME); }
    // A musician looking for a ship, by the table with their instrument
    const hopeful = lookingForShip(p);
    if (hopeful) k.at(4.5, 0, 2.4, -0.35, s => { s.person(0, 0, 0, 0, { coat: [128, 50, 62], legs: [62, 58, 70], hat: 'tricorn', hatCol: [58, 44, 60], hair: [120, 80, 46], pose: 'work' }); INSTRUMENTS[hopeful.instrument](s); });
    // Hearth, and a barrel for the bard
    k.box(12.2, 0, -3, 2, 11.2, 6.4, [150, 138, 122]); k.box(11, 0, -5.6, 1.6, 5, 1.1, STONE); k.box(11, 0, -0.5, 1.6, 5, 1.1, STONE); k.box(10.9, 4.7, -3, 2, 1, 6.6, STONE); k.box(10.6, 5.7, -3, 2.4, 0.32, 7, OAK); k.box(11.16, 0.02, -3, 0.12, 4.7, 4, [38, 28, 24]); k.box(10, 0, -3, 2.8, 0.22, 6, STONE);
    for (let i = 0; i < 14; i++) k.box(11.12, 0.5 + (i % 7) * 1.55 + 0.1, i < 7 ? -6 : 0, 0.24, 1.3, 0.8, i % 2 ? STONE : [174, 160, 140]);
    for (const [z, a] of [[-3.6, 0.3], [-2.5, -0.3], [-3, 0.05]]) k.tube(10.4, 0.36 + Math.abs(a), z, 0.2, 1.7, OAK, { rz: -Math.PI / 2 + 0.05, ry: a }); g.ball(10.7, 0.5, -3, 0.5, 0.14, 1, [255, 120, 44]);
    k.bottle(10.4, 6, -5.4); k.bottle(10.4, 6, -4.8, [120, 54, 44]); k.tube(10.7, 6.7, -3, 0.62, 0.08, BRASS, { rz: Math.PI / 2, n: 14 }); k.candle(10.3, 6, -0.7); g.ball(10.3, 6.63, -0.7, 0.08, 0.17, 0.08, FLAME);
    k.barrel(6.6, 0, -0.4, 0.72); k.barrel(10.6, 0, 4.2, 1.1);
    // Chandelier: a wheel of candles
    k.tube(0.6, 9, -1, 0.05, 2.3, IRON); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, b = (i + 1) / 16 * Math.PI * 2; k.beam([0.6 + Math.cos(a) * 2.1, 8.5, -1 + Math.sin(a) * 2.1], [0.6 + Math.cos(b) * 2.1, 8.5, -1 + Math.sin(b) * 2.1], 0.2, IRON); if (i % 2 === 0) { const x = 0.6 + Math.cos(a) * 2.1, z = -1 + Math.sin(a) * 2.1; k.candle(x, 8.7, z, 0.55); g.ball(x, 9.4, z, 0.1, 0.2, 0.1, FLAME); } if (i % 4 === 0) k.beam([0.6 + Math.cos(a) * 2.1, 8.5, -1 + Math.sin(a) * 2.1], [0.6, 10.2, -1], 0.06, IRON); }
    // The notice board, with one paper for each quest on offer
    k.at(-2.7, 4.7, -10.8, 0, s => {
      s.box(0, 0, 0, 5.6, 3.7, 0.2, OAK); s.box(0, 0.22, 0.12, 5.1, 3.25, 0.1, [178, 134, 84]); s.beam([-2.4, 3.7, 0], [0, 5, 0], 0.07, OAK); s.beam([2.4, 3.7, 0], [0, 5, 0], 0.07, OAK);
      for (let i = 0; i < offersAt(ports.indexOf(p)).length; i++) { const x = -1.65 + i * 1.65, tilt = [0.07, -0.04, -0.09][i % 3]; s.box(x, 0.75, 0.24, 1.3, 1.95, 0.04, [246, 230, 190], 0, tilt); for (let j = 0; j < 4; j++) s.box(x - tilt * (1.6 - j * 0.28), 2.3 - j * 0.27, 0.29, 0.95 - (j === 3) * 0.4, 0.07, 0.02, [122, 92, 62], 0, tilt); s.tube(x + 0.3, 1.1, 0.28, 0.17, 0.05, [178, 42, 32], { rx: Math.PI / 2 }); s.ball(x - tilt * 1.9, 2.55, 0.3, 0.08, 0.08, 0.08, BRASS); }
    });
    for (const x of [-7.6, 7.6]) { k.box(x, 5.8, -10.7, 0.5, 0.1, 0.6, IRON); k.candle(x, 5.9, -10.5); g.ball(x, 6.55, -10.5, 0.1, 0.2, 0.1, FLAME); }
    k.box(8.6, 3.9, -10.9, 3, 3.6, 0.2, OAK); g.box(8.6, 4.1, -10.82, 2.6, 3.2, 0.06, [44, 66, 96]); k.box(8.6, 4.1, -10.76, 0.12, 3.2, 0.06, OAK); k.box(8.6, 5.6, -10.76, 2.6, 0.12, 0.06, OAK);
    const m = mesh(k); m.add(mesh(g, glowing, false)); return m;
  },
  tick(r, t) {
    r.hearth.intensity = 105 * flicker(t, 0); r.lamp.intensity = 420 * (0.96 + 0.04 * flicker(t, 3)); r.bar.intensity = 50 * flicker(t * 0.6, 5);
    r.extras.forEach((m, i) => { m.position.y = Math.max(0, Math.sin(t * 2.6 + i * 1.8)) * 0.16; m.rotation.z = Math.sin(t * 2.6 + i * 1.8) * 0.05; });
    r.bard.rotation.z = Math.sin(t * 2.4) * 0.045; r.bard.rotation.y = -0.45 + Math.sin(t * 1.2) * 0.08;
    r.notes.forEach((n, i) => { const f = (t * 0.3 + i / 3) % 1; n.position.set(7.2 + Math.sin(f * 6 + i) * 0.5 + i * 0.3, 4.3 + f * 2.6, 0.4); n.scale.setScalar(Math.sin(f * Math.PI) * 1.2 + 0.001); });
    fire(r.puffs, 10.5, 0.7, -3, 1.5, t); fire(r.puffs, 10.5, 0.6, -3.9, 0.95, t, 0.4); fire(r.puffs, 10.5, 0.6, -2.1, 0.95, t, 0.7);
  },
};

// --- Shipyard ---
const hullLeft = () => Math.round(clamp(player.hp / player.maxHp, 0, 1) * 10), myShip = () => state.ship === 'sloop' ? 'player' : state.ship;
const shipyard = {
  key: p => [p.pirate, hullLeft(), Math.ceil(state.ammo / ballCap() * 12), myShip(), sellsShips(p), p.upgrades.length].join(),
  make() {
    const o = outdoors([0, 7.4, 21], [0, 2.5, -5], 43), forge = new THREE.PointLight(0xff8a3c, 90, 18, 1.6); forge.position.set(-11, 3, -1.5);
    const mine = new THREE.Group(), sale = [ship('brig', -19, -44, 0.5, 0.95), ship('frigate', 24, -50, 2.5, 0.95)];
    o.scene.add(forge, mine, ...sale, ship('trader', 2, -150, 0.2, 1.2, 2)); return { ...o, forge, mine, sale };
  },
  build(r, p) {
    const k = new Kit(90000), g = new Kit(1000), cove = p.pirate, floor = cove ? [158, 136, 106] : [208, 192, 162];
    bay(k, cove, p.x | 0);
    for (const [x0, z0, x1, z1] of [[-30, -13, -5.2, 7.5], [5.2, -13, 30, 7.5], [-30, 7.5, 30, 16]]) k.paving(x0, z0, x1, z1, 0, 1.5, floor, 5, 1.5);
    // The dock: a stone pit with a wooden gate against the sea
    k.box(0, -2.9, -3, 10.6, 0.3, 21, [150, 124, 92]); for (const s of [-1, 1]) { k.box(s * 5.5, -3, -2.8, 0.7, 2.9, 20.6, STONE); for (let i = 0; i < 6; i++) k.box(s * 5.1, -2.9, -11.5 + i * 3.6, 0.3, 2.7, 0.35, OAK); } k.box(0, -3, 7.7, 11, 2.9, 0.5, STONE); k.box(0, -3, -13, 10.4, 3.4, 0.5, WOOD); for (const y of [-2.2, -0.8]) k.box(0, y, -12.7, 10.4, 0.3, 0.2, OAK);
    for (const s of [-1, 1]) k.box(s * 27, -3.4, -13.4, 43, 3.4, 0.9, STONE);
    for (let i = 0; i < 5; i++) { k.box(0, -2.7, -9 + i * 3, 6, 0.5, 0.5, OAK); for (const s of [-1, 1]) k.beam([s * 2.6, -2.4, -9 + i * 3], [s * 1.5, -0.6, -9 + i * 3], 0.34, OAK); }
    // The player's ship on its cradle: raw planks wherever the hull is holed, and scaffolding while there is work to do
    r.mine.clear(); const big = 0.5 * 32 / ({ skiff: 32, smack: 32, player: 32, brig: 37, frigate: 46, merchantman: 42 }[myShip()]) * (myShip() === 'player' ? 1 : 1.12), hull = new THREE.Mesh(shapeGeometry(myShip(), 0, 0), solid);
    hull.rotation.y = -Math.PI / 2 + 0.15; hull.scale.setScalar(big); hull.castShadow = hull.receiveShadow = true; hull.position.set(0, -0.9, -3.6); r.mine.add(hull);
    const holes = 10 - hullLeft();
    for (let i = 0; i < holes; i++) { const s = i % 2 ? 1 : -1, z = 2.6 - (i >> 1) * 2.1; k.box(s * (2.05 + (z < 0 ? 0.5 : 0)), -1.1 + (i % 3) * 0.28, z, 0.2, 0.5, 1.5, i % 3 ? [226, 184, 118] : [44, 32, 28], s * (z > 0 ? -0.35 : -0.06), s * -0.5); }
    if (holes) for (const s of [-1, 1]) { for (const z of [-7, -3.4, 0.4]) k.box(s * 4, -2.8, z, 0.18, 4.3, 0.18, PALE); k.box(s * 4, 0.6, -3.3, 0.9, 0.12, 8, PALE); k.box(s * 4, 1.4, -3.3, 0.1, 0.12, 8, PALE); k.person(s * 4, 0.72, -1.4 - s * 1.6, -s * 1.5, { ...people[s > 0 ? 2 : 7], pose: 'work' }, 0.92); }
    // Crane over the dock
    k.box(-6.6, 0, -8.6, 0.8, 11.6, 0.8, OAK); k.box(-3.2, 10.6, -8.6, 9.6, 0.7, 0.7, OAK); k.beam([-6.6, 7.4, -8.6], [-3.2, 10.7, -8.6], 0.45, OAK); for (const s of [-1, 1]) k.beam([-6.6 + s * 1.8, 0, -8.6], [-6.6, 3.4, -8.6], 0.4, OAK); k.tube(0.8, 7.6, -8.6, 0.05, 3, PALE); k.tube(0.8, 7.1, -8.6, 0.24, 0.5, IRON);
    // Smithy: forge, anvil, smith, and shot stacked by how much is aboard
    k.at(-12.4, 0, -4.2, 0.25, s => {
      s.box(0, 0, -3, 9, 6.4, 0.7, STONE); s.box(-4.4, 0, 0, 0.7, 6.4, 6.4, STONE); s.box(4.2, 0, 2.9, 0.6, 5.6, 0.6, OAK); s.box(-4.2, 0, 2.9, 0.6, 5.6, 0.6, OAK); s.box(0, 5.5, 2.9, 9.4, 0.5, 0.6, OAK);
      for (let i = 0; i < 8; i++) { s.box(-4.5 + i * 1.29, 5.55, 0.2, 1.26, 0.26, 8.4, cove ? [96, 84, 66] : i % 2 ? [196, 92, 60] : [180, 80, 54], 0, 0, 0.26); }
      s.box(-0.4, 0, -1.7, 3.8, 1.8, 2, [158, 144, 126]); s.box(-0.4, 1.8, -2.2, 3.2, 3, 1.1, [146, 132, 116]); s.box(-0.4, 4.6, -2.3, 1.7, 4.4, 1.2, [158, 144, 126]); s.box(-0.4, 9, -2.3, 2, 0.4, 1.5, [128, 116, 102]); s.box(-0.4, 1.82, -1.6, 2.2, 1.7, 1, [34, 26, 24]); for (let i = 0; i < 5; i++) s.box(2.2 + i * 0.45, 3.4, -2.6, 0.12, 1.3, 0.1, IRON);
      s.tube(1.9, 0, 1.2, 0.62, 1.05, WOOD); s.box(1.9, 1.05, 1.2, 0.5, 0.35, 0.5, IRON); s.box(1.9, 1.4, 1.2, 1.4, 0.36, 0.56, [92, 98, 110]); s.tube(1.2, 1.58, 1.2, 0.2, 0.7, [92, 98, 110], { top: 0.1, rz: Math.PI / 2 }); s.person(2.3, 0, 0, 0.1, { coat: [122, 70, 48], legs: [60, 52, 50], hat: 'none', beard: true, skin: 1, pose: 'cheer', apron: true }, 1.08);
    });
    g.at(-12.4, 0, -4.2, 0.25, s => s.ball(-0.4, 2.1, -1.3, 0.9, 0.2, 0.4, [255, 120, 44]));
    const shot = Math.ceil(state.ammo / ballCap() * 60);
    [[-8.9, 4.2], [-12.2, 5]].forEach(([x, z], pile) => { let left = clamp(shot - pile * 30, 0, 30); k.box(x, 0, z, 2.7, 0.16, 2.7, OAK); for (let l = 0; l < 4; l++) { const n = 4 - l; for (let i = 0; i < n * n && left > 0; i++, left--) k.ball(x + (i % n - (n - 1) / 2) * 0.62, 0.45 + l * 0.46, z + ((i / n | 0) - (n - 1) / 2) * 0.62, 0.31, 0.31, 0.31, [58, 60, 70]); } });
    // Shipwright's shed: spars, planks, sailcloth and the plans on the bench
    k.at(12.4, 0, -4.4, -0.25, s => {
      for (const x of [-4.3, 0, 4.3]) for (const z of [-3, 3]) s.box(x, 0, z, 0.5, z < 0 ? 7.4 : 5.6, 0.5, OAK); s.box(0, 5.5, 3, 9.6, 0.45, 0.5, OAK); s.box(0, 7.2, -3, 9.6, 0.45, 0.5, OAK); for (let i = 0; i < 9; i++) s.box(-4.6 + i * 1.15, 6.4, 0, 1.1, 0.3, 8, i % 2 ? [198, 164, 104] : [184, 148, 92], 0, 0, 0.27);
      for (let i = 0; i < 8; i++) s.box(-3.9 + i * 1.1, 0, -3.1, 1.05, 6.8, 0.16, i % 2 ? WOOD : OAK); for (let i = 0; i < 5; i++) s.box(1.6 + i * 0.55, 0, -2.3, 0.4, 4.6 + (i % 3) * 0.6, 0.16, PALE, 0, 0, -0.12); s.box(-2.2, 2, -2.4, 2.3, 3.6, 0.08, LINEN); s.box(-2.2, 5.5, -2.4, 2.6, 0.16, 0.16, OAK);
      for (const x of [-2.6, 2.4]) { s.beam([x - 0.6, 0, 0.8], [x, 1.5, 0.8], 0.2, OAK); s.beam([x + 0.6, 0, 0.8], [x, 1.5, 0.8], 0.2, OAK); } for (const z of [0.55, 1.1]) s.tube(-4.4, 1.7, z, 0.24, 8.6, [206, 156, 92], { top: 0.7, rz: -Math.PI / 2 });
    });
    k.table(10.2, 0, 4.4, 5, 2.4, 1.9, WOOD); k.box(10.4, 1.93, 4.4, 2.7, 0.04, 1.7, [244, 230, 194], 0.08); k.beam([9.4, 2, 4.6], [11.2, 2, 4.5], 0.05, [90, 70, 56]); k.beam([10.1, 2, 4.6], [10.1, 2, 3.8], 0.04, [90, 70, 56]); k.beam([10.7, 2, 4.6], [10.7, 2, 3.9], 0.04, [90, 70, 56]); k.box(8.3, 1.92, 4.7, 0.9, 0.35, 0.36, PALE, 0.4);
    k.person(12.4, 0, 2.7, -0.3, { ...people[0], pose: 'work' }, 1.05); k.barrel(7, 0, -9.6); k.barrel(8.5, 0, -10.2); k.crate(15.6, 0, 4, 1.5, 0.3); for (let i = 0; i < 6; i++) k.box(6.9 + (i % 3) * 0.55, (i / 3 | 0) * 0.26, 0.6, 0.5, 0.24, 5, PALE, 0.05);
    r.sale[0].visible = r.sale[1].visible = sellsShips(p);
    const m = mesh(k); m.add(mesh(g, glowing, false)); return m;
  },
  tick(r, t, p) {
    r.forge.intensity = 90 * flicker(t, 1); fire(r.puffs, -12.5, 2.2, -5.4, 1, t); smoke(r.puffs, -13.1, 9.6, -6.3, t, 9, 3, 0.4);
    r.sale.forEach((s, i) => { s.position.y = -3.4 + Math.sin(t * 0.9 + i) * 0.18; }); r.tickSky(t, p.pirate);
  },
};

const ROOMS = { market, tavern, shipyard }, made = new Map();
/** Draw a room of port `p` on a canvas. */
export function drawRoom(canvas, name, p) {
  const plan = ROOMS[name], t = performance.now() / 1000, key = plan.key(p);
  let r = made.get(name);
  if (!r) { r = plan.make(); r.tickSky = r.tick; made.set(name, r); }
  // Little moves in a room, so its shadows are only drawn again every `rest` seconds, or when something in it changes
  r.light.shadow.autoUpdate = false; if (t > (r.shaded ?? 0) || r.key !== key || r.port !== p) { r.light.shadow.needsUpdate = true; r.shaded = t + r.rest; }
  if (r.key !== key || r.port !== p) { if (r.body) { r.scene.remove(r.body); r.body.traverse(m => m.geometry?.dispose()); } r.body = plan.build(r, p); r.scene.add(r.body); r.key = key; r.port = p; }
  const w = canvas.width, h = canvas.height;
  r.puffs.begin(); plan.tick(r, t, p); r.puffs.end();
  r.puffs.material.uniforms.lens.value = h / 2 / Math.tan(r.cam.fov * Math.PI / 360);
  if (r.cam.aspect !== w / h) { r.cam.aspect = w / h; r.cam.updateProjectionMatrix(); }
  fit(w, h); R.render(r.scene, r.cam);
  canvas.getContext('2d').drawImage(R.domElement, 0, 0, w, h);
}
