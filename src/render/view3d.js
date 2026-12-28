// Switches between the painted 2D views and the 3D world. The 3D code, and the library under it, is only fetched when wanted.
const KEY = 'tw_view3d';
export const view3d = { on: false, sea: null, vista: null };

export function wants3d() {
  const asked = new URLSearchParams(location.search).get('3d');
  if (asked !== null) return asked !== '0';
  try { return (localStorage.getItem(KEY) ?? (globalThis.SEAWARES_3D ? '1' : '0')) === '1'; } catch { return !!globalThis.SEAWARES_3D; }
}
/** Turn the 3D world on or off. Resolves to whether it is on, which is false when the browser cannot draw it. */
export async function show3d(on) {
  if (on && !view3d.sea) {
    try { Object.assign(view3d, await import('../render3d/world.js')); } catch (err) { console.error(err); on = false; }
  }
  view3d.on = on;
  try { localStorage.setItem(KEY, on ? '1' : '0'); } catch {}
  return on;
}
