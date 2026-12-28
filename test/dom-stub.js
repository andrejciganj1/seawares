// Minimal browser stand-in so the game can run headless under `node --test`.
const noop = () => {};
const ctx2d = () => new Proxy({}, {
  get(t, k) {
    if (k in t) return t[k];
    if (k === 'createImageData') return (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
    if (k === 'measureText') return () => ({ width: 10 });
    if (/^create.*Gradient$/.test(k)) return () => ({ addColorStop: noop });
    return noop;
  },
});
function element() {
  const ctx = ctx2d();
  return {
    style: {}, dataset: {}, width: 0, height: 0, textContent: '', innerHTML: '', className: '',
    listeners: {},
    getContext: () => ctx,
    addEventListener(type, fn) { this.listeners[type] = fn; },
    querySelector: () => null, querySelectorAll: () => [], contains: () => false, blur: noop, focus: noop,
  };
}

export function installDom({ search = '?seed=42', randomSeed = 1 } = {}) {
  const elements = {}, listeners = {}, frames = [];
  const storage = () => {
    const m = new Map();
    return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear() };
  };
  let r = randomSeed;
  Math.random = () => { r = (Math.imul(r, 1103515245) + 12345) & 0x7fffffff; return r / 0x80000000; };
  const g = {
    SEAWARES_VIEW: { sea: noop, chart: noop, room: noop, vista: () => ({ project: () => [0, 0, 1] }) },
    window: globalThis, innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1,
    document: { getElementById: id => elements[id] ??= element(), createElement: element, activeElement: null, body: { classList: { toggle: noop } }, addEventListener: (t, f) => { (listeners[t] ??= []).push(f); }, visibilityState: 'visible' },
    location: { search, pathname: '/', href: '', assign(u) { this.href = u; } },
    localStorage: storage(), sessionStorage: storage(),
    Image: class { set src(v) { this._src = v; } },
    addEventListener: (t, f) => { (listeners[t] ??= []).push(f); },
    requestAnimationFrame: f => { frames.push(f); return frames.length; },
  };
  for (const [k, v] of Object.entries(g)) Object.defineProperty(globalThis, k, { value: v, writable: true, configurable: true });
  const every = globalThis.setInterval;
  globalThis.setInterval = (...a) => every(...a).unref(); // let the test process exit
  let now = performance.now();
  return {
    elements,
    emit: (t, e = {}) => (listeners[t] ?? []).forEach(f => f({ preventDefault: noop, ...e })),
    key(k) { this.emit('keydown', { key: k }); },
    keyUp(k) { this.emit('keyup', { key: k }); },
    step(n = 1, ms = 1000 / 64) { for (let i = 0; i < n; i++) { now += ms; frames.splice(0).forEach(f => f(now)); } },
  };
}
