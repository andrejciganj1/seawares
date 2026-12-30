import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

const dom = installDom();
const { audio } = await import('../src/audio.js');
const calls = [];
let fail = false;
audio.running = () => true;
audio.stopTune = () => calls.push(['stop']);
audio.playTune = async (id, o) => { calls.push(['play', id, o]); if (fail) throw new Error('offline'); };
await import('../src/main.js');
const { state, player } = await import('../src/state.js');
const { ports, lawfulPorts, piratePorts } = await import('../src/world/ports.js');
const { SONGS } = await import('../src/music/songs.js');
const { arrange, strain } = await import('../src/music/player.js');
const { SAMPLES } = await import('../src/music/samples.js');
const M = await import('../src/music/index.js');
const fiddler = { id: '0.0', name: 'Ned', role: 'fiddler', instrument: 'fiddle' };

test('every bar of every tune adds up and has its chords', () => {
  for (const s of SONGS) for (const p of 'AB') {
    const bars = strain(s[p]);
    assert.equal(s[p + 'c'].split('|').length, bars.length, s.id);
    for (const b of bars) assert.equal(b.reduce((n, x) => n + x.len, 0), s.bar, s.id);
  }
});

test('every note has a sample close by, for the band and for each deck musician', () => {
  for (const s of SONGS) for (const solo of [undefined, 'fiddle', 'pipe', 'drum']) {
    const { events } = arrange(s, solo);
    assert.ok(events.length > 0, `${s.id} ${solo}`);
    for (const e of events) {
      const near = Math.min(...SAMPLES[e.inst === 'drone' ? 'fiddle' : e.inst].map(([m]) => Math.abs(m - e.midi)));
      assert.ok(near <= 9, `${s.id} ${e.inst} ${e.midi}`);
    }
  }
});

test('every tavern has its own set, and coves keep to darker tunes', () => {
  const sets = ports.map((_, i) => M.tavernSet(i).join());
  assert.equal(new Set(sets).size, ports.length);
  for (const [list, place] of [[lawfulPorts, 'tavern'], [piratePorts, 'cove']])
    for (const i of list) for (const id of M.tavernSet(i)) assert.equal(SONGS.find(s => s.id === id).place, place);
});

test('the band moves on through the set and starts over', () => {
  const pi = lawfulPorts[0], set = M.tavernSet(pi);
  calls.length = 0;
  M.playTavern(pi);
  for (let i = 0; i < set.length; i++) M.playTavern(pi, true);
  assert.deepEqual(calls.map(c => c[1]), [...set, set[0]]);
});

test('a musician plays at sea, rests between tunes, and stops in port', () => {
  state.docked = -1; state.paused = false; player.dead = false; state.musician = null;
  calls.length = 0;
  dom.step(2);
  assert.equal(calls.length, 0, 'nobody to play');
  state.musician = fiddler;
  dom.step(3);
  assert.equal(calls.length, 1, 'starts once');
  const [, first, o] = calls[0];
  assert.equal(o.solo, 'fiddle');
  o.onend();
  dom.step(3);
  assert.equal(calls.length, 1, 'rests');
  state.time += 30;
  dom.step(2);
  assert.equal(calls.length, 2);
  assert.notEqual(calls[1][1], first, 'another tune');
  state.docked = lawfulPorts[0];
  M.updateDeckMusic();
  assert.deepEqual(calls.at(-1), ['stop']);
  M.playTavern(lawfulPorts[0]);
  const n = calls.length;
  M.updateDeckMusic();
  assert.equal(calls.length, n, 'leaves the tavern music alone');
  state.docked = -1; state.musician = null;
});

test('missing instruments leave the sea quiet instead of trying every frame', async () => {
  state.time += 100; state.musician = fiddler; fail = true; calls.length = 0;
  M.updateDeckMusic();
  await new Promise(r => setTimeout(r));
  for (let i = 0; i < 5; i++) M.updateDeckMusic();
  assert.equal(calls.length, 1);
  state.musician = null; fail = false;
});
