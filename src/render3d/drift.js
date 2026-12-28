// How far the wind has carried the sea's pattern. The wind keeps turning, so this has to be added up step by step:
// working it out afresh from the present wind would swing the whole sea around whenever the wind turned a little.
import { state } from '../state.js';

const SPEED = 4, TURN = 0.35, FADE = 6; // world units a second; wind shift the crests ignore; seconds to redraw them after that
export const drift = { x: 0, y: 0, from: null, to: 0, blend: 1 };
let last = 0;
export function tendDrift() {
  let dt = state.time - last;
  last = state.time;
  if (Math.abs(dt) > 1) dt = 0; // a voyage was loaded
  drift.x += Math.cos(state.windA) * SPEED * dt; drift.y += Math.sin(state.windA) * SPEED * dt;
  if (drift.from === null) drift.from = drift.to = state.windA;
  drift.blend = Math.min(1, Math.max(0, drift.blend + dt / FADE));
  if (drift.blend === 1 && 1 - Math.cos(state.windA - drift.to) > 1 - Math.cos(TURN)) { drift.from = drift.to; drift.to = state.windA; drift.blend = 0; }
  return drift;
}
