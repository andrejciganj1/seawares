// Goods made from other goods. Some islands grow sugar cane and sell its molasses; elsewhere distilleries turn that into rum.
// Smithies forge tools from iron and timber brought in from other islands.
// Settled after the rest of the world and without its random numbers, so that older saves keep their islands and towns.
import { IRON, MOLASSES, RUM, TOOLS } from '../config.js';
import { h2 } from '../random.js';
import { sampleHf } from './terrain.js';
import { applyTown } from './growth.js';

const TYPE = { [MOLASSES]: 'plantation', [RUM]: 'distillery', [TOOLS]: 'smithy' };
/** Clear, dry ground near a port, away from its streets. */
function site(p, g, near) {
  const busy = [...p.plan.lots, ...p.plan.fields, ...p.plan.roads.flatMap(r => r.pts.map(([x, y]) => ({ x, y })))];
  let best = null, least = 1e9;
  for (let i = 0; i < 240; i++) {
    const a = h2(i, g * 100 + 1) * Math.PI * 2, d = Math.sqrt(h2(i, g * 100 + 2)) * p.island.r, x = p.island.x + Math.cos(a) * d, y = p.island.y + Math.sin(a) * d;
    if ([[0, 0], [30, 0], [-30, 0], [0, 30], [0, -30]].some(([u, v]) => { const h = sampleHf(x + u, y + v); return h < 0.22 || h > 0.72; })) continue;
    if (busy.some(b => Math.hypot(b.x - x, b.y - y) < 48) || p.landmarks.some(l => Math.hypot(l.x - x, l.y - y) < 80)) continue;
    const far = Math.abs(Math.hypot(p.x - x, p.y - y) - near);
    if (far < least) { least = far; best = { type: TYPE[g], x, y, h: sampleHf(x, y), ang: h2(i, 9) * Math.PI * 2 }; }
  }
  return best;
}
function establish(p, g) {
  p.produces = [...p.produces, g];
  const lm = site(p, g, g === MOLASSES ? 220 : 110);
  if (!lm) return;
  p.landmarks.push(lm);
  p.island.details = p.island.details.filter(d => Math.hypot(d.x - lm.x, d.y - lm.y) > 42);
}
export function settleIndustry(ports) {
  const order = ports.map((p, i) => ({ p, luck: h2(i, 4111) })).filter(o => !o.p.pirate).sort((a, b) => a.luck - b.luck).map(o => o.p);
  // Cane wants warm low land; distillers settled in busy harbours, close to buyers, barrels and firewood
  const cane = [...order].sort((a, b) => /lowland/.test(b.biome) - /lowland/.test(a.biome)).slice(0, Math.max(1, Math.round(order.length / 4)));
  const stills = order.filter(p => !cane.includes(p)).sort((a, b) => b.size - a.size).slice(0, Math.max(1, Math.round(order.length / 5)));
  // Smiths worked where people were building and ships called, and bought their iron in bars from the islands that smelt it
  const free = order.filter(p => !cane.includes(p) && !stills.includes(p));
  const smiths = free.sort((a, b) => a.produces.includes(IRON) - b.produces.includes(IRON) || b.size - a.size).slice(0, Math.max(1, Math.round(order.length / 5)));
  cane.forEach(p => establish(p, MOLASSES));
  stills.forEach(p => establish(p, RUM));
  smiths.forEach(p => establish(p, TOOLS));
  for (const p of ports) if (!p.pirate) {
    applyTown(p);
    for (const g of [MOLASSES, RUM, TOOLS]) p.stock[g] = p.natural[g];
  }
}
