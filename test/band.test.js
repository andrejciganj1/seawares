import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

installDom();
const { SONGS } = await import('../src/music/songs.js');
const { score, noteAt, elbowAt } = await import('../src/render3d/band.js');

test('every player in the band has something to play in some tavern tune, and most play in all of them', () => {
  const indoors = SONGS.filter(s => s.place !== 'sea');
  for (const part of [['fiddle'], ['bass', 'viol'], ['cittern', 'guitar'], ['recorder'], ['drum']]) {
    const busy = indoors.filter(s => score(s.id, part).notes.length > 20).length;
    assert.ok(busy >= indoors.length / 2, `${part}: ${busy}`);
  }
});

test('a player is on the note that is heard', () => {
  const part = score('small-beer', ['recorder']), [a, b] = part.notes;
  assert.equal(noteAt(part, a[0] - 0.01), null);
  assert.equal(noteAt(part, a[0]).n, 0);
  assert.equal(noteAt(part, (a[0] + b[0]) / 2).midi, a[2]);
  assert.equal(noteAt(part, b[0] + 0.001).n, 1);
  assert.equal(noteAt(part, 1e6).n, part.notes.length - 1);
});

test('an arm keeps its length however far the hand reaches', () => {
  const shoulder = [0.46, 2.46, 0];
  for (const hand of [[0.3, 2.4, 0.9], [0.9, 1.4, 0.2], [0.5, 2.3, 0.1], [3, 2, 2]]) {
    const e = elbowAt(shoulder, hand, [1, -1, 0]).toArray();
    assert.ok(Math.abs(Math.hypot(...e.map((v, i) => v - shoulder[i])) - 0.64) < 1e-6);
  }
});
