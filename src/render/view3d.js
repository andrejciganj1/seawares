// Fetches the 3D world before the voyage begins. If this browser cannot draw it, the player is told instead of facing an empty sea.
import { state } from '../state.js';

/**
 * `sea()` draws the view while sailing and `chart()` the chart on its table. `vista(…)` draws the world from eye level, for the
 * spyglass and the harbour, and `room(canvas, name, port)` the market, tavern or shipyard.
 */
export const view3d = { sea: null, chart: null, vista: null, room: null };

/** Resolves to whether the 3D world is ready. Tests, which have no graphics, put a stand-in in SEAWARES_VIEW. */
export async function loadView() {
  try { Object.assign(view3d, globalThis.SEAWARES_VIEW ?? await import('../render3d/world.js')); return true; } catch (err) { console.error(err); return false; }
}
/** Ships as `vista` wants them. */
export const asSeen = s => ({ ref: s, x: s.x, y: s.y, a: s.a, kind: s.kind === 'player' && state.ship !== 'sloop' ? state.ship : s.kind, sails: s.sailNow > 0.7 ? 2 : s.sailNow > 0.25 ? 1 : 0, bob: Math.sin(state.time * 1.6 + s.x) * 0.5 });
