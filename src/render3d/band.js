// The tavern band: five players who each move to the notes of their own part in the tune being heard.
// Places are in a player's own space: they face +z, and their right hand is on the -x side.
import * as THREE from '../../vendor/three/three.module.js';
import { clamp } from '../util.js';
import { SONGS } from '../music/songs.js';
import { arrange } from '../music/player.js';
import { nowPlaying } from '../music/index.js';
import { solid } from './land.js';
import { Kit, OAK, WOOD, PALE, BRASS, SKIN } from './kit.js';

const UPPER = 0.64, FORE = 0.76, UP = new THREE.Vector3(0, 1, 0), VARNISH = [176, 96, 46], DARK = [58, 38, 28], HAIR = [240, 232, 210];
const vec = p => new THREE.Vector3(...p), along = (p, d, u) => p.map((v, i) => v + d[i] * u);

/** Where the elbow goes when the hand reaches for `hand`, bending towards `bend`. */
export function elbowAt(shoulder, hand, bend) {
  const s = vec(shoulder), d = vec(hand).sub(s), far = clamp(d.length(), 0.2, UPPER + FORE - 0.01);
  d.normalize();
  const a = (UPPER * UPPER - FORE * FORE + far * far) / (2 * far), side = vec(bend).addScaledVector(d, -vec(bend).dot(d)).normalize();
  return s.addScaledVector(d, a).addScaledVector(side, Math.sqrt(Math.max(0, UPPER * UPPER - a * a)));
}

const scores = new Map();
/** The notes of one song for some instruments as [start, length, midi note], with the strings of a strummed chord taken as one. */
export function score(id, insts) {
  const key = id + insts;
  if (!scores.has(key)) {
    const song = SONGS.find(s => s.id === id), { events, length } = arrange(song), notes = [];
    for (const e of events) if (insts.includes(e.inst)) { const last = notes.at(-1); if (last && e.t - last[0] < 0.06) last[1] = Math.max(last[1], e.dur); else notes.push([e.t, e.dur, e.midi]); }
    scores.set(key, { notes, length, beat: song.pulse * 60 / song.upm });
  }
  return scores.get(key);
}
/** The note a player is on: its number, how long ago it began, and how long it lasts. Null before the first one. */
export function noteAt({ notes }, at) {
  let lo = 0, hi = notes.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (notes[mid][0] <= at) lo = mid + 1; else hi = mid; }
  return lo ? { n: lo - 1, since: at - notes[lo - 1][0], dur: notes[lo - 1][1], midi: notes[lo - 1][2] } : null;
}

/** A waisted wooden body lying in the xy plane, its neck towards +y. */
function strings(k, s, neck, deep) {
  k.ball(0, 0, 0, 0.36 * s, 0.32 * s, deep, VARNISH); k.ball(0, 0.42 * s, 0, 0.29 * s, 0.27 * s, deep, VARNISH); k.ball(0, 0.22 * s, 0, 0.22 * s, 0.26 * s, deep * 0.95, VARNISH);
  k.box(0, 0.4 * s, deep, 0.09 * s, neck - 0.4 * s, 0.05, DARK); k.box(0, -0.3 * s, deep, 0.12 * s, 0.26 * s, 0.03, DARK); k.box(0, 0.06 * s, deep, 0.2 * s, 0.03, 0.09, PALE); // fingerboard, tailpiece, bridge
  for (const x of [-1, 1]) { k.box(x * 0.13 * s, 0.02 * s, deep * 0.98, 0.025 * s, 0.2 * s, 0.03, DARK); k.box(x * 0.018 * s, -0.1 * s, deep + 0.045, 0.012, neck, 0.012, HAIR); }
  k.ball(0, neck + 0.05, deep * 0.6, 0.07 * s, 0.09 * s, 0.09 * s, VARNISH); for (const x of [-1, 1]) k.box(x * 0.09 * s, neck - 0.06 * s, deep * 0.7, 0.1 * s, 0.03, 0.03, DARK);
}
const bow = long => k => { k.beam([0, 0, 0], [0, long, 0], 0.045, OAK); k.beam([0, 0.06, -0.07], [0, long - 0.04, -0.07], 0.025, HAIR); k.box(0, long - 0.05, -0.035, 0.05, 0.06, 0.1, OAK); k.box(0, 0.05, -0.035, 0.06, 0.09, 0.1, DARK); };

/** Place what `draw` makes at `p`, its y axis along `dir` and its face towards `face`. */
function lay(k, p, dir, face, draw) {
  const y = vec(dir).normalize(), z = vec(face).addScaledVector(y, -vec(face).dot(y)).normalize(), was = k.m;
  k.m = was.clone().multiply(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z).setPosition(...p)); draw(k); k.m = was;
}

// A bow crosses the strings at `touch` and points along `line`; its hand slides between `near` and `far` from there.
const PLAYERS = [
  { // fiddle, held low on the shoulder as players of the time did
    insts: ['fiddle'], at: [5.25, -1.6, -0.05], up: 0.48, left: [0.98, 2.38, 0.86], bend: [0.3, -1, 0],
    hold(k) { lay(k, [0.42, 2.52, 0.42], [0.72, -0.06, 0.66], [-0.1, 1, 0.12], q => strings(q, 0.72, 0.86, 0.1)); },
    bow: { touch: [0.5, 2.7, 0.52], line: [-0.66, -0.1, 0.74], near: 0.2, far: 0.85, long: 1.25, bend: [-0.8, -0.6, 0] },
  },
  { // bass viol, between the knees
    insts: ['bass', 'viol'], at: [8.9, 1.5, -0.5], sit: true, spread: 0.52, left: [0.34, 2.3, 0.62], bend: [1, -0.4, 0.2],
    hold(k) { lay(k, [0.08, 0.66, 0.86], [0.12, 1, -0.16], [0, 0.16, 1], q => strings(q, 1.3, 2.1, 0.2)); k.rod([0.04, 0.3, 0.92], [0.02, 0.02, 0.96], 0.04, 0.02, DARK, 6); },
    bow: { touch: [0.12, 1.14, 1.06], line: [-1, 0.16, -0.12], near: 0.3, far: 0.8, long: 1.3, bend: [-1, -0.3, 0] },
  },
  { // cittern, across the lap; its player also takes the guitar tunes
    insts: ['cittern', 'guitar'], at: [6.3, 1.7, -0.2], sit: true, left: [0.86, 1.93, 0.62], bend: [0.5, -1, 0],
    hold(k) { lay(k, [-0.12, 1.55, 0.5], [0.94, 0.34, 0.06], [0, 0.1, 1], q => { q.tube(0, 0, -0.1, 0.42, 0.2, [206, 142, 76], { rx: Math.PI / 2, n: 14 }); q.tube(0, 0.02, 0.1, 0.13, 0.012, DARK, { rx: Math.PI / 2, n: 12 }); q.box(0, 0.36, 0.06, 0.12, 1, 0.08, OAK); q.box(0, 1.36, 0.02, 0.17, 0.26, 0.07, VARNISH, 0, 0, -0.2); q.box(0, -0.26, 0.12, 0.22, 0.04, 0.03, DARK); for (const x of [-0.03, 0, 0.03]) q.box(x, -0.26, 0.13, 0.01, 1.64, 0.01, HAIR); }); },
    strum: { from: [-0.24, 1.86, 0.74], to: [-0.1, 1.42, 0.76], bend: [-1, -0.2, 0] },
  },
  { // recorder
    insts: ['recorder'], at: [9, -1.6, -0.5], up: 0.48, left: [0.05, 2.5, 0.62], right: [-0.05, 2.2, 0.8], bend: [1, -0.6, 0.1], pipe: true,
    hold(k) { k.rod([0, 2.86, 0.36], [0, 1.94, 0.96], 0.055, 0.06, PALE); k.rod([0, 1.99, 0.93], [0, 1.88, 1], 0.07, 0.09, BRASS); k.rod([0, 2.66, 0.49], [0, 2.6, 0.53], 0.075, 0.075, OAK); },
  },
  { // drum, standing on a cask
    insts: ['drum'], at: [7.15, -3, -0.2], up: 0.48, left: null, drum: true,
    hold(k) { k.tube(0, 0, 0.98, 0.42, 1.2, WOOD, { top: 1.1, n: 12 }); k.tube(0, 1.2, 0.98, 0.52, 0.62, [150, 52, 42], { n: 14 }); for (const y of [1.18, 1.76]) k.tube(0, y, 0.98, 0.55, 0.08, BRASS, { n: 14 }); k.tube(0, 1.83, 0.98, 0.5, 0.03, [240, 228, 200], { n: 14 }); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, b = a + Math.PI / 8, p = (q, y) => [Math.cos(q) * 0.53, y, 0.98 + Math.sin(q) * 0.53]; k.beam(p(a, 1.26), p(b, 1.76), 0.025, HAIR); k.beam(p(b, 1.76), p(a + Math.PI / 4, 1.26), 0.025, HAIR); } },
  },
];
const TOWN = [
  { coat: [132, 56, 48], legs: [66, 60, 72], hat: 'tricorn', hatCol: [48, 42, 46], hair: [112, 74, 44] }, { coat: [70, 84, 108], legs: [84, 70, 56], hair: [176, 172, 164], beard: true, skin: 3 },
  { coat: [84, 104, 72], legs: [78, 62, 50], hat: 'cap', hatCol: [110, 78, 48], skin: 1, hair: [58, 42, 34] }, { coat: [196, 156, 92], legs: [92, 84, 116], hat: 'bonnet', skirt: true, skin: 0, hair: [150, 92, 52] },
  { coat: [214, 198, 164], legs: [70, 58, 50], hat: 'scarf', hatCol: [58, 104, 122], skin: 2, hair: [36, 30, 28] },
];
const COVE = [
  { coat: [70, 58, 84], legs: [54, 48, 50], hat: 'scarf', hatCol: [178, 54, 42], hair: [60, 44, 36], skin: 1 }, { coat: [62, 66, 62], legs: [74, 60, 48], hat: 'tricorn', hatCol: [38, 34, 38], beard: true, hair: [44, 36, 34], skin: 2 },
  { coat: [128, 44, 40], legs: [56, 50, 54], hat: 'tricorn', hatCol: [54, 38, 32], hair: [120, 80, 46], beard: true }, { coat: [92, 100, 70], legs: [96, 54, 50], hat: 'scarf', hatCol: [214, 168, 78], skirt: true, skin: 3, hair: [150, 76, 40] },
  { coat: [206, 190, 156], legs: [52, 46, 50], hat: 'scarf', hatCol: [44, 48, 58], skin: 2, beard: true, hair: [34, 28, 28] },
];

const model = (size, draw) => { const k = new Kit(size); draw(k); const m = new THREE.Mesh(k.geometry(), solid); m.castShadow = m.receiveShadow = true; return m; };
const aim = (m, from, to) => { m.position.copy(from); m.quaternion.setFromUnitVectors(UP, to.clone().sub(from).normalize()); };

class Player {
  constructor(part, look) {
    const hip = part.sit ? 1.12 : 1.4, shoulder = s => [s * 0.46, hip + 1.06, 0], face = SKIN[(look.skin ?? 0) % 4], rolled = look.hat === 'scarf', [x, z, turn] = part.at;
    const still = (s, hand) => hand && [elbowAt(shoulder(s), hand, [s * part.bend[0], part.bend[1], part.bend[2]]).toArray(), hand];
    this.part = part; this.shoulder = shoulder; this.turn = turn; this.stroke = this.lift = 0.5;
    this.group = new THREE.Group(); this.group.position.set(x, part.up ?? 0, z); this.group.rotation.y = turn;
    this.group.add(model(9000, k => {
      k.person(0, 0, 0, 0, { ...look, pose: part.sit ? 'sit' : 'stand', spread: part.spread, arms: { 1: still(1, part.left), '-1': still(-1, part.right ?? null) } }); part.hold(k);
      if (part.sit) { k.tube(0, 0, -0.05, 0.42, 0.92, OAK, { top: 1.15, n: 10 }); k.tube(0, 0.92, -0.05, 0.52, 0.1, PALE, { n: 12 }); }
    }));
    const arm = (s, stick) => {
      const upper = model(900, k => k.upperArm([0, 0, 0], [0, UPPER, 0], look.coat)), fore = model(900, k => { k.forearm([0, 0, 0], [0, FORE, 0], look.coat, face, rolled, s); if (stick) { k.rod([0, FORE - 0.1, 0.06], [0, FORE + 0.52, 0], 0.03, 0.022, PALE, 6); k.ball(0, FORE + 0.54, 0, 0.045, 0.06, 0.045, PALE); } });
      this.group.add(upper, fore); return { s, upper, fore };
    };
    if (part.bow) { this.right = arm(-1); this.bow = model(400, bow(part.bow.long)); this.group.add(this.bow); }
    if (part.strum) this.right = arm(-1);
    if (part.drum) this.sticks = [arm(-1, true), arm(1, true)];
    if (part.pipe) { this.fingers = [0, 1].map(j => model(500, k => { for (let i = 0; i < 3; i++) { const p = along([0, 2.5 - j * 0.3, 0.62 + j * 0.19], [0, -0.84, 0.55], i * 0.085 - 0.06), s = j ? -1 : 1; k.rod([s * 0.09, p[1] + 0.02, p[2] + 0.02], [s * 0.01, p[1] + 0.07, p[2] + 0.075], 0.035, 0.03, face, 5); } })); this.group.add(...this.fingers); }
  }
  reach({ s, upper, fore }, hand, bend) { const e = elbowAt(this.shoulder(s), hand, bend); aim(upper, vec(this.shoulder(s)), e); aim(fore, e, vec(hand)); }
  /** Move to second `at` of the tune; `dt` seconds have passed since the last time. */
  play(id, at, dt, i) {
    const { part } = this, sc = score(id, part.insts), note = noteAt(sc, at), busy = note && note.since < note.dur + 0.5, ease = k => 1 - Math.exp(-dt * k);
    const sway = Math.sin(at / sc.beat * Math.PI + i * 0.5), f = note ? clamp(note.since / Math.max(note.dur, 0.12), 0, 1) : 0;
    this.lift += ((busy ? 1 : 0) - this.lift) * ease(5); // those who are waiting for their turn keep time more quietly
    this.group.rotation.z = sway * (0.012 + 0.022 * this.lift); this.group.rotation.y = this.turn + Math.sin(at / sc.beat * Math.PI / 4 + i) * 0.05 * this.lift;
    if (!part.sit) this.group.position.y = part.up + Math.abs(sway) * 0.035;
    if (part.bow) { // up bow and down bow by turns, longer for longer notes
      const b = part.bow, wide = note ? Math.min(1, 0.4 + note.dur) : 0, want = busy ? 0.5 + (note.n % 2 ? 0.5 - f : f - 0.5) * wide : 0.5;
      this.stroke += (want - this.stroke) * ease(24);
      const off = (1 - this.lift) * 0.12, touch = [b.touch[0], b.touch[1] + (part.sit ? 0 : off), b.touch[2] + (part.sit ? off : 0)], hand = along(touch, vec(b.line).normalize().toArray(), b.near + (b.far - b.near) * this.stroke);
      this.reach(this.right, hand, b.bend); aim(this.bow, vec(hand), vec(touch));
    } else if (part.strum) { // down across the strings on the note, and back up before the next
      const s = part.strum, want = !busy ? 0.3 : note.since < 0.16 ? 1 : 0;
      this.stroke += (want - this.stroke) * ease(want ? 26 : 9);
      this.reach(this.right, s.from.map((v, j) => v + (s.to[j] - v) * this.stroke), s.bend);
    } else if (part.drum) this.sticks.forEach((a, j) => { // the right hand has the deep strokes, the left the light ones
      const hits = sc.sides ??= [41, 64].map(m => ({ notes: sc.notes.filter(n => n[2] === m) })), next = hits[j].notes.find(n => n[0] > at), last = noteAt(hits[j], at);
      const up = Math.min(1, (last ? last.since : 1) / 0.16) * Math.min(1, (next ? next[0] - at : 1) / 0.1), high = (j ? 0.2 : 0.34) * up * (0.3 + 0.7 * this.lift);
      this.reach(a, [a.s * 0.33, 1.93 + high, 0.6 - high * 0.15], [a.s, -0.7, -0.5]);
    });
    else if (part.pipe) { this.fingers.forEach((m, j) => { const open = busy && (note.midi * 5 + j * 3) % 7 > 2 ? 1 : 0; m.position.y += (open * 0.05 - m.position.y) * ease(30); m.position.z = m.position.y; }); this.group.rotation.x = -0.05 * this.lift * Math.sin(f * Math.PI); }
  }
}

export class Band {
  constructor(cove, scene) {
    this.group = new THREE.Group(); this.was = 0;
    this.players = PLAYERS.map((part, i) => new Player(part, (cove ? COVE : TOWN)[i]));
    this.group.add(...this.players.map(p => p.group)); scene.add(this.group);
  }
  /** Play whatever is heard at port `pi`, at second `t` of the clock. */
  play(pi, t) {
    const { id, at } = nowPlaying(pi, t), dt = clamp(t - this.was, 0, 0.1), { length } = score(id, PLAYERS[0].insts);
    this.was = t; this.players.forEach((p, i) => p.play(id, at % length, dt, i));
  }
}
