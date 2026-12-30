// How finely the 3D picture is drawn. Left on Auto it follows the machine: when frames come too slowly the picture is made a step
// simpler, and when there is time to spare a step finer is tried. Each view has its own level, as the harbour costs more than the sea.

/** `scale` is the sharpness of the 3D picture (names and instruments stay sharp), `shadow` the side of the shadow map or 0 for
 *  none, `every` how many frames a shadow is kept, and `detail` the finest grade of model used, see render/parts.js. */
export const LEVELS = [
  { scale: 0.5, shadow: 0, every: 1, detail: 0 },
  { scale: 0.6, shadow: 1024, every: 4, detail: 0 },
  { scale: 0.8, shadow: 1024, every: 3, detail: 1 },
  { scale: 1, shadow: 2048, every: 2, detail: 2 },
];
const BEST = LEVELS.length - 1;
export const MODES = { auto: 'Auto', high: 'High', medium: 'Medium', low: 'Low' };
const FIXED = { high: 3, medium: 2, low: 1 };
const KEY = 'tw_graphics';

const SLOW = 45, EASY = 50;   // frames a second below which the picture gets simpler, and above which a finer one is tried
const LOOK = 1.5, SETTLE = 0.6; // seconds of frames each decision rests on, and left out after a change
const TRY = 15, TRY_MAX = 240;  // seconds before trying a finer picture; twice as long after each try that was too much
const GIVE_UP = 600;            // seconds to leave things alone when a simpler picture turned out not to help

let mode = 'auto', view = '', views = {}, frames = 0, time = 0, settle = 3, clock = 0;
const fresh = level => ({ level, trying: false, wait: TRY, next: TRY, from: null, rest: 0 });
const now = () => views[view] ??= fresh(Math.min(BEST, ...Object.values(views).map(v => v.level))); // a view not seen yet starts like the hardest so far

/** What to draw with at the moment. */
export const picture = () => LEVELS[mode === 'auto' ? now().level : FIXED[mode]];
export const graphicsMode = () => mode;

function keep() { try { localStorage.setItem(KEY, JSON.stringify({ mode, levels: Object.fromEntries(Object.entries(views).filter(([k]) => k).map(([k, v]) => [k, v.level])) })); } catch {} }
export function loadGraphics() {
  mode = 'auto'; view = ''; views = {}; frames = time = clock = 0; settle = 3;
  try {
    const d = JSON.parse(localStorage.getItem(KEY));
    if (Object.hasOwn(MODES, d?.mode)) mode = d.mode;
    for (const [k, l] of Object.entries(d?.levels ?? {})) if (LEVELS[l]) views[k] = fresh(l);
  } catch {}
}
export function nextGraphics() { const all = Object.keys(MODES); mode = all[(all.indexOf(mode) + 1) % all.length]; look(); keep(); return mode; }

function look() { frames = time = 0; settle = SETTLE; }
function change(v, level) { v.level = level; look(); keep(); }

/** Call for every frame with the seconds since the last one and the name of the view it showed. */
export function noteFrame(dt, name) {
  clock += dt;
  if (name !== view) { view = name; settle = Math.max(settle, SETTLE); frames = time = 0; }
  if (mode !== 'auto') return;
  if (dt > 1) return look(); // the tab was in the background, or the computer asleep
  if (settle > 0) { settle -= dt; return; }
  frames++; time += dt;
  if (time < LOOK) return;
  const fps = frames / time, v = now();
  frames = time = 0;
  if (fps < SLOW) {
    if (clock < v.rest) return;
    if (v.trying) { v.trying = false; v.wait = Math.min(TRY_MAX, v.wait * 2); v.next = clock + v.wait; return change(v, v.level - 1); }
    if (v.level > 0) { v.from ??= { fps, level: v.level }; v.next = clock + v.wait; return change(v, Math.max(0, v.level - (fps < 20 ? 2 : 1))); }
    // As simple as it gets and hardly any faster: something else holds the frames back, such as a power saver, so give the picture back
    if (v.from && fps < v.from.fps * 1.15) { v.rest = clock + GIVE_UP; change(v, v.from.level); }
    v.from = null;
    return;
  }
  v.from = null;
  if (v.trying) { v.trying = false; v.wait = TRY; v.next = clock + TRY; }
  else if (fps >= EASY && v.level < BEST && clock >= v.next) { v.trying = true; change(v, v.level + 1); }
}
