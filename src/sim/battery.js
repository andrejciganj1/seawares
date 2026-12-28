// The harbour batteries a player can pay for: shore guns that fire on raiders within reach.
import { BALL_V } from '../config.js';
import { dist } from '../util.js';
import { ships, balls, parts } from '../state.js';
import { audio } from '../audio.js';
import { ports } from '../world/ports.js';
import { hasWork } from '../world/growth.js';

export const BATTERY_R = 720;
const RELOAD_T = 3.5, GUNS = 3;
const guns = new Map(); // port -> its battery, as an owner for the shot it fires

export function updateBatteries(dt) {
  for (const p of ports) {
    if (!hasWork(p, 'battery')) continue;
    let b = guns.get(p);
    if (!b) { const l = p.plan.lots.find(q => q.fund === 'battery') ?? p; guns.set(p, b = { kind: 'battery', x: l.x, y: l.y, wait: 0 }); }
    b.wait -= dt;
    if (b.wait > 0) continue;
    let t = null, reach = BATTERY_R;
    // A named captain is left to whoever took the bounty, as the wardens do
    for (const s of ships) if (s.kind === 'raider' && !s.dead && !s.captain && dist(s, b) < reach) { t = s; reach = dist(s, b); }
    if (!t) { b.wait = 0.5; continue; }
    b.wait = RELOAD_T;
    const fly = reach / BALL_V, a = Math.atan2(t.y + Math.sin(t.a) * t.v * fly - b.y, t.x + Math.cos(t.a) * t.v * fly - b.x);
    for (let i = 0; i < GUNS; i++) {
      const d = a + (Math.random() - 0.5) * 0.05;
      balls.push({ x: b.x, y: b.y, vx: Math.cos(d) * BALL_V, vy: Math.sin(d) * BALL_V, life: (reach + 60) / BALL_V, owner: b, lob: true });
      parts.push({ x: b.x + Math.cos(d) * 12, y: b.y + Math.sin(d) * 12, vx: Math.cos(d) * 26, vy: Math.sin(d) * 26, life: 0.8, max: 0.8, r: 6, col: '230,230,230' });
    }
    audio.cannon(b.x, b.y, GUNS);
  }
}
