import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from './dom-stub.js';

installDom({ search: '?seed=42' });
const { ports, lawfulPorts, piratePorts } = await import('../src/world/ports.js');
const { findPath, pointFree } = await import('../src/world/nav.js');
const { isLand } = await import('../src/world/terrain.js');
const { GOODS } = await import('../src/config.js');

test('seed 42 still generates the same world (bump SAVE_VERSION if this changes on purpose)', () => {
  assert.equal(ports.length, 20);
  assert.equal(ports[0].name, 'Saltmere');
  assert.deepEqual(ports[0].produces.slice(0, 2), [4, 1]);
});
test('every dock is on water and reachable by a path that avoids land', () => {
  for (const p of ports) {
    assert.ok(pointFree(p.dx, p.dy), p.name);
    const path = findPath(ports[0].dx, ports[0].dy, p.dx, p.dy);
    assert.ok(path, `no route to ${p.name}`);
    let a = { x: ports[0].dx, y: ports[0].dy };
    for (const b of path) {
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8);
      for (let i = 0; i <= n; i++) assert.ok(!isLand(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n), p.name);
      a = b;
    }
  }
});
test('findPath gives up when the target is walled in', () => {
  assert.equal(findPath(ports[0].dx, ports[0].dy, -5000, -5000), null);
});
test('every good is produced somewhere, and there are lawful and pirate ports', () => {
  GOODS.forEach((g, i) => assert.ok(ports.some(p => p.produces.includes(i)), g.n));
  assert.ok(lawfulPorts.length > 1 && piratePorts.length >= 1);
});
