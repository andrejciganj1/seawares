import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

installDom({ search: '?seed=42' });
const { shape } = await import('../src/render3d/geometry.js');
const { SHIPS } = await import('../src/render/shipModels.js');
const { WORKS } = await import('../src/world/town.js');
const { PATRON } = await import('../src/config.js');

const size = s => s.n + (s.trimmings?.n ?? 0);
const sound = (s, what) => { for (const b of [s, s.trimmings]) for (const a of b ? [b.pos, b.nor, b.col] : []) assert.ok(a.every(Number.isFinite), `${what} has a broken corner`); };

test('every ship is complete at each sail setting, and plainer from far away', () => {
  for (const kind of Object.keys(SHIPS)) for (const sails of [0, 1, 2]) {
    const [far, mid, near] = [0, 1, 2].map(detail => shape(kind, 0, sails, false, '', detail));
    for (const s of [far, mid, near]) sound(s, kind);
    assert.ok(size(far) < size(mid) && size(mid) <= size(near), `${kind} gains detail as it nears`);
    assert.ok(size(far) / 3 < 1000, `${kind} stays cheap from far away`);
  }
});
test('every building is complete, whole or burnt, and plainer from far away', () => {
  const types = [...new Set([...WORKS.map(w => w.type), ...Object.keys(PATRON), 'lighthouse', 'residence', 'windmill', 'shed'])].map(t => [t, 0]);
  for (let v = 0; v < 12; v++) types.push(['home', v]);
  for (const [type, v] of types) for (const level of [0, 1, 2]) for (const cove of [false, true]) {
    const near = shape(type, v, level, cove), far = shape(type, v, level, cove, '', 0);
    sound(near, type); sound(shape(type, v, level, cove, 'burnt'), type);
    assert.ok(size(far) < size(near) && size(far) / 3 < 600, `${type} is cheap from far away`);
  }
});
test('nobody stands about in a burnt or abandoned building', () => {
  for (const mood of ['burnt', 'shut']) assert.ok(size(shape('inn', 0, 2, false, mood)) < size(shape('inn', 0, 2)));
});
test('making a mesh from a shape leaves the shape as it was', async () => {
  const { shapeGeometry } = await import('../src/render3d/geometry.js'), s = shape('brig', 0, 2), core = s.n, all = size(s), g = shapeGeometry('brig', 0, 2);
  assert.equal(g.attributes.position.count, all); assert.equal(g.userData.core, core); assert.equal(s.n, core); assert.equal(size(s), all);
});
