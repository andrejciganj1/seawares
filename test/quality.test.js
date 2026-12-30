import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

installDom();
const { LEVELS, picture, noteFrame, loadGraphics, nextGraphics } = await import('../src/render/quality.js');
const level = () => LEVELS.indexOf(picture()), BEST = LEVELS.length - 1;
/** Show `view` for some seconds on a machine that reaches `fps(level)` frames a second. */
const run = (seconds, fps, view = 'sea') => { const seen = new Set(); for (let t = 0; t < seconds;) { const dt = 1 / fps(level()); noteFrame(dt, view); t += dt; seen.add(level()); } return seen; };
const start = () => { localStorage.clear(); loadGraphics(); };

test('a fast machine always gets the full picture', () => {
  start();
  assert.deepEqual([...run(120, () => 120)], [BEST]);
});
test('a slow machine soon settles on the finest picture it can keep up with', () => {
  start();
  run(12, l => [60, 60, 35, 22][l]);
  assert.equal(level(), 1);
  let below = 0; for (let i = 0; i < 600; i++) { run(1, l => [60, 60, 35, 22][l]); if (level() > 1) below++; }
  assert.ok(below < 40, `tried finer pictures for ${below} of 600 seconds`);
});
test('when the machine has time to spare again the picture gets finer', () => {
  start();
  run(12, () => 30.5 + 20 * (level() === 0)); assert.ok(level() < BEST);
  run(120, () => 60); assert.equal(level(), BEST);
});
test('if a simpler picture is no faster, the full one is given back', () => {
  start();
  run(30, () => 30);
  assert.deepEqual([...run(300, () => 30)], [BEST]);
});
test('a slow harbour leaves the open sea alone, and both are remembered', () => {
  start();
  run(10, () => 60, 'sea');
  run(12, l => [60, 60, 30, 25][l], 'overview'); assert.equal(level(), 1);
  noteFrame(0.016, 'sea'); assert.equal(level(), BEST);
  loadGraphics(); noteFrame(0.016, 'overview'); assert.equal(level(), 1);
});
test('a pause in the background is not taken for a slow machine', () => {
  start();
  for (let i = 0; i < 20; i++) { run(1.4, () => 60); noteFrame(30, 'sea'); }
  assert.equal(level(), BEST);
});
test('a setting chosen by hand stays, whatever the speed', () => {
  start();
  assert.equal(nextGraphics(), 'high'); assert.deepEqual([...run(30, () => 10)], [BEST]);
  assert.equal(nextGraphics(), 'medium'); loadGraphics(); assert.equal(level(), 2);
  assert.equal(nextGraphics(), 'low'); assert.equal(nextGraphics(), 'auto');
});
test('broken settings are ignored', () => {
  localStorage.setItem('tw_graphics', '{"mode":"constructor","levels":{"sea":99}}'); loadGraphics();
  noteFrame(0.016, 'sea'); assert.equal(level(), BEST);
});
