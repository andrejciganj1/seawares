(() => {
'use strict';

// ---------- constants ----------
const WORLD = 19200;         // world size in px
const RES = 8;               // terrain resolution (px per terrain texel)
const TW = WORLD / RES;      // terrain texels per side (2400x2400 — same memory/CPU!)
const NAV = 120;             // nav grid cell size
const NW = WORLD / NAV;      // nav cells per side (160x160)
const TAU = Math.PI * 2;
const RELOAD = 2.6, BALL_V = 430, BALL_LIFE = 0.85, BALL_DMG = 7;
const HARBOUR_R = 320;
const ZOOM = 1.45;
const N_TRADERS = 100, N_RAIDERS = 24, N_WARDENS = 12;

const GOODS = [
  { n: 'Grain', base: 10 }, { n: 'Timber', base: 14 }, { n: 'Salt', base: 18 },
  { n: 'Cloth', base: 30 }, { n: 'Iron', base: 38 }, { n: 'Tea', base: 45 },
  { n: 'Spice', base: 60 }, { n: 'Pearls', base: 120 },
];
const G = GOODS.length;
const PORT_NAMES = ['Saltmere', 'Coral Hollow', "Gull's Rest", 'Brinewick', 'Port Amberly', 'Tidewatch',
  'Marrow Bay', 'Kelp Landing', 'Stormhaven', 'Windlass', 'Pelican Quay', 'Lanternreach',
  'Driftwood Cove', 'Farwater', 'Oystergate', 'Mistral Point', 'Sandspur', 'Hightide', 'Anchorfall', 'Reefside'];

const $ = id => document.getElementById(id);
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// ---------- seeded random + noise ----------
const params = new URLSearchParams(location.search);
const SEED = (parseInt(params.get('seed'), 10) || Math.floor(Math.random() * 1e9)) >>> 0;
let rs = SEED;
function rnd() {
  rs = (rs + 0x6D2B79F5) | 0;
  let t = Math.imul(rs ^ (rs >>> 15), 1 | rs);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function h2(ix, iy) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + SEED) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function vnoise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = h2(ix, iy), b = h2(ix + 1, iy), c = h2(ix, iy + 1), d = h2(ix + 1, iy + 1);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}
const fbm = (x, y) => vnoise(x, y) * 0.55 + vnoise(x * 2.1, y * 2.1) * 0.3 + vnoise(x * 4.3, y * 4.3) * 0.15;

// ---------- audio ----------
const audio = (() => {
  let ac = null, master = null, noiseBuf = null, oceanGain = null, oceanFilt = null, wakeGain = null, rainGain = null, galeGain = null;
  let muted = false;
  try { muted = localStorage.getItem('tw_muted') === '1'; } catch {}
  const lastAt = {};
  const muteBtn = $('mute');
  const syncBtn = () => { if (muteBtn) muteBtn.textContent = muted ? 'Sound: OFF' : 'Sound: ON'; };
  syncBtn();

  function init() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ac = new Ctx();
    master = ac.createGain();
    master.gain.value = muted ? 0 : 0.7;
    master.connect(ac.destination);

    // 2s white noise buffer reused by all SFX and ambient ocean
    const len = ac.sampleRate * 2;
    noiseBuf = ac.createBuffer(1, len, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    // Continuous ambient ocean + gentle wave LFO
    const ocean = ac.createBufferSource();
    ocean.buffer = noiseBuf; ocean.loop = true;
    oceanFilt = ac.createBiquadFilter();
    oceanFilt.type = 'lowpass'; oceanFilt.frequency.value = 260; oceanFilt.Q.value = 0.7;
    const lfo = ac.createOscillator();
    const lfoGain = ac.createGain();
    lfo.frequency.value = 0.14; lfoGain.gain.value = 90;
    lfo.connect(lfoGain); lfoGain.connect(oceanFilt.frequency);
    oceanGain = ac.createGain(); oceanGain.gain.value = 0.055;
    ocean.connect(oceanFilt); oceanFilt.connect(oceanGain); oceanGain.connect(master);
    ocean.start(); lfo.start();

    // Subtle bow-wake water rush tied to ship speed
    const wake = ac.createBufferSource();
    wake.buffer = noiseBuf; wake.loop = true;
    const wakeFilt = ac.createBiquadFilter();
    wakeFilt.type = 'bandpass'; wakeFilt.frequency.value = 620; wakeFilt.Q.value = 0.9;
    wakeGain = ac.createGain(); wakeGain.gain.value = 0;
    wake.connect(wakeFilt); wakeFilt.connect(wakeGain); wakeGain.connect(master);
    wake.start();

    // Storm rain & howling gale layers (quiet until entering a storm)
    const rain = ac.createBufferSource();
    rain.buffer = noiseBuf; rain.loop = true;
    const rainFilt = ac.createBiquadFilter();
    rainFilt.type = 'bandpass'; rainFilt.frequency.value = 1650; rainFilt.Q.value = 0.6;
    rainGain = ac.createGain(); rainGain.gain.value = 0;
    rain.connect(rainFilt); rainFilt.connect(rainGain); rainGain.connect(master);
    rain.start();

    const gale = ac.createBufferSource();
    gale.buffer = noiseBuf; gale.loop = true;
    const galeFilt = ac.createBiquadFilter();
    galeFilt.type = 'bandpass'; galeFilt.frequency.value = 420; galeFilt.Q.value = 3.2;
    const gLfo = ac.createOscillator(), gLfoGain = ac.createGain();
    gLfo.frequency.value = 0.22; gLfoGain.gain.value = 140;
    gLfo.connect(gLfoGain); gLfoGain.connect(galeFilt.frequency);
    galeGain = ac.createGain(); galeGain.gain.value = 0;
    gale.connect(galeFilt); galeFilt.connect(galeGain); galeGain.connect(master);
    gale.start(); gLfo.start();
  }

  function toggleMute() {
    init();
    muted = !muted;
    try { localStorage.setItem('tw_muted', muted ? '1' : '0'); } catch {}
    if (master && ac) master.gain.setTargetAtTime(muted ? 0 : 0.7, ac.currentTime, 0.04);
    syncBtn();
  }
  if (muteBtn) muteBtn.addEventListener('click', () => { toggleMute(); muteBtn.blur(); });

  function ready(tag, minGap = 0) {
    if (!ac || muted || ac.state !== 'running') return false;
    if (minGap > 0) {
      const t = ac.currentTime;
      if (lastAt[tag] && t - lastAt[tag] < minGap) return false;
      lastAt[tag] = t;
    }
    return true;
  }

  function spatial(x, y, maxD = 1200) {
    if (!player) return null;
    const d = Math.hypot(x - player.x, y - player.y);
    if (d >= maxD) return null;
    const v = Math.pow(1 - d / maxD, 1.8);
    const pan = clamp((x - player.x) / 650, -0.85, 0.85);
    return { v, pan };
  }

  function route(pan) {
    if (ac.createStereoPanner) {
      const p = ac.createStereoPanner();
      p.pan.value = pan;
      p.connect(master);
      return p;
    }
    return master;
  }

  function noiseBurst(t, dur, freq, q, type, gainPeak, dest) {
    const src = ac.createBufferSource();
    src.buffer = noiseBuf;
    const f = ac.createBiquadFilter();
    f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(dest);
    src.start(t, Math.random() * 1.2, dur + 0.05);
    return { f, g };
  }

  function tone(t, dur, f0, f1, type, gainPeak, dest) {
    const o = ac.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainPeak, t + Math.min(0.01, dur * 0.15));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function cannon(x, y, count = 1) {
    if (!ready('cannon', 0.03)) return;
    const sp = spatial(x, y, 1400);
    if (!sp) return;
    const dest = route(sp.pan);
    const shots = Math.min(3, Math.max(1, Math.ceil(count / 2)));
    const baseV = sp.v * (0.28 + Math.min(0.18, count * 0.03));
    for (let i = 0; i < shots; i++) {
      const t = ac.currentTime + i * (0.028 + Math.random() * 0.025);
      const jitter = 0.9 + Math.random() * 0.2;
      tone(t, 0.24, 130 * jitter, 34, 'triangle', baseV * 0.9, dest);
      const n = noiseBurst(t, 0.42, 720 * jitter, 0.8, 'lowpass', baseV * 0.75, dest);
      n.f.frequency.exponentialRampToValueAtTime(110, t + 0.42);
    }
  }

  function hit(x, y, isPlayer) {
    if (!ready('hit', 0.035)) return;
    const sp = spatial(x, y, 1200);
    if (!sp) return;
    const dest = route(sp.pan);
    const t = ac.currentTime;
    const v = sp.v * (isPlayer ? 0.36 : 0.22);
    tone(t, 0.12, isPlayer ? 170 : 230, 65, 'sawtooth', v * 0.55, dest);
    noiseBurst(t, 0.16, 1100, 1.4, 'bandpass', v * 0.9, dest);
  }

  function splash(x, y) {
    if (!ready('splash', 0.05)) return;
    const sp = spatial(x, y, 900);
    if (!sp) return;
    const dest = route(sp.pan);
    const t = ac.currentTime;
    const n = noiseBurst(t, 0.26, 950, 1.2, 'bandpass', sp.v * 0.14, dest);
    n.f.frequency.exponentialRampToValueAtTime(280, t + 0.26);
  }

  function sink(x, y, isPlayer) {
    if (!ready('sink', 0.05)) return;
    const sp = spatial(x, y, 1500);
    if (!sp) return;
    const dest = route(sp.pan);
    const t = ac.currentTime;
    const v = sp.v * (isPlayer ? 0.45 : 0.34);
    tone(t, 0.55, 110, 26, 'triangle', v, dest);
    const n = noiseBurst(t, 0.85, 650, 0.7, 'lowpass', v * 0.85, dest);
    n.f.frequency.exponentialRampToValueAtTime(90, t + 0.85);
    noiseBurst(t + 0.12, 0.5, 1200, 1.5, 'bandpass', v * 0.45, dest);
  }

  function sail(level, up) {
    if (!ready('sail', 0.05)) return;
    const t = ac.currentTime;
    const f0 = up ? 320 + level * 140 : 520;
    const f1 = up ? f0 * 1.45 : 220;
    const n = noiseBurst(t, 0.32, f0, 1.3, 'bandpass', 0.13, master);
    n.f.frequency.exponentialRampToValueAtTime(f1, t + 0.32);
  }

  function dock() {
    if (!ready('dock', 0.1)) return;
    const t = ac.currentTime;
    // Warm brass harbour bell
    tone(t, 0.85, 523, 520, 'sine', 0.13, master);
    tone(t, 0.6, 1046, 1042, 'sine', 0.06, master);
    tone(t, 0.35, 1578, 1570, 'triangle', 0.03, master);
  }

  function coin(selling) {
    if (!ready('coin', 0.04)) return;
    const t = ac.currentTime;
    const f1 = selling ? 1320 : 1040;
    const f2 = selling ? 1760 : 880;
    tone(t, 0.11, f1, f1, 'sine', 0.11, master);
    tone(t + 0.06, 0.14, f2, f2, 'sine', 0.1, master);
  }

  function upgrade(isUpgrade) {
    if (!ready('upg', 0.05)) return;
    const t = ac.currentTime;
    if (isUpgrade) {
      [523, 659, 784].forEach((f, i) => tone(t + i * 0.065, 0.24, f, f, 'triangle', 0.11, master));
    } else {
      // Repair hammer thuds
      tone(t, 0.09, 210, 110, 'triangle', 0.14, master);
      tone(t + 0.11, 0.09, 240, 120, 'triangle', 0.14, master);
    }
  }

  function salvage(isGold) {
    if (isGold) return coin(true);
    if (!ready('salvage', 0.05)) return;
    const t = ac.currentTime;
    tone(t, 0.1, 260, 180, 'triangle', 0.12, master);
    tone(t + 0.05, 0.18, 660, 880, 'sine', 0.09, master);
  }

  function warn() {
    if (!ready('warn', 0.25)) return;
    const t = ac.currentTime;
    tone(t, 0.22, 220, 175, 'sawtooth', 0.06, master);
  }

  function gull(pan = 0, closeness = 1) {
    if (!ready('gull', 1.8)) return;
    const dest = route(clamp(pan + (Math.random() - 0.5) * 0.3, -0.85, 0.85));
    const cries = Math.random() < 0.35 ? 1 : Math.random() < 0.75 ? 2 : 3;
    const baseF = 1650 + Math.random() * 520;
    const vol = (0.022 + Math.random() * 0.02) * clamp(closeness, 0.35, 1);
    let t = ac.currentTime;
    for (let i = 0; i < cries; i++) {
      const dur = 0.28 + Math.random() * 0.14;
      const f = baseF * (1 - i * 0.065) * (0.96 + Math.random() * 0.08);
      const o = ac.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f * 0.86, t);
      o.frequency.exponentialRampToValueAtTime(f * 1.18, t + dur * 0.24);
      o.frequency.exponentialRampToValueAtTime(f * 0.72, t + dur);

      const vib = ac.createOscillator();
      const vibG = ac.createGain();
      vib.frequency.value = 30 + Math.random() * 14;
      vibG.gain.value = 28 + Math.random() * 24;
      vib.connect(vibG); vibG.connect(o.frequency);

      const bp = ac.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = f * 1.05; bp.Q.value = 2.4;

      const g = ac.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(vol, t + dur * 0.2);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

      o.connect(bp); bp.connect(g); g.connect(dest);
      o.start(t); o.stop(t + dur + 0.02);
      vib.start(t); vib.stop(t + dur + 0.02);
      t += dur + 0.09 + Math.random() * 0.12;
    }
  }

  function spyglass(on) {
    if (!ready('spy', 0.06)) return;
    const t = ac.currentTime;
    const n = noiseBurst(t, 0.14, on ? 700 : 1100, 2.2, 'bandpass', 0.08, master);
    n.f.frequency.exponentialRampToValueAtTime(on ? 1500 : 520, t + 0.14);
    tone(t + 0.06, 0.07, on ? 620 : 480, on ? 760 : 380, 'triangle', 0.06, master);
  }

  function chart() {
    if (!ready('chart', 0.08)) return;
    const t = ac.currentTime;
    const n = noiseBurst(t, 0.22, 1800, 1.1, 'bandpass', 0.09, master);
    n.f.frequency.exponentialRampToValueAtTime(900, t + 0.22);
  }

  function anchor(drop) {
    if (!ready('anchor', 0.15)) return;
    const t = ac.currentTime;
    if (drop) {
      // Metallic chain rattle + deep splash
      for (let i = 0; i < 6; i++) {
        const ti = t + i * 0.032;
        tone(ti, 0.045, 760 + (i % 2) * 180 + Math.random() * 90, 420, 'square', 0.04, master);
      }
      const n = noiseBurst(t + 0.19, 0.34, 780, 1.1, 'bandpass', 0.18, master);
      n.f.frequency.exponentialRampToValueAtTime(190, t + 0.53);
      tone(t + 0.19, 0.16, 150, 58, 'sine', 0.14, master);
    } else {
      // Slower capstan/chain clicks weighing anchor
      for (let i = 0; i < 5; i++) {
        const ti = t + i * 0.068;
        tone(ti, 0.055, 420 + i * 55, 300 + i * 40, 'triangle', 0.075, master);
      }
    }
  }

  function thunder(x, y) {
    if (!ready('thunder', 1.6)) return;
    const sp = spatial(x, y, 3600);
    if (!sp) return;
    const dest = route(sp.pan);
    const delay = 0.15 + (1 - sp.v) * 1.05;
    const t = ac.currentTime + delay;
    const v = 0.14 + sp.v * 0.34;
    // Deep sub-boom + rolling rumble bursts
    tone(t, 0.85, 68, 28, 'triangle', v * 0.75, dest);
    const r1 = noiseBurst(t, 1.5, 220, 0.6, 'lowpass', v * 0.85, dest);
    r1.f.frequency.exponentialRampToValueAtTime(75, t + 1.5);
    const r2 = noiseBurst(t + 0.32, 1.8, 175, 0.7, 'lowpass', v * 0.6, dest);
    r2.f.frequency.exponentialRampToValueAtTime(60, t + 2.1);
  }

  // Procedural tavern sea-shanty / jig (D Dorian plucked lute + gentle bass)
  let shantyTimer = null, shantyStep = 0, shantyIdx = 0;
  const SHANTIES = [
    // Classic lively 6/8 tavern jig in D Dorian (Hz, 0 = rest)
    {
      tempo: 195,
      mel: [293.7, 349.2, 440, 440, 493.9, 440, 392, 349.2, 329.6, 293.7, 329.6, 349.2,
            293.7, 349.2, 440, 523.3, 587.3, 523.3, 440, 392, 349.2, 329.6, 293.7, 0],
      bas: [146.8, 0, 0, 146.8, 0, 0, 130.8, 0, 0, 130.8, 0, 0,
            146.8, 0, 0, 174.6, 0, 0, 130.8, 0, 0, 146.8, 0, 0],
    },
    // Warm sway sea-shanty in A minor
    {
      tempo: 225,
      mel: [220, 261.6, 329.6, 329.6, 392, 329.6, 293.7, 261.6, 293.7, 329.6, 261.6, 220,
            220, 329.6, 392, 440, 392, 329.6, 293.7, 261.6, 246.9, 220, 220, 0],
      bas: [110, 0, 0, 110, 0, 0, 98, 0, 0, 110, 0, 0,
            110, 0, 0, 130.8, 0, 0, 98, 0, 0, 110, 0, 0],
    },
  ];

  function pluck(t, freq, dur, vol) {
    const o = ac.createOscillator(), o2 = ac.createOscillator();
    o.type = 'triangle'; o2.type = 'sine';
    o.frequency.setValueAtTime(freq, t);
    o2.frequency.setValueAtTime(freq * 2, t);
    const f = ac.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.setValueAtTime(freq * 4.5, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(300, freq * 1.4), t + dur);
    const g = ac.createGain(), g2 = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g2.gain.value = 0.25;
    o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.02); o2.start(t); o2.stop(t + dur + 0.02);
  }

  function startTavernMusic(nextTune = false) {
    init();
    if (nextTune) shantyIdx = (shantyIdx + 1) % SHANTIES.length;
    if (shantyTimer) { clearInterval(shantyTimer); shantyTimer = null; }
    shantyStep = 0;
    const sh = SHANTIES[shantyIdx];
    const tick = () => {
      if (!ac || muted || ac.state !== 'running') return;
      const t = ac.currentTime;
      const m = sh.mel[shantyStep % sh.mel.length];
      const b = sh.bas[shantyStep % sh.bas.length];
      if (m > 0) pluck(t, m, 0.34, 0.068);
      if (b > 0) {
        pluck(t, b, 0.45, 0.055);
        tone(t, 0.08, 92, 46, 'sine', 0.045, master); // soft bodhran beat
      }
      shantyStep++;
    };
    tick();
    shantyTimer = setInterval(tick, sh.tempo);
  }

  function stopTavernMusic() {
    if (shantyTimer) { clearInterval(shantyTimer); shantyTimer = null; }
  }

  function updateAmbient(speed, isDocked, stormInt = 0) {
    if (!ac || ac.state !== 'running' || !oceanGain || !wakeGain) return;
    const t = ac.currentTime;
    const spd = clamp(Math.abs(speed) / 58, 0, 1);
    const st = clamp(stormInt, 0, 1);
    oceanGain.gain.setTargetAtTime((isDocked ? 0.032 : 0.052 + spd * 0.02) + st * 0.045, t, 0.25);
    wakeGain.gain.setTargetAtTime(isDocked ? 0 : spd * 0.045, t, 0.15);
    if (rainGain) rainGain.gain.setTargetAtTime(st * (isDocked ? 0.045 : 0.095), t, 0.3);
    if (galeGain) galeGain.gain.setTargetAtTime(st * st * (isDocked ? 0.025 : 0.065), t, 0.35);
  }

  return { init, toggleMute, cannon, hit, splash, sink, sail, dock, coin, upgrade, salvage, warn, gull, spyglass, chart, anchor, thunder, startTavernMusic, stopTavernMusic, updateAmbient };
})();

// ---------- world generation ----------
const islands = [];
for (let tries = 0; tries < 12000 && islands.length < 26; tries++) {
  const r = 270 + rnd() * 420;
  const m = r * 1.15 + 320;
  const x = m + rnd() * (WORLD - 2 * m), y = m + rnd() * (WORLD - 2 * m);
  if (islands.every(o => Math.hypot(o.x - x, o.y - y) > o.r + r + 1500)) islands.push({ x, y, r });
}

const hf = new Float32Array(TW * TW).fill(-1);
const land = new Uint8Array(TW * TW);
for (const is of islands) {
  const R = is.r * 1.25;
  const x0 = Math.max(0, Math.floor((is.x - R) / RES)), x1 = Math.min(TW - 1, Math.ceil((is.x + R) / RES));
  const y0 = Math.max(0, Math.floor((is.y - R) / RES)), y1 = Math.min(TW - 1, Math.ceil((is.y + R) / RES));
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
    const v = 1 - Math.hypot(tx * RES - is.x, ty * RES - is.y) / is.r;
    const i = ty * TW + tx;
    if (v > hf[i]) hf[i] = v;
  }
}
{
  // Finalize perturbed heightfield & land mask (high-res painterly terrain is baked lazily per island)
  for (let ty = 0; ty < TW; ty++) for (let tx = 0; tx < TW; tx++) {
    const i = ty * TW + tx;
    let h = hf[i];
    if (h > -0.28) {
      const wx = tx * RES, wy = ty * RES;
      const n1 = fbm(wx / 260, wy / 260) - 0.5;
      const ridge = 1 - Math.abs(vnoise(wx / 170 + 13, wy / 170 + 29) * 2 - 1);
      h += n1 * 0.54 + (h > 0.35 ? (ridge - 0.5) * 0.16 : 0);
      hf[i] = h;
    }
    if (h > 0.18) land[i] = 1;
  }
}

function sampleHf(wx, wy) {
  const fx = clamp(wx / RES, 0, TW - 1.001), fy = clamp(wy / RES, 0, TW - 1.001);
  const x0 = fx | 0, y0 = fy | 0, tx = fx - x0, ty = fy - y0;
  const i = y0 * TW + x0;
  const a = hf[i] + (hf[i + 1] - hf[i]) * tx;
  const b = hf[i + TW] + (hf[i + TW + 1] - hf[i + TW]) * tx;
  return a + (b - a) * ty;
}

function bakeIslandTerrain(is) {
  const step = 2; // 4x sharper than RES=8 (2 world px per texel)
  const R = is.r * 1.28, x0 = is.x - R, y0 = is.y - R;
  const sz = Math.ceil((R * 2) / step);
  const tc = document.createElement('canvas');
  tc.width = tc.height = sz;
  const g = tc.getContext('2d');
  const img = g.createImageData(sz, sz), px = img.data;
  const lerp = (a, b, t) => a + (b - a) * t;
  for (let py = 0; py < sz; py++) {
    const wy = y0 + py * step;
    for (let px_ = 0; px_ < sz; px_++) {
      const wx = x0 + px_ * step;
      const o = (py * sz + px_) * 4;
      const hBase = sampleHf(wx, wy);
      if (hBase <= -0.26) continue;
      // High-frequency coastal & painterly brush detail
      const fine = (vnoise(wx / 24, wy / 24) - 0.5) * 0.026;
      const h = hBase + fine;
      if (h <= -0.26) continue;
      const brush = (vnoise(wx / 14 + wy / 36, wy / 16 - wx / 40) - 0.5) * 20
                  + (vnoise(wx / 44, wy / 44) - 0.5) * 14
                  + (h2(px_, py) - 0.5) * 8;
      let r, gr, b;
      if (h > 0.18) {
        const hL = sampleHf(wx - 4, wy), hR = sampleHf(wx + 4, wy);
        const hU = sampleHf(wx, wy - 4), hD = sampleHf(wx, wy + 4);
        const shade = clamp((hL - hR + hU - hD) * 5.2, -0.38, 0.38);
        const steep = Math.hypot(hR - hL, hD - hU);
        const hm = h + brush * 0.00075;
        if (h < 0.192) {
          const t = (h - 0.18) / 0.012;
          r = lerp(156, 226, t); gr = lerp(134, 198, t); b = lerp(96, 140, t);
        } else if (hm < 0.225) {
          const t = clamp((hm - 0.192) / 0.033, 0, 1);
          r = lerp(226, 238, t); gr = lerp(198, 212, t); b = lerp(140, 154, t);
        } else if (hm < 0.285) {
          const t = (hm - 0.225) / 0.06;
          r = lerp(234, 142, t); gr = lerp(208, 166, t); b = lerp(148, 86, t);
        } else if (hm < 0.54) {
          const t = (hm - 0.285) / 0.255;
          r = lerp(142, 58, t); gr = lerp(166, 110, t); b = lerp(86, 60, t);
        } else if (hm < 0.78) {
          const t = (hm - 0.54) / 0.24, t2 = t * t;
          r = lerp(58, 152, t2); gr = lerp(110, 134, t2); b = lerp(60, 108, t2);
        } else {
          const t = clamp((hm - 0.78) / 0.3, 0, 1);
          r = lerp(152, 204, t); gr = lerp(134, 184, t); b = lerp(108, 152, t);
        }
        if (h > 0.30 && steep > 0.05) {
          const st = clamp((steep - 0.05) * 16, 0, 0.78);
          r = lerp(r, 140, st); gr = lerp(gr, 122, st); b = lerp(b, 98, st);
        }
        const light = 1 + shade;
        r = r * light + (shade > 0 ? shade * 38 : shade * 14) + brush * 0.7;
        gr = gr * light + (shade > 0 ? shade * 22 : shade * 6) + brush * 0.62;
        b = b * light + (shade > 0 ? -shade * 8 : -shade * 22) + brush * 0.45;
        px[o] = clamp(r, 0, 255); px[o + 1] = clamp(gr, 0, 255); px[o + 2] = clamp(b, 0, 255); px[o + 3] = 255;
      } else if (h > 0.154) {
        const t = (h - 0.154) / 0.026;
        const foam = clamp(0.3 + 0.7 * vnoise(wx / 10, wy / 10), 0, 1);
        r = lerp(74, 244, t * foam); gr = lerp(162, 238, t * foam); b = lerp(166, 220, t * foam);
        px[o] = clamp(r, 0, 255); px[o + 1] = clamp(gr, 0, 255); px[o + 2] = clamp(b, 0, 255); px[o + 3] = 255;
      } else {
        const t = clamp((h + 0.26) / 0.414, 0, 1), t2 = t * t;
        r = lerp(24, 88, t2) + brush * 0.25;
        gr = lerp(84, 174, t) + brush * 0.25;
        b = lerp(116, 172, Math.sqrt(t)) + brush * 0.2;
        const alpha = Math.round(clamp(Math.pow((h + 0.26) / 0.32, 1.15), 0, 1) * 255);
        px[o] = clamp(r, 0, 255); px[o + 1] = clamp(gr, 0, 255); px[o + 2] = clamp(b, 0, 255); px[o + 3] = alpha;
      }
    }
  }
  g.putImageData(img, 0, 0);
  is.terrain = { canvas: tc, x: x0, y: y0, size: sz * step };
}
// ---------- stylized period chart + discovery ----------
const CM = 720; // chart resolution
const parchment = document.createElement('canvas');
parchment.width = parchment.height = CM;
{
  const c = parchment.getContext('2d');
  const img = c.createImageData(CM, CM), px = img.data;
  for (let y = 0; y < CM; y++) for (let x = 0; x < CM; x++) {
    const nx = (x / CM - 0.5) * 2, ny = (y / CM - 0.5) * 2;
    const vig = Math.min(1, (nx * nx + ny * ny) * 0.42);
    const n = (fbm(x / 55, y / 55) - 0.5) * 24 + (h2(x, y) - 0.5) * 10;
    const o = (y * CM + x) * 4;
    px[o] = clamp(234 - vig * 34 + n, 0, 255);
    px[o + 1] = clamp(216 - vig * 38 + n * 0.9, 0, 255);
    px[o + 2] = clamp(178 - vig * 42 + n * 0.7, 0, 255);
    px[o + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  // Subtle rhumb lines radiating from two cartographic hubs
  c.strokeStyle = 'rgba(110, 82, 48, 0.14)';
  c.lineWidth = 0.8;
  for (const [rx, ry] of [[CM * 0.22, CM * 0.78], [CM * 0.76, CM * 0.28]]) {
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * TAU;
      c.beginPath(); c.moveTo(rx, ry); c.lineTo(rx + Math.cos(a) * CM * 1.4, ry + Math.sin(a) * CM * 1.4); c.stroke();
    }
  }
}

const chartLand = document.createElement('canvas');
chartLand.width = chartLand.height = CM;
{
  const c = chartLand.getContext('2d');
  const img = c.createImageData(CM, CM), px = img.data;
  const isLandCM = (x, y) => {
    const tx = clamp(Math.floor(x / CM * TW), 0, TW - 1), ty = clamp(Math.floor(y / CM * TW), 0, TW - 1);
    return land[ty * TW + tx] === 1;
  };
  for (let y = 0; y < CM; y++) for (let x = 0; x < CM; x++) {
    const tx = clamp(Math.floor(x / CM * TW), 0, TW - 1), ty = clamp(Math.floor(y / CM * TW), 0, TW - 1);
    const i = ty * TW + tx, h = hf[i], o = (y * CM + x) * 4;
    if (land[i]) {
      // Ink coastline if bordering water
      const edge = (x > 0 && !isLandCM(x - 1, y)) || (x < CM - 1 && !isLandCM(x + 1, y)) ||
                   (y > 0 && !isLandCM(x, y - 1)) || (y < CM - 1 && !isLandCM(x, y + 1));
      if (edge) { px[o] = 62; px[o + 1] = 42; px[o + 2] = 24; px[o + 3] = 235; }
      else {
        const shade = h > 0.65 ? -18 : h > 0.4 ? -8 : 0;
        const g = (h2(x, y) - 0.5) * 8;
        px[o] = clamp(206 + shade + g, 0, 255);
        px[o + 1] = clamp(182 + shade + g, 0, 255);
        px[o + 2] = clamp(134 + shade + g, 0, 255);
        px[o + 3] = 230;
      }
    } else if (h > -0.14) {
      // Engraved coastal water ripples
      const ring = Math.floor((0.18 - h) * 42);
      if (ring % 3 === 0) { px[o] = 88; px[o + 1] = 68; px[o + 2] = 46; px[o + 3] = 90; }
      else { px[o] = 115; px[o + 1] = 152; px[o + 2] = 164; px[o + 3] = 68; }
    } else {
      // Soft sea wash for discovered open ocean
      px[o] = 104; px[o + 1] = 144; px[o + 2] = 160; px[o + 3] = 52;
    }
  }
  c.putImageData(img, 0, 0);
  // Hand-drawn ink hill chevrons on island peaks
  c.strokeStyle = 'rgba(72, 48, 26, 0.55)';
  c.lineWidth = 1.2;
  for (const is of islands) {
    const ix = (is.x / WORLD) * CM, iy = (is.y / WORLD) * CM, r = (is.r / WORLD) * CM;
    const count = Math.max(2, Math.floor(r / 7));
    for (let k = 0; k < count; k++) {
      const ang = h2(k * 13, Math.floor(is.x)) * TAU;
      const distR = h2(k * 29, Math.floor(is.y)) * r * 0.45;
      const mx = ix + Math.cos(ang) * distR, my = iy + Math.sin(ang) * distR;
      const tx = clamp(Math.floor(mx / CM * TW), 0, TW - 1), ty = clamp(Math.floor(my / CM * TW), 0, TW - 1);
      if (hf[ty * TW + tx] > 0.42) {
        c.beginPath(); c.moveTo(mx - 4, my + 2); c.lineTo(mx, my - 3); c.lineTo(mx + 4, my + 2); c.stroke();
      }
    }
  }
}

const fogCanvas = document.createElement('canvas');
fogCanvas.width = fogCanvas.height = CM;
const fogCtx = fogCanvas.getContext('2d');
const chartComposed = document.createElement('canvas');
chartComposed.width = chartComposed.height = CM;
const chartCompCtx = chartComposed.getContext('2d');
let chartDirty = true, lastRevealX = -1e9, lastRevealY = -1e9;

function revealChart(wx, wy, radius, includePirate = true) {
  const cx = (wx / WORLD) * CM, cy = (wy / WORLD) * CM, cr = (radius / WORLD) * CM;
  const g = fogCtx.createRadialGradient(cx, cy, cr * 0.62, cx, cy, cr);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  fogCtx.fillStyle = g;
  fogCtx.beginPath(); fogCtx.arc(cx, cy, cr, 0, TAU); fogCtx.fill();
  for (const p of ports) {
    if (p.pirate && !includePirate) continue;
    if (!p.charted && Math.hypot(p.x - wx, p.y - wy) < radius * 0.92) p.charted = true;
  }
  chartDirty = true;
}

function rebuildChart() {
  chartCompCtx.clearRect(0, 0, CM, CM);
  chartCompCtx.globalCompositeOperation = 'source-over';
  chartCompCtx.drawImage(chartLand, 0, 0);
  chartCompCtx.globalCompositeOperation = 'destination-in';
  chartCompCtx.drawImage(fogCanvas, 0, 0);
  chartCompCtx.globalCompositeOperation = 'source-over';
  chartDirty = false;
}

function isLand(x, y) {
  if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) return true;
  return land[((y / RES) | 0) * TW + ((x / RES) | 0)] === 1;
}
function isShallow(x, y) {
  if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) return false;
  const h = hf[((y / RES) | 0) * TW + ((x / RES) | 0)];
  return h > -0.25 && h <= 0.18;
}
function streamPsi(u, v) {
  return vnoise(u + 17.3, v + 31.7) * 0.72 + vnoise(u * 2.1 + 7.1, v * 2.1 + 53.9) * 0.28;
}
function currentAt(x, y) {
  if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) return { x: 0, y: 0 };
  const h = hf[((y / RES) | 0) * TW + ((x / RES) | 0)];
  const depth = clamp((0.16 - h) / 0.34, 0, 1);
  if (depth <= 0) return { x: 0, y: 0 };
  const s = 1 / 1400, e = 0.04, u = x * s, v = y * s;
  let vx = (streamPsi(u, v + e) - streamPsi(u, v - e)) / (2 * e);
  let vy = -(streamPsi(u + e, v) - streamPsi(u - e, v)) / (2 * e);
  const mag = Math.hypot(vx, vy);
  const str = Math.min(18, mag * 20) * depth;
  return mag > 1e-4 ? { x: (vx / mag) * str, y: (vy / mag) * str } : { x: 0, y: 0 };
}

// nav grid: a cell is blocked if any land lies within 40px of it
const nav = new Uint8Array(NW * NW);
for (let cy = 0; cy < NW; cy++) for (let cx = 0; cx < NW; cx++) {
  let blocked = 0;
  for (let y = cy * NAV - 40; y <= cy * NAV + NAV + 40 && !blocked; y += 20)
    for (let x = cx * NAV - 40; x <= cx * NAV + NAV + 40; x += 20)
      if (isLand(x, y)) { blocked = 1; break; }
  nav[cy * NW + cx] = blocked;
}
const cellFree = (cx, cy) => cx >= 0 && cy >= 0 && cx < NW && cy < NW && !nav[cy * NW + cx];
const pointFree = (x, y) => cellFree(Math.floor(x / NAV), Math.floor(y / NAV));

function nearestFree(cx, cy) {
  if (cellFree(cx, cy)) return [cx, cy];
  for (let r = 1; r < 14; r++)
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      if (cellFree(cx + dx, cy + dy)) return [cx + dx, cy + dy];
    }
  return null;
}
function los(a, b) {
  const d = Math.hypot(b.x - a.x, b.y - a.y), n = Math.max(1, Math.ceil(d / 30));
  for (let i = 0; i <= n; i++) if (!pointFree(a.x + (b.x - a.x) * i / n, a.y + (b.y - a.y) * i / n)) return false;
  return true;
}
// A* over the nav grid, returns smoothed list of world points (excluding the start)
function findPath(x0, y0, x1, y1) {
  const s = nearestFree(Math.floor(x0 / NAV), Math.floor(y0 / NAV));
  const t = nearestFree(Math.floor(x1 / NAV), Math.floor(y1 / NAV));
  if (!s || !t) return null;
  const si = s[1] * NW + s[0], ti = t[1] * NW + t[0];
  const g = new Float32Array(NW * NW).fill(1e9), from = new Int32Array(NW * NW).fill(-1), done = new Uint8Array(NW * NW);
  const hf_ = [], hi = [];   // binary heap (f values, cell indices)
  const push = (f, i) => {
    let n = hf_.length; hf_.push(f); hi.push(i);
    while (n > 0) { const p = (n - 1) >> 1; if (hf_[p] <= f) break; hf_[n] = hf_[p]; hi[n] = hi[p]; n = p; }
    hf_[n] = f; hi[n] = i;
  };
  const pop = () => {
    const top = hi[0], f = hf_.pop(), i = hi.pop(), len = hf_.length;
    if (len) {
      let n = 0;
      for (;;) {
        let c = n * 2 + 1; if (c >= len) break;
        if (c + 1 < len && hf_[c + 1] < hf_[c]) c++;
        if (hf_[c] >= f) break;
        hf_[n] = hf_[c]; hi[n] = hi[c]; n = c;
      }
      hf_[n] = f; hi[n] = i;
    }
    return top;
  };
  const heur = (cx, cy) => { const dx = Math.abs(cx - t[0]), dy = Math.abs(cy - t[1]); return Math.max(dx, dy) + 0.4142 * Math.min(dx, dy); };
  g[si] = 0; push(heur(s[0], s[1]), si);
  while (hf_.length) {
    const i = pop();
    if (done[i]) continue;
    done[i] = 1;
    if (i === ti) break;
    const cx = i % NW, cy = (i / NW) | 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (!dx && !dy) continue;
      const nx = cx + dx, ny = cy + dy;
      if (!cellFree(nx, ny)) continue;
      if (dx && dy && (!cellFree(cx + dx, cy) || !cellFree(cx, cy + dy))) continue;
      const ni = ny * NW + nx, ng = g[i] + (dx && dy ? 1.4142 : 1);
      if (ng < g[ni]) { g[ni] = ng; from[ni] = i; push(ng + heur(nx, ny), ni); }
    }
  }
  if (ti !== si && from[ti] < 0) return null;
  const cells = [];
  for (let i = ti; i !== -1; i = from[i]) cells.push(i);
  cells.reverse();
  const pts = [{ x: x0, y: y0 }];
  for (const i of cells) pts.push({ x: (i % NW + 0.5) * NAV, y: (((i / NW) | 0) + 0.5) * NAV });
  pts.push({ x: x1, y: y1 });
  const out = [];
  let i = 0;
  const last = pts.length - 1;
  while (i < last) {
    let j = last;
    while (j > i + 1 && !los(pts[i], pts[j])) j--;
    out.push(pts[j]); i = j;
  }
  return out;
}

// ---------- ports ----------
const PORT_TIER = ['', 'Outpost', 'Town', 'Major Port'];
let ports = [];
for (const is of islands) {
  if (ports.length >= PORT_NAMES.length) break;
  for (let k = 0; k < 16; k++) {
    const ang = rnd() * TAU, c = Math.cos(ang), s = Math.sin(ang);
    let d = 0;
    while (d < is.r * 1.6 && isLand(is.x + c * d, is.y + s * d)) d += 4;
    let dd = d;
    while (dd < d + 220 && !pointFree(is.x + c * dd, is.y + s * dd)) dd += 10;
    if (!pointFree(is.x + c * dd, is.y + s * dd)) continue;
    const r = rnd();
    const size = ports.length === 0 ? (r < 0.5 ? 2 : 3) : (r < 0.35 ? 1 : r < 0.78 ? 2 : 3);
    const nHouses = size === 1 ? 4 : size === 2 ? 9 : 16;
    const spread = size === 1 ? 52 : size === 2 ? 86 : 130;
    const houses = [];
    for (let h = 0; h < nHouses; h++) {
      houses.push({
        x: -c * (14 + rnd() * (26 + size * 14)) + (rnd() - 0.5) * spread,
        y: -s * (14 + rnd() * (26 + size * 14)) + (rnd() - 0.5) * spread,
        s: 7 + rnd() * (4 + size * 2),
      });
    }
    ports.push({ x: is.x + c * d, y: is.y + s * d, dx: is.x + c * dd, dy: is.y + s * dd, houses, size, ang, island: is });
    break;
  }
}
// keep only ports reachable from the first one
ports = ports.filter((p, i) => i === 0 || findPath(ports[0].dx, ports[0].dy, p.dx, p.dy));

function analyzeIsland(is) {
  let shallow = 0, low = 0, forest = 0, rock = 0;
  for (let y = is.y - is.r; y <= is.y + is.r; y += 24) {
    for (let x = is.x - is.r; x <= is.x + is.r; x += 24) {
      if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) continue;
      const h = hf[((y / RES) | 0) * TW + ((x / RES) | 0)];
      if (h > 0.78) rock++;
      else if (h > 0.48) forest++;
      else if (h > 0.22) low++;
      else if (h > -0.14) shallow++;
    }
  }
  if (rock >= 6 && rock * 5 >= forest) return { label: 'Rocky mining', primary: 4, alt: [1, 2] };
  if (forest >= low * 0.9 && forest >= 10) return { label: 'Forested timber', primary: 1, alt: [6, 0] };
  if (shallow > (low + forest) * 1.15) return { label: 'Coastal reef', primary: 2, alt: [7, 0] };
  return { label: 'Fertile lowland', primary: 0, alt: [5, 6] };
}

ports.forEach((p, i) => {
  p.name = PORT_NAMES[i];
  const bio = analyzeIsland(p.island);
  p.biome = bio.label;
  // Primary from island terrain; secondary from port tier / island specialty
  let sec;
  if (p.size >= 2 && rnd() < 0.42) sec = 3; // Towns & Major Ports weave Cloth
  else sec = bio.alt[rnd() < 0.6 ? 0 : 1];
  if (sec === bio.primary) sec = (bio.primary + 1) % G;
  p.produces = [bio.primary, sec];
});
// Ensure every good has at least 2 producers across the archipelago
for (let g = 0; g < G; g++) {
  let cnt = ports.filter(p => p.produces.includes(g)).length;
  for (let k = 0; k < ports.length && cnt < 2; k++) {
    const p = ports[(k * 3 + g) % ports.length];
    if (!p.produces.includes(g)) { p.produces[1] = g; cnt++; }
  }
}
ports.forEach(p => {
  // Logical demand: everyone needs Grain/Salt; Towns & Major Ports need shipyard mats + luxuries
  const wantPool = p.size === 1 ? [0, 2, 1, 3]
    : p.size === 2 ? [0, 2, 1, 4, 3, 5, 6]
    : [1, 4, 3, 0, 5, 6, 7];
  p.wants = wantPool.filter(g => !p.produces.includes(g)).slice(0, p.size === 1 ? 2 : 3);
  const mult = p.size === 1 ? 0.65 : p.size === 2 ? 1.0 : 1.7;
  p.maxStock = Math.round(380 * mult);
  p.natural = GOODS.map((_, g) => (p.produces.includes(g) ? 230 : p.wants.includes(g) ? 35 : 95) * mult);
  p.stock = p.natural.map(n => n * (0.8 + rnd() * 0.4));
  // Real production & consumption rates (units per second)
  p.prodRate = GOODS.map((_, g) => p.produces.includes(g) ? (0.48 * mult) : 0);
  p.consRate = GOODS.map((_, g) => {
    if (p.produces.includes(g)) return 0.06 * mult;
    if (g === 0 || g === 2) return 0.22 * mult;                          // Grain & Salt feed the port
    if (g === 1 || g === 4 || g === 3) return (p.size >= 2 ? 0.20 : 0.08) * mult; // Shipyard materials
    return (p.size === 3 ? 0.22 : p.size === 2 ? 0.12 : 0.03) * mult;   // Tea, Spice, Pearls
  });
  p.maxCrewPool = p.size === 1 ? 4 : p.size === 2 ? 10 : 18;
  p.crewAvail = p.maxCrewPool;
  p.crewCost = p.size === 1 ? 22 : p.size === 2 ? 18 : 15;
  // Random available upgrades per port (larger ports tend to offer more)
  const keys = ['hull', 'cannons', 'hold', 'sails'];
  for (let j = keys.length - 1; j > 0; j--) {
    const rj = Math.floor(rnd() * (j + 1));
    [keys[j], keys[rj]] = [keys[rj], keys[j]];
  }
  const nUpg = p.size === 1 ? (rnd() < 0.35 ? 0 : 1) : p.size === 2 ? (1 + Math.floor(rnd() * 3)) : (rnd() < 0.45 ? 3 : 4);
  p.upgrades = keys.slice(0, nUpg);
  p.charted = false;
  p.visited = false;
  p.chartBought = false;
  p.pirate = false;
  // Place visible resource landmarks on the island matching what this port produces
  p.landmarks = [];
  const is = p.island;
  const pickSpot = (minH, maxH, minPortDist = 90) => {
    let best = null, bestScore = -1e9;
    for (let t = 0; t < 45; t++) {
      const a = rnd() * TAU, rr = rnd() * is.r * (minH < 0.18 ? 1.15 : 0.78);
      const x = is.x + Math.cos(a) * rr, y = is.y + Math.sin(a) * rr;
      if (x < 0 || y < 0 || x >= WORLD || y >= WORLD) continue;
      const h = hf[((y / RES) | 0) * TW + ((x / RES) | 0)];
      if (h < minH || h > maxH) continue;
      if (Math.hypot(x - p.x, y - p.y) < minPortDist) continue;
      if (p.landmarks.some(lm => Math.hypot(lm.x - x, lm.y - y) < 85)) continue;
      const sc = minH > 0.4 ? h : -Math.abs(h - (minH + maxH) * 0.5);
      if (sc > bestScore) { bestScore = sc; best = { x, y, h }; }
    }
    return best;
  };
  for (const g of p.produces) {
    let type = null, spot = null;
    if (g === 4) { type = 'mine'; spot = pickSpot(0.55, 2) || pickSpot(0.32, 2); }
    else if (g === 0) { type = 'grain'; spot = pickSpot(0.24, 0.55) || pickSpot(0.22, 0.7); }
    else if (g === 5 || g === 6) { type = 'plantation'; spot = pickSpot(0.26, 0.62) || pickSpot(0.22, 0.75); }
    else if (g === 1) { type = 'lumber'; spot = pickSpot(0.42, 0.82) || pickSpot(0.26, 0.85); }
    else if (g === 2) { type = 'salt'; spot = pickSpot(0.18, 0.28, 70) || pickSpot(0.18, 0.35, 70); }
    else if (g === 7) { type = 'pearls'; spot = pickSpot(-0.14, 0.12, 95); }
    if (type && spot) p.landmarks.push({ type, x: spot.x, y: spot.y, h: spot.h, ang: rnd() * TAU });
  }
});
// Designate up to 3 remote ports as hidden Pirate Coves
const COVE_NAMES = ['Skull Reef', 'Cutthroat Cove', 'Blackwater Den'];
{
  const cands = ports.map((p, i) => ({ i, d: i === 0 ? -1 : Math.hypot(p.x - ports[0].x, p.y - ports[0].y) }))
    .filter(c => c.i > 0).sort((a, b) => b.d - a.d);
  const nCoves = Math.min(COVE_NAMES.length, Math.max(1, Math.floor(ports.length / 5)));
  for (let k = 0; k < nCoves && k < cands.length; k++) {
    const p = ports[cands[k].i];
    p.pirate = true;
    p.name = COVE_NAMES[k];
    p.size = 2;
    p.biome = 'Lawless cove';
    p.landmarks = [];
    p.maxCrewPool = 14; p.crewAvail = 14; p.crewCost = 12;
    p.upgrades = ['cannons', 'sails', 'hull'];
  }
}
const NP = ports.length;
const lawfulPorts = ports.map((p, i) => p.pirate ? -1 : i).filter(i => i >= 0);
const piratePorts = ports.map((p, i) => p.pirate ? i : -1).filter(i => i >= 0);

// Generate crisp world-space island details (palms, layered trees, pines, crags, offshore reefs, gulls)
{
  const clearOfFeatures = (wx, wy) => {
    for (const p of ports) {
      if (Math.hypot(p.x - wx, p.y - wy) < 76 + p.size * 14) return false;
      for (const lm of p.landmarks) if (Math.hypot(lm.x - wx, lm.y - wy) < 40) return false;
    }
    return true;
  };
  for (const is of islands) {
    is.details = [];
    const nProps = Math.floor(is.r * 0.85);
    for (let k = 0; k < nProps; k++) {
      const a = rnd() * TAU, rr = Math.sqrt(rnd()) * is.r * 1.18;
      const wx = is.x + Math.cos(a) * rr, wy = is.y + Math.sin(a) * rr;
      if (wx < 30 || wy < 30 || wx >= WORLD - 30 || wy >= WORLD - 30) continue;
      const h = hf[((wy / RES) | 0) * TW + ((wx / RES) | 0)];
      if (!clearOfFeatures(wx, wy)) continue;
      if (h > -0.06 && h <= 0.145 && rnd() < 0.22) {
        is.details.push({ type: 'reef', x: wx, y: wy, s: 5 + rnd() * 8, a: rnd() * TAU });
      } else if (h > 0.195 && h < 0.285) {
        if (rnd() < 0.55) is.details.push({ type: 'palm', x: wx, y: wy, s: 8 + rnd() * 5, a: Math.atan2(wy - is.y, wx - is.x) + (rnd() - 0.5) * 0.8 });
        else if (rnd() < 0.45) is.details.push({ type: 'bush', x: wx, y: wy, s: 4 + rnd() * 4, a: rnd() * TAU });
      } else if (h >= 0.285 && h < 0.58) {
        if (rnd() < 0.78) is.details.push({ type: 'tree', x: wx, y: wy, s: 7 + rnd() * 6, a: rnd() * TAU, v: rnd() });
        else is.details.push({ type: 'bush', x: wx, y: wy, s: 4 + rnd() * 4, a: rnd() * TAU });
      } else if (h >= 0.58 && h < 0.77) {
        is.details.push({ type: 'pine', x: wx, y: wy, s: 7 + rnd() * 5, a: rnd() * TAU });
      } else if (h >= 0.77) {
        is.details.push({ type: 'crag', x: wx, y: wy, s: 6 + rnd() * 8, a: rnd() * TAU });
      }
    }
    // Sort so reefs & bushes draw under tall trees/pines
    const ord = { reef: 0, bush: 1, crag: 2, palm: 3, tree: 4, pine: 5 };
    is.details.sort((a, b) => ord[a.type] - ord[b.type]);
    // 2-3 ambient circling gulls over each island
    is.gulls = [];
    for (let g = 0; g < 3; g++) {
      is.gulls.push({ r: is.r * (0.45 + rnd() * 0.55), a: rnd() * TAU, sp: (0.14 + rnd() * 0.12) * (rnd() < 0.5 ? 1 : -1), ph: rnd() * TAU });
    }
  }
}

const UPG_MAT = { hull: 1, cannons: 4, hold: 1, sails: 3 }; // Timber, Iron, Timber, Cloth
const foodPrice = p => p.pirate ? 1 : Math.max(1, Math.round(2 * clamp(Math.pow(100 / ((p.stock[0] + p.stock[2]) * 0.5 + 12), 0.45), 0.55, 2.5)));
const shotPrice = p => p.pirate ? 1 : Math.max(1, Math.round(2 * clamp(Math.pow(100 / (p.stock[4] + 10), 0.45), 0.55, 2.5)));
const repairRate = p => p.pirate ? 1.25 : 1.5 * clamp(Math.pow(100 / (p.stock[1] + 12), 0.35), 0.65, 1.85);
const upgCost = (p, k) => Math.round(UPG[k].cost * (upg[k] + 1) * (p.pirate ? 0.95 : clamp(Math.pow(100 / (p.stock[UPG_MAT[k]] + 15), 0.28), 0.8, 1.4)));

const routeCache = new Map();
function route(a, b) {
  const key = a * 100 + b;
  let r = routeCache.get(key);
  if (!r) {
    r = findPath(ports[a].dx, ports[a].dy, ports[b].dx, ports[b].dy) || [{ x: ports[b].dx, y: ports[b].dy }];
    routeCache.set(key, r);
  }
  return r;
}
const price = (p, g) => GOODS[g].base * clamp(Math.pow(100 / (p.stock[g] + 5), 0.6), 0.3, 3.2);
const buyPrice = (p, g) => Math.max(1, Math.ceil(price(p, g) * 1.04));
const sellPrice = (p, g) => p.pirate ? Math.max(1, Math.floor(GOODS[g].base * 0.78)) : Math.max(1, Math.floor(price(p, g) * 0.96));
function inHarbour(o) {
  for (const p of ports) if (Math.hypot(p.dx - o.x, p.dy - o.y) < HARBOUR_R) return true;
  return false;
}

// ---------- game state ----------
const KIND = {
  player: { hp: 100, cannons: 4, speed: 58, len: 14, crew: 16, hull: '#7a4a26', sail: '#fff7e0' },
  trader: { hp: 60, cannons: 2, speed: 48, len: 13, crew: 10, hull: '#8a5a33', sail: '#e6c98f' },
  raider: { hp: 70, cannons: 4, speed: 66, len: 14, crew: 14, hull: '#2a2222', sail: '#b3261e' },
  warden: { hp: 140, cannons: 8, speed: 70, len: 17, crew: 24, hull: '#34455e', sail: '#5aa0e6' },
};
const ships = [], balls = [], parts = [], crates = [];
let windA = rnd() * TAU, time = 0;
let gold = 250, hold = 30, notoriety = 0, docked = -1, lastPort = 0, deathT = 0, sailLevel = 0, showMap = false, spyglass = false, spyAngle = 0, anchored = false, anchorT = 0, anchorTarget = false;
const FOOD_CAP = 50, WATER_CAP = 50, FOOD_PRICE = 2, WATER_PRICE = 1, BALL_PRICE = 2;
const ballCap = () => 40 + upg.cannons * 10;
let food = FOOD_CAP, water = WATER_CAP, ammo = 20, starveT = 0, lowProvWarnT = 0, ammoWarnT = 0;
function crewFactor(s) {
  const half = s.maxCrew * 0.5;
  return s.crew >= half ? 1 : 0.42 + 0.58 * (s.crew / half);
}
const upg = { hull: 0, cannons: 0, hold: 0, sails: 0 };
const UPG = {
  hull: { label: 'Reinforce hull (+40)', cost: 150, max: 2 },
  cannons: { label: 'Add cannons (+2)', cost: 200, max: 2 },
  hold: { label: 'Expand hold (+20)', cost: 120, max: 2 },
  sails: { label: 'Better sails (+8% speed)', cost: 180, max: 2 },
};

function findClearBerth(cx, cy, self, minSep = 56) {
  const ok = (x, y) => {
    if (isLand(x, y) || isLand(x + 22, y) || isLand(x - 22, y) || isLand(x, y + 22) || isLand(x, y - 22)) return false;
    for (const o of ships) {
      if (o === self || o.dead) continue;
      if (Math.hypot(o.x - x, o.y - y) < minSep) return false;
    }
    return true;
  };
  if (ok(cx, cy)) return { x: cx, y: cy };
  for (let r = 45; r <= 240; r += 32) {
    const start = Math.random() * TAU;
    for (let k = 0; k < 12; k++) {
      const a = start + (k / 12) * TAU, x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
      if (ok(x, y)) return { x, y };
    }
  }
  return { x: cx, y: cy };
}
function mkShip(kind, initial = false) {
  const s = { kind, x: 0, y: 0, a: 0, v: 0, sailNow: 0, cargo: new Array(G).fill(0), wake: [], wakeT: 0, off: { x: (Math.random() - 0.5) * 120, y: (Math.random() - 0.5) * 120 } };
  resetShip(s, initial);
  ships.push(s);
  return s;
}
function resetShip(s, initial = false) {
  const k = KIND[s.kind];
  Object.assign(s, { hp: k.hp, maxHp: k.hp, cannons: k.cannons, speed: k.speed, crew: k.crew, maxCrew: k.crew, rl: 0, rr: 0, v: 0, dead: false, respawn: 0, bumpT: 0,
    path: null, pi: 0, state: 'roam', timer: 0, target: null, enemy: null, enemyT: 0, scanT: Math.random() * 0.5, stuckT: 0, chaseT: 0 });
  s.cargo.fill(0); s.wake.length = 0; s.a = Math.random() * TAU;
  if (s.kind === 'player') {
    s.maxHp = 100 + upg.hull * 40; s.hp = s.maxHp; s.cannons = 4 + upg.cannons * 2; s.speed = KIND.player.speed * (1 + upg.sails * 0.08);
    const p = ports[lastPort], b = findClearBerth(p.dx, p.dy, s, 60);
    s.x = b.x; s.y = b.y; s.a = Math.atan2(p.dy - p.y, p.dx - p.x);
  } else if (s.kind === 'trader') {
    s.port = lawfulPorts[Math.floor(Math.random() * lawfulPorts.length)];
    if (initial && Math.random() < 0.78) {
      // Start most traders already sailing along their trade routes
      planTrip(s);
      if (s.path && s.path.length >= 2) {
        const idx = Math.floor(Math.random() * (s.path.length - 1));
        const p0 = idx === 0 ? { x: ports[s.port].dx, y: ports[s.port].dy } : s.path[idx - 1];
        const p1 = s.path[idx], t = 0.2 + Math.random() * 0.65;
        const bx = p0.x + (p1.x - p0.x) * t, by = p0.y + (p1.y - p0.y) * t;
        const b = findClearBerth(bx, by, s, 64);
        s.x = b.x; s.y = b.y; s.pi = idx; s.a = Math.atan2(p1.y - p0.y, p1.x - p0.x); s.v = s.speed * 0.7; s.sailNow = 1;
        return;
      }
    }
    const p = ports[s.port], b = findClearBerth(p.dx + s.off.x, p.dy + s.off.y, s, 60);
    s.x = b.x; s.y = b.y; s.state = 'docked'; s.timer = 1 + Math.random() * 10;
  } else if (s.kind === 'warden') {
    const lp = lawfulPorts.length > 1 && initial ? lawfulPorts.slice(1) : lawfulPorts;
    const pi = lp[Math.floor(Math.random() * lp.length)];
    const p = ports[pi], b = findClearBerth(p.dx + s.off.x, p.dy + s.off.y, s, 64);
    s.x = b.x; s.y = b.y;
    newRoam(s);
  } else {
    if (Math.random() < 0.4) { s.cannons = 6; s.hp = s.maxHp = 90; }
    if (!initial && piratePorts.length) {
      const cp = ports[piratePorts[Math.floor(Math.random() * piratePorts.length)]];
      const b = findClearBerth(cp.dx, cp.dy, s, 64);
      s.x = b.x; s.y = b.y;
    } else {
      for (let i = 0; i < 200; i++) {
        const x = Math.random() * WORLD, y = Math.random() * WORLD;
        if (pointFree(x, y) && !inHarbour({ x, y }) && (!player || Math.hypot(x - player.x, y - player.y) > 1500)) { s.x = x; s.y = y; break; }
      }
    }
    newRoam(s);
  }
}
function newRoam(s) {
  let tx, ty;
  if (s.kind === 'warden') {
    const p = ports[lawfulPorts[Math.floor(Math.random() * lawfulPorts.length)]]; tx = p.dx; ty = p.dy;
  } else if (s.kind === 'raider' && piratePorts.length && (s.hp < s.maxHp * 0.65 || Math.random() < 0.3)) {
    const p = ports[piratePorts[Math.floor(Math.random() * piratePorts.length)]]; tx = p.dx; ty = p.dy;
  } else {
    tx = s.x; ty = s.y;
    for (let i = 0; i < 50; i++) { const x = Math.random() * WORLD, y = Math.random() * WORLD; if (pointFree(x, y)) { tx = x; ty = y; break; } }
  }
  s.path = findPath(s.x, s.y, tx, ty) || [{ x: s.x, y: s.y }];
  s.pi = 0; s.state = 'roam'; s.target = null;
}

let player = null;
player = mkShip('player', true);
ports[0].visited = true;
revealChart(player.x, player.y, 1300);
for (let i = 0; i < N_TRADERS; i++) mkShip('trader', true);
for (let i = 0; i < N_RAIDERS; i++) mkShip('raider', true);
for (let i = 0; i < N_WARDENS; i++) mkShip('warden', true);

// ---------- storms ----------
const storms = [];
for (let i = 0; i < 7; i++) {
  const r = 1150 + rnd() * 520;
  let x = r + rnd() * (WORLD - 2 * r), y = r + rnd() * (WORLD - 2 * r);
  if (i === 0 && player) {
    const a = rnd() * TAU, d = 2400 + rnd() * 1100;
    x = clamp(player.x + Math.cos(a) * d, r, WORLD - r);
    y = clamp(player.y + Math.sin(a) * d, r, WORLD - r);
  }
  const va = rnd() * TAU, vs = 14 + rnd() * 12;
  storms.push({ x, y, r, vx: Math.cos(va) * vs, vy: Math.sin(va) * vs, phase: rnd() * TAU, nextFlash: 2 + rnd() * 6, flash: 0 });
}
let playerStorm = 0, stormDark = 0, lightningA = 0, squallT = 0, squallWarnT = 0;
function stormAt(x, y) {
  let best = 0;
  for (const st of storms) {
    const d = Math.hypot(x - st.x, y - st.y);
    if (d < st.r) {
      const t = 1 - d / st.r;
      const v = t * t * (3 - 2 * t);
      if (v > best) best = v;
    }
  }
  return best;
}
function stormDarkAt(x, y) {
  let best = 0;
  for (const st of storms) {
    const d = Math.hypot(x - st.x, y - st.y);
    const outer = st.r * 2.25;
    if (d < outer) {
      let v;
      if (d >= st.r) {
        const t = 1 - (d - st.r) / (outer - st.r);
        v = t * t * (3 - 2 * t) * 0.42;
      } else {
        const t = 1 - d / st.r;
        v = 0.42 + t * t * (3 - 2 * t) * 0.58;
      }
      if (v > best) best = v;
    }
  }
  return best;
}
function updateStorms(dt) {
  lightningA = Math.max(0, lightningA - dt * 2.8);
  for (const st of storms) {
    st.x += st.vx * dt; st.y += st.vy * dt;
    if (st.x < st.r * 0.5 || st.x > WORLD - st.r * 0.5) st.vx = -st.vx;
    if (st.y < st.r * 0.5 || st.y > WORLD - st.r * 0.5) st.vy = -st.vy;
    st.flash = Math.max(0, st.flash - dt * 3.2);
    st.nextFlash -= dt;
    if (st.nextFlash <= 0) {
      st.nextFlash = 3.5 + Math.random() * 7.5;
      st.flash = 1;
      const d = Math.hypot(player.x - st.x, player.y - st.y);
      if (d < st.r * 2.2) {
        const prox = clamp(1 - d / (st.r * 2.2), 0, 1);
        lightningA = Math.max(lightningA, 0.22 + prox * 0.6);
        audio.thunder(st.x, st.y);
      }
    }
  }
  playerStorm = stormAt(player.x, player.y);
  stormDark = stormDarkAt(player.x, player.y);
}

// ---------- ship mechanics ----------
function stepShip(s, dt, turn, sail) {
  const isAnchored = s === player && (anchored || (anchorT > 0 && anchorTarget));
  const targetSail = isAnchored ? 0 : sail;
  const sailRate = 1.6 * crewFactor(s);
  s.sailNow += clamp(targetSail - s.sailNow, -sailRate * dt, sailRate * dt);
  const stInt = stormAt(s.x, s.y);
  const cosW = Math.cos(angDiff(s.a, windA));
  const wf = (0.38 + 0.62 * (0.5 + 0.5 * cosW)) * (1 + stInt * (0.65 * cosW + 0.18));
  if (isAnchored) s.v += clamp(-s.v, -95 * dt, 95 * dt);
  else s.v += clamp(s.speed * wf * s.sailNow - s.v, -50 * dt, 35 * dt);
  const chop = stInt > 0 && !isAnchored ? Math.sin(time * 2.4 + s.x * 0.015) * stInt * 0.36 : 0;
  s.a += (turn * 1.5 * (isAnchored ? 0 : (0.35 + 0.65 * Math.min(1, Math.abs(s.v) / 50))) + chop) * dt;
  const c = Math.cos(s.a), sn = Math.sin(s.a);
  const nx = s.x + c * s.v * dt, ny = s.y + sn * s.v * dt;
  if (isLand(nx, ny) || isLand(nx + c * 11, ny + sn * 11)) {
    const spd = Math.abs(s.v);
    s.v = -spd * 0.4;
    if (spd > 8 && s.bumpT <= 0) { s.bumpT = 0.55; damage(s, null, Math.max(2, Math.round(spd * 0.16))); }
  } else { s.x = nx; s.y = ny; }
  if (!((s === player && (docked >= 0 || anchored)) || s.state === 'docked')) {
    const cur = currentAt(s.x, s.y);
    const wx = Math.cos(windA) * stInt * 24, wy = Math.sin(windA) * stInt * 24;
    const cx = s.x + (cur.x + wx) * dt, cy = s.y + (cur.y + wy) * dt;
    if (!isLand(cx, cy) && !isLand(cx + c * 10, cy + sn * 10)) { s.x = cx; s.y = cy; }
  }
  s.rl = Math.max(0, s.rl - dt); s.rr = Math.max(0, s.rr - dt);
  s.bumpT = Math.max(0, s.bumpT - dt);
  s.wakeT -= dt;
  if (s.wakeT <= 0 && Math.abs(s.v) > 15) { s.wakeT = 0.12; s.wake.push(s.x - c * 10, s.y - sn * 10); if (s.wake.length > 26) s.wake.splice(0, 2); }
  else if (Math.abs(s.v) <= 15 && s.wake.length && s.wakeT <= 0) { s.wakeT = 0.12; s.wake.splice(0, 2); }
}
function fire(s, side) {
  const key = side < 0 ? 'rl' : 'rr';
  if (s[key] > 0) return false;
  let n = Math.max(1, s.cannons >> 1);
  if (s === player) {
    if (ammo <= 0) {
      if (ammoWarnT <= 0) { toast('Out of cannonballs! Restock at a Shipyard.'); audio.warn(); ammoWarnT = 2; }
      return false;
    }
    n = Math.min(n, ammo);
    ammo -= n;
    if (ammo > 0 && ammo <= 6 && ammoWarnT <= 0) { toast(`Low on cannonballs (${ammo} left)!`); ammoWarnT = 6; }
  }
  s[key] = RELOAD / crewFactor(s);
  const dir = s.a + side * Math.PI / 2;
  const c = Math.cos(s.a), sn = Math.sin(s.a);
  for (let i = 0; i < n; i++) {
    const off = (i - (n - 1) / 2) * 7, d = dir + (Math.random() - 0.5) * 0.14;
    const x = s.x + c * off + Math.cos(dir) * 9, y = s.y + sn * off + Math.sin(dir) * 9;
    balls.push({ x, y, vx: Math.cos(d) * BALL_V + c * s.v * 0.5, vy: Math.sin(d) * BALL_V + sn * s.v * 0.5, life: BALL_LIFE, owner: s });
    parts.push({ x, y, vx: Math.cos(d) * 30, vy: Math.sin(d) * 30, life: 0.6, max: 0.6, r: 5, col: '230,230,230' });
  }
  audio.cannon(s.x, s.y, n);
  return true;
}
function tryFire(s, t) {
  if (dist(s, t) > 340) return;
  const b = Math.atan2(t.y - s.y, t.x - s.x);
  if (Math.abs(angDiff(s.a - Math.PI / 2, b)) < 0.3) fire(s, -1);
  if (Math.abs(angDiff(s.a + Math.PI / 2, b)) < 0.3) fire(s, 1);
}
function hostile(a, b) {
  if (a === b || b.dead) return false;
  if (a.kind === 'raider') return b.kind !== 'raider';
  if (a.kind === 'warden') return b.kind === 'raider' || (b === player && notoriety >= 40);
  if (a.kind === 'trader') return a.enemy === b && a.enemyT > 0;
  return false;
}
function damage(v, owner, amt) {
  if (v === player && docked >= 0) return;
  v.hp -= amt;
  if (v.kind === 'trader' && owner) { v.enemy = owner; v.enemyT = 20; }
  if (owner === player) {
    if (v.kind === 'trader') notoriety = Math.min(100, notoriety + 6);
    if (v.kind === 'warden') notoriety = Math.min(100, Math.max(40, notoriety + 10));
  }
  for (let i = 0; i < 4; i++) parts.push({ x: v.x, y: v.y, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90, life: 0.5, max: 0.5, r: 3, col: '150,100,60' });
  audio.hit(v.x, v.y, v === player);
  if (v.hp > 0 && v.crew > 1) {
    const pLoss = clamp((amt / v.maxHp) * 2.4, 0.12, 0.78);
    if (Math.random() < pLoss) {
      const lost = Math.min(v.crew - 1, amt > v.maxHp * 0.2 ? 2 : 1);
      v.crew -= lost;
      if (v === player) toast(lost > 1 ? `${lost} crewmen lost!` : '1 crewman lost!');
    }
  }
  if (v.hp <= 0) sink(v, owner);
}
function sink(v, owner) {
  v.dead = true;
  audio.sink(v.x, v.y, v === player);
  for (let i = 0; i < 18; i++) parts.push({ x: v.x, y: v.y, vx: (Math.random() - 0.5) * 140, vy: (Math.random() - 0.5) * 140, life: 1.2, max: 1.2, r: 6, col: i % 2 ? '255,170,60' : '80,70,60' });
  const drop = (good, qty) => { if (qty > 0) crates.push({ x: v.x + (Math.random() - 0.5) * 50, y: v.y + (Math.random() - 0.5) * 50, good, qty, life: 120 }); };
  if (v === player) { deathT = 3.5; toast('Your ship was sunk!'); return; }
  v.cargo.forEach((q, g) => drop(g, Math.floor(q * 0.6)));
  if (v.kind === 'raider') { drop(-1, 30 + Math.floor(Math.random() * 70)); drop(-2, 6 + Math.floor(Math.random() * 10)); drop(Math.floor(Math.random() * G), 4 + Math.floor(Math.random() * 10)); v.respawn = 30; }
  else if (v.kind === 'trader') v.respawn = 20;
  else { drop(-2, 10 + Math.floor(Math.random() * 12)); v.respawn = 45; }
  if (owner === player) {
    if (v.kind === 'raider') { const b = 80 + Math.floor(Math.random() * 80); gold += b; notoriety = Math.max(0, notoriety - 15); toast(`Raider sunk! Bounty: ${b} gold`); }
    else { notoriety = Math.min(100, notoriety + 30); toast(v.kind === 'trader' ? 'You sank a merchant. The wardens will hear of it.' : 'You sank a warden ship!'); }
  }
}

// ---------- AI ----------
function steerWithAvoidance(s, wantAngle, sailMax) {
  let avoid = 0, urgent = 0, slow = 1;
  const vx = Math.cos(s.a) * s.v, vy = Math.sin(s.a) * s.v;
  const ls = KIND[s.kind].len;
  for (const o of ships) {
    if (o === s || o.dead) continue;
    const dx = o.x - s.x, dy = o.y - s.y;
    if (dx > 190 || dx < -190 || dy > 190 || dy < -190) continue;
    const d = Math.hypot(dx, dy);
    const safeR = (ls + KIND[o.kind].len) * 1.5;
    if (d > safeR * 2.4) continue;
    const rvx = Math.cos(o.a) * o.v - vx, rvy = Math.sin(o.a) * o.v - vy;
    const rv2 = rvx * rvx + rvy * rvy;
    const tCpa = rv2 > 1 ? clamp(-(dx * rvx + dy * rvy) / rv2, 0, 2.4) : 0;
    const cpaD = Math.hypot(dx + rvx * tCpa, dy + rvy * tCpa);
    if (cpaD >= safeR && d >= safeR * 1.15) continue;
    const b = Math.atan2(dy, dx), rel = angDiff(s.a, b);
    if (Math.abs(rel) > 2.0 && d > safeR * 0.85) continue;
    const w = clamp(Math.max((safeR - cpaD) / safeR, (safeR * 1.15 - d) / (safeR * 1.15)), 0, 1);
    // Maritime rule: head-on vessels both alter course to starboard (+1); otherwise turn away
    const dir = Math.abs(rel) < 0.32 ? 1 : (rel > 0 ? -1 : 1);
    avoid += dir * w * 1.65;
    if (w > urgent) urgent = w;
    if (d < safeR * 0.9 && Math.abs(rel) < 0.55) slow = Math.min(slow, 0.35);
  }
  let targetA = wantAngle;
  if (urgent > 0.05) {
    const cand = s.a + clamp(avoid, -1.45, 1.45);
    const candClear = !isLand(s.x + Math.cos(cand) * 65, s.y + Math.sin(cand) * 65);
    if (candClear) targetA = s.a + angDiff(s.a, wantAngle) * (1 - urgent) + clamp(avoid, -1.45, 1.45) * urgent;
    else {
      const alt = s.a - clamp(avoid, -1.45, 1.45);
      if (!isLand(s.x + Math.cos(alt) * 65, s.y + Math.sin(alt) * 65)) targetA = alt;
      else slow = Math.min(slow, 0.25);
    }
  }
  // Gentle land avoidance ahead
  if (isLand(s.x + Math.cos(s.a) * 75, s.y + Math.sin(s.a) * 75)) {
    const leftClear = !isLand(s.x + Math.cos(s.a - 1.1) * 75, s.y + Math.sin(s.a - 1.1) * 75);
    const rightClear = !isLand(s.x + Math.cos(s.a + 1.1) * 75, s.y + Math.sin(s.a + 1.1) * 75);
    targetA = s.a + (leftClear && !rightClear ? -1.35 : 1.35);
    slow = Math.min(slow, 0.5);
  }
  const df = angDiff(s.a, targetA);
  const sail = (Math.abs(df) > 1 ? 0.45 : sailMax) * slow;
  return { turn: clamp(df * 3, -1, 1), sail };
}
function followPath(s, dt, sailMax) {
  const p = s.path[s.pi], lastPt = s.pi === s.path.length - 1;
  if (Math.hypot(p.x - s.x, p.y - s.y) < (lastPt ? 40 : 70)) { s.pi++; if (s.pi >= s.path.length) return true; }
  const q = s.path[s.pi];
  const want = Math.atan2(q.y - s.y, q.x - s.x);
  const st = steerWithAvoidance(s, want, sailMax);
  stepShip(s, dt, st.turn, st.sail);
  if (Math.abs(s.v) < 8) {
    s.stuckT += dt;
    if (s.stuckT > 4) { s.stuckT = 0; const e = s.path[s.path.length - 1]; s.path = findPath(s.x, s.y, e.x, e.y) || s.path; s.pi = 0; }
  } else s.stuckT = 0;
  return false;
}
function planTrip(s) {
  const p = ports[s.port];
  let best = -1, bestG = -1, bestD = -1;
  for (let k = 0; k < 6; k++) {
    const d = lawfulPorts[Math.floor(Math.random() * lawfulPorts.length)];
    if (d === s.port) continue;
    const dp = ports[d], len = Math.hypot(dp.dx - p.dx, dp.dy - p.dy);
    for (let g = 0; g < G; g++) {
      const score = (price(dp, g) - price(p, g)) * Math.min(30, p.stock[g] * 0.3) / (len + 800);
      if (score > best) { best = score; bestG = g; bestD = d; }
    }
  }
  if (bestD < 0) {
    const others = lawfulPorts.filter(i => i !== s.port);
    bestD = others.length ? others[Math.floor(Math.random() * others.length)] : s.port;
  }
  else if (best > 0) {
    const q = Math.floor(Math.min(30, p.stock[bestG] * 0.3));
    p.stock[bestG] -= q; s.cargo[bestG] = q;
  }
  s.dest = bestD;
  s.path = route(s.port, bestD).slice();
  const e = s.path[s.path.length - 1];
  s.path[s.path.length - 1] = findClearBerth(e.x + s.off.x, e.y + s.off.y, s, 56);
  s.pi = 0; s.state = 'sailing';
}
function updateTrader(s, dt) {
  if (s.enemyT > 0) { s.enemyT -= dt; if (s.enemy && !s.enemy.dead) tryFire(s, s.enemy); }
  if (s.state === 'docked') {
    stepShip(s, dt, 0, 0);
    s.timer -= dt;
    if (s.timer <= 0) planTrip(s);
  } else if (followPath(s, dt, 1)) {
    const p = ports[s.dest];
    s.cargo.forEach((q, g) => { p.stock[g] += q; });
    s.cargo.fill(0);
    s.port = s.dest; s.state = 'docked'; s.timer = 3 + Math.random() * 5; s.hp = s.maxHp; s.crew = s.maxCrew;
  }
}
function findTarget(s) {
  const range = s.kind === 'warden' ? 650 : 550;
  let best = null, bd = range;
  for (const t of ships) {
    if (!hostile(s, t)) continue;
    const d = dist(s, t);
    if (d < bd && !inHarbour(t)) { bd = d; best = t; }
  }
  return best;
}
function updateFighter(s, dt) {
  s.scanT -= dt;
  if (s.scanT <= 0) {
    s.scanT = 0.5;
    if (s.state !== 'chase') { const t = findTarget(s); if (t) { s.state = 'chase'; s.target = t; s.chaseT = 0; s.stuckT = 0; } }
  }
  if (s.state === 'chase') {
    const t = s.target, d = dist(s, t);
    s.chaseT += dt;
    if (!hostile(s, t) || d > 900 || s.chaseT > 45 || inHarbour(t)) { newRoam(s); s.scanT = 2; return; }
    const b = Math.atan2(t.y - s.y, t.x - s.x);
    let want = b;
    if (d < 230) {
      const l = b + Math.PI / 2, r = b - Math.PI / 2;
      const side = Math.abs(angDiff(s.a, l)) < Math.abs(angDiff(s.a, r)) ? 1 : -1;
      want = b + side * (d < 130 ? 2.0 : Math.PI / 2);
    }
    const st = steerWithAvoidance(s, want, 1);
    stepShip(s, dt, st.turn, st.sail);
    if (Math.abs(s.v) < 12) { s.stuckT += dt; if (s.stuckT > 3) { newRoam(s); s.scanT = 6; s.stuckT = 0; return; } } else s.stuckT = 0;
    tryFire(s, t);
  } else if (followPath(s, dt, 0.8)) {
    if (s.kind === 'warden' || (s.kind === 'raider' && piratePorts.some(i => Math.hypot(ports[i].dx - s.x, ports[i].dy - s.y) < HARBOUR_R))) {
      s.hp = s.maxHp; s.crew = s.maxCrew;
    }
    newRoam(s);
  }
}

// ---------- input ----------
const keys = {};
let harbourWarnT = 0;
addEventListener('pointerdown', () => audio.init(), { passive: true });
addEventListener('keydown', e => {
  audio.init();
  const k = e.key.toLowerCase();
  if (k === ' ' && docked < 0) e.preventDefault(); // in port, Space activates the focused button
  if (e.repeat) return;
  keys[k] = true;
  if (k === 'v') { audio.toggleMute(); return; }
  if (docked >= 0) {
    if (k === 'f') { closePanel(); return; }
    if (k === 'escape') {
      if (portTab !== 'overview') { portTab = 'overview'; audio.stopTavernMusic(); renderPortPanel(); }
      else closePanel();
      return;
    }
    return;
  }
  if (k === 'escape') {
    if (spyglass) { spyglass = false; audio.spyglass(false); }
    if (showMap) showMap = false;
    return;
  }
  if (k === 'n' && !player.dead) {
    spyglass = !spyglass;
    if (spyglass) { spyAngle = player.a; showMap = false; }
    audio.spyglass(spyglass);
    return;
  }
  if (k === 'm') {
    showMap = !showMap;
    if (showMap && spyglass) spyglass = false;
    audio.chart();
    return;
  }
  if (k === 'w' || k === 'arrowup') {
    if (anchorT > 0) return;
    if (anchored) {
      anchorTarget = false; anchorT = 1.15 / crewFactor(player);
      toast(player.crew < player.maxCrew * 0.5 ? 'Weighing anchor (short-handed)…' : 'Weighing anchor…');
      audio.anchor(false);
      return;
    }
    const prev = sailLevel; sailLevel = Math.min(2, sailLevel + 1); if (sailLevel !== prev) audio.sail(sailLevel, true);
  }
  if (k === 's' || k === 'arrowdown') {
    if (anchorT > 0 || anchored) return;
    if (sailLevel === 0) {
      if (!isShallow(player.x, player.y)) { toast('Water is too deep to anchor here.'); audio.warn(); return; }
      anchorTarget = true; anchorT = 0.65 / crewFactor(player);
      toast(player.crew < player.maxCrew * 0.5 ? 'Dropping anchor (short-handed)…' : 'Dropping anchor…');
      audio.anchor(true);
      return;
    }
    const prev = sailLevel; sailLevel = Math.max(0, sailLevel - 1); if (sailLevel !== prev) audio.sail(sailLevel, false);
  }
  if (k === 'f' && nearPort >= 0 && !player.dead) {
    if (!ports[nearPort].pirate && notoriety >= 40) {
      toast(`${ports[nearPort].name} refuses a WANTED pirate! Find a Pirate Cove.`);
      audio.warn();
    } else openPanel(nearPort);
  }
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
// The keyup is never delivered if focus leaves while a key is held, so release everything
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
const zoom = ZOOM;

function playerFire(side) {
  if (inHarbour(player)) { if (harbourWarnT <= 0) { toast('Harbour law: no firing near a port.'); audio.warn(); harbourWarnT = 2; } return; }
  fire(player, side);
}

// ---------- UI ----------
const toastEl = $('toast'), statsEl = $('stats'), hintEl = $('hint'), panel = $('panel');
let toastT = 0, lastStats = '', nearPort = -1, cells = {}, portTab = 'overview', marketSel = 0, tavSel = 'crew', yardSel = 'repair';
$('seed').textContent = 'seed ' + SEED;
function toast(msg) { toastEl.textContent = msg; toastEl.style.opacity = 1; toastT = 3.5; }
const cargoUsed = () => player.cargo.reduce((a, b) => a + b, 0);

function harbourSceneSVG(p) {
  const img = p.pirate ? 'assets/cove.jpg' : 'assets/harbour.jpg';
  const mLbl = p.pirate ? "Smuggler's Fence" : 'Market';
  const mSub = p.pirate ? 'Fence plunder & provisions' : 'Trade goods & provisions';
  const tLbl = p.pirate ? 'Cutthroat Tavern' : 'Harbour Tavern';
  const tSub = p.pirate ? 'Buccaneers, bard & fixer' : 'Sailors, bard & rumours';
  const yLbl = p.pirate ? 'Careening Yard' : 'Shipyard';
  const ySub = p.pirate ? 'Repairs, cheap shot & refits' : 'Hull repairs, shot & upgrades';
  return `<div class="scene-wrap">
    <img class="scene-img" src="${img}" alt="${p.name}">
    <div class="scene-vignette"></div>
    <button type="button" class="hotspot" data-tab="market" style="left:2%;top:14%;width:31%;height:74%">
      <span class="hs-label">${mLbl}</span><span class="hs-sub">${mSub}</span>
    </button>
    <button type="button" class="hotspot" data-tab="tavern" style="left:34.5%;top:12%;width:31%;height:76%">
      <span class="hs-label">${tLbl}</span><span class="hs-sub">${tSub}</span>
    </button>
    <button type="button" class="hotspot" data-tab="shipyard" style="left:67%;top:14%;width:31%;height:74%">
      <span class="hs-label">${yLbl}</span><span class="hs-sub">${ySub}</span>
    </button>
  </div>`;
}

function marketSceneSVG(p) {
  let chips = '';
  for (let i = 0; i < G; i++) {
    const cls = (marketSel === i ? ' active' : '') + (!p.pirate && p.produces.includes(i) ? ' prod' : !p.pirate && p.wants.includes(i) ? ' want' : '');
    const priceTxt = p.pirate ? `Sell ${sellPrice(p, i)}g` : `${buyPrice(p, i)}g / ${sellPrice(p, i)}g`;
    const badge = player.cargo[i] > 0 ? `<span class="sc">${player.cargo[i]}</span>` : '';
    chips += `<button type="button" class="stall-chip${cls}" data-msel="${i}">${badge}<span class="sn">${GOODS[i].n}</span><span class="sp">${priceTxt}</span></button>`;
  }
  chips += `<button type="button" class="stall-chip${marketSel === 'prov' ? ' active' : ''}" data-msel="prov"><span class="sn">Provisions</span><span class="sp">Food ${foodPrice(p)}g · H2O ${WATER_PRICE}g</span></button>`;
  return `<div class="scene-wrap">
    <img class="scene-img" src="assets/market.jpg" alt="Market Square">
    <div class="scene-vignette"></div>
    <div class="stall-bar">${chips}</div>
  </div>`;
}

function tavernSceneSVG(p) {
  return `<div class="scene-wrap">
    <img class="scene-img" src="assets/tavern.jpg" alt="Harbour Tavern">
    <div class="scene-vignette"></div>
    <div class="bard-notes"><span>♪</span><span>♫</span></div>
    <button type="button" class="hotspot${tavSel === 'bartender' ? ' active' : ''}" data-tav="bartender" style="left:2%;top:16%;width:30%;height:76%">
      <span class="hs-label">${p.pirate ? 'Shady Fixer' : 'Bartender'}</span>
      <span class="hs-sub">${p.pirate ? 'Clear your bounty' : 'Charts & cove rumours'}</span>
    </button>
    <button type="button" class="hotspot${tavSel === 'crew' ? ' active' : ''}" data-tav="crew" style="left:34%;top:16%;width:32%;height:76%">
      <span class="hs-label">${p.pirate ? 'Buccaneers' : 'Sailors'}</span>
      <span class="hs-sub">Hire crew (${Math.floor(p.crewAvail)} available)</span>
    </button>
    <button type="button" class="hotspot${tavSel === 'bard' ? ' active' : ''}" data-tav="bard" style="left:68%;top:16%;width:30%;height:76%">
      <span class="hs-label">Tavern Bard ♪</span>
      <span class="hs-sub">Click to switch sea shanty</span>
    </button>
  </div>`;
}

function shipyardSceneSVG(p) {
  const hullPct = Math.round(clamp(player.hp / player.maxHp, 0, 1) * 100);
  return `<div class="scene-wrap">
    <img class="scene-img" src="assets/shipyard.jpg" alt="Shipyard & Drydock">
    <div class="scene-vignette"></div>
    <button type="button" class="hotspot${yardSel === 'ammo' ? ' active' : ''}" data-yard="ammo" style="left:2%;top:16%;width:30%;height:76%">
      <span class="hs-label">Blacksmith · Shot</span>
      <span class="hs-sub">Cannonballs (${ammo}/${ballCap()})</span>
    </button>
    <button type="button" class="hotspot${yardSel === 'repair' ? ' active' : ''}" data-yard="repair" style="left:34%;top:14%;width:32%;height:78%">
      <span class="hs-label">Drydock · Repairs</span>
      <span class="hs-sub">Hull integrity: ${hullPct}%</span>
    </button>
    <button type="button" class="hotspot${yardSel === 'upgrades' ? ' active' : ''}" data-yard="upgrades" style="left:68%;top:16%;width:30%;height:76%">
      <span class="hs-label">Shipwright · Upgrades</span>
      <span class="hs-sub">${p.upgrades.length} available here</span>
    </button>
  </div>`;
}

function renderPortPanel() {
  if (docked < 0) return;
  const p = ports[docked], names = a => a.map(g => GOODS[g].n).join(', ');
  let scene = '', drawer = '';

  if (portTab === 'overview') {
    scene = harbourSceneSVG(p);
    if (p.pirate) {
      drawer = `<h3>Welcome to ${p.name}</h3>
        <div class="sub"><b>Lawless Pirate Cove</b> · No questions asked, even if you're <b>WANTED</b>. Click a building above to visit the <b>Smuggler's Fence</b>, <b>Cutthroat Tavern</b>, or <b>Careening Yard</b>.</div>`;
    } else {
      const low = GOODS.map((g, i) => p.stock[i] < 25 ? g.n : '').filter(Boolean);
      const shortTxt = low.length ? `<div class="sub" style="color:#9c2b1c"><b>Local shortages:</b> ${low.join(', ')} (high prices here!)</div>` : '';
      drawer = `<h3>Harbour Waterfront</h3>
        <div class="sub"><b>${p.biome} ${PORT_TIER[p.size].toLowerCase()}</b> · Produces <span class="pill-prod">${names(p.produces)}</span> · Needs <span class="pill-want">${names(p.wants)}</span></div>
        ${shortTxt}
        <div class="sub">Click a building above to enter the <b>Market</b>, <b>Tavern</b>, or <b>Shipyard</b>.</div>`;
    }
  } else if (portTab === 'market') {
    scene = marketSceneSVG(p);
    if (marketSel === 'prov') {
      drawer = `<h3>Provisions Stand</h3>
        <div class="trade-row">
          <div class="sub" style="margin:0" data-k="provInfo"></div>
          <div>
            <button data-act="prov" data-p="food" data-n="10" data-k="food10"></button>
            <button data-act="prov" data-p="water" data-n="10">+10 Water (${10 * WATER_PRICE}g)</button>
            <button data-act="prov" data-p="all" data-n="999" data-k="resupply"></button>
          </div>
        </div>`;
    } else {
      const g = GOODS[marketSel];
      const tag = p.pirate ? 'Fence buys stolen cargo' : p.produces.includes(marketSel) ? '<span class="pill-prod">Produced here (cheap)</span>' : p.wants.includes(marketSel) ? '<span class="pill-want">High demand here!</span>' : 'Standard market good';
      const buyBtns = p.pirate ? '' : `<button data-act="buy" data-g="${marketSel}" data-n="1">Buy 1</button><button data-act="buy" data-g="${marketSel}" data-n="10">Buy 10</button><button data-act="buy" data-g="${marketSel}" data-n="999">Buy Max</button> &nbsp;`;
      drawer = `<h3>${g.n} Stand · ${tag}</h3>
        <div class="trade-row">
          <div class="sub" style="margin:0" data-k="standInfo"></div>
          <div>
            ${buyBtns}<button data-act="sell" data-g="${marketSel}" data-n="1">Sell 1</button><button data-act="sell" data-g="${marketSel}" data-n="10">Sell 10</button><button data-act="sell" data-g="${marketSel}" data-n="999">Sell All</button>
          </div>
        </div>`;
    }
  } else if (portTab === 'tavern') {
    scene = tavernSceneSVG(p);
    if (tavSel === 'bartender') {
      drawer = p.pirate ? `<h3>Shady Fixer</h3>
        <div class="trade-row">
          <div class="sub" style="margin:0" data-k="bribeInfo"></div>
          <div><button data-act="bribe" data-k="bribe"></button></div>
        </div>` : `<h3>The Bartender · Charts &amp; Rumours</h3>
        <div class="trade-row">
          <div class="sub" style="margin:0">Buy local sea charts for lawful waters, or slip the bartender coin for whispers of a hidden Pirate Cove.</div>
          <div>
            <button data-act="chart" data-k="chart"></button>
            <button data-act="rumour" data-k="rumour"></button>
          </div>
        </div>`;
    } else if (tavSel === 'bard') {
      drawer = `<h3>The Tavern Bard</h3>
        <div class="trade-row">
          <div class="sub" style="margin:0">Playing a lively sea shanty by the hearth. Click the bard or button to switch tunes.</div>
          <div><button data-act="nextTune">Play another tune ♪</button></div>
        </div>`;
    } else {
      drawer = `<h3>${p.pirate ? 'Drinking Buccaneers' : 'Sailors at the Table'}</h3>
        <div class="trade-row">
          <div>
            <div class="sub" style="margin:0" data-k="crewInfo"></div>
            <div class="sub" style="margin:2px 0 0" data-k="crewStatus"></div>
          </div>
          <div>
            <button data-act="hire" data-n="1" data-k="hire1"></button>
            <button data-act="hire" data-n="5">Hire 5</button>
            <button data-act="hire" data-n="99">Fill crew</button>
          </div>
        </div>`;
    }
  } else if (portTab === 'shipyard') {
    scene = shipyardSceneSVG(p);
    if (yardSel === 'repair') {
      drawer = `<h3>Drydock · Hull Integrity (<span data-k="hullTxt"></span>)</h3>
        <div class="hull-bar"><div class="hull-fill" data-k="hullBar"></div></div>
        <div class="trade-row">
          <div class="sub" style="margin:0" data-k="repInfo"></div>
          <div><button data-act="repair" data-k="repair"></button></div>
        </div>`;
    } else if (yardSel === 'ammo') {
      drawer = `<h3>Blacksmith Forge · Munitions Locker</h3>
        <div class="trade-row">
          <div class="sub" style="margin:0" data-k="ammoInfo"></div>
          <div>
            <button data-act="ammo" data-n="10" data-k="ammo10"></button>
            <button data-act="ammo" data-n="999" data-k="ammoFill"></button>
          </div>
        </div>`;
    } else {
      let upgCards = '';
      for (const k of p.upgrades) {
        upgCards += `<div class="card">
          <h4>${UPG[k].label}</h4>
          <div class="sub" style="margin-bottom:2px">Uses ${GOODS[UPG_MAT[k]].n}</div>
          <div class="pips" data-k="pip_${k}"></div>
          <button data-act="upg" data-u="${k}" data-k="u_${k}"></button>
        </div>`;
      }
      drawer = `<h3>Shipwright's Workshop · Available Upgrades</h3>` + (p.upgrades.length
        ? `<div class="cards">${upgCards}</div>`
        : `<div class="sub">This small ${PORT_TIER[p.size].toLowerCase()} only handles repairs and cannonballs — visit a larger port for ship upgrades.</div>`);
    }
  }

  const backBtn = portTab !== 'overview' ? `<button class="back-btn" data-tab="overview">← Harbour</button>` : '';
  // Re-rendering replaces the buttons, so remember which one had keyboard focus
  const hadFocus = panel.contains(document.activeElement);
  const focusSel = hadFocus && Object.entries(document.activeElement.dataset)
    .filter(([a]) => a !== 'k').map(([a, v]) => `[data-${a}="${v}"]`).join('');
  panel.innerHTML = `
    <div class="p-head">
      <div class="p-title">
        <h2>${p.name}</h2>
        <span class="tier" style="${p.pirate ? 'background:rgba(180,40,30,0.35);border-color:#c94a3a;color:#ffd0c8' : ''}">${p.pirate ? 'Pirate Cove' : PORT_TIER[p.size]}</span>
      </div>
      <div class="p-bar">
        <span>Gold: <b data-k="gold"></b></span>
        <span>Hold: <b data-k="hold"></b></span>
        <span>Hull: <b data-k="hull"></b></span>
        <span>Crew: <b data-k="crew"></b></span>
        <span>Shot: <b data-k="ammo"></b></span>
        <span>Food: <b data-k="food"></b></span>
        <span>Water: <b data-k="water"></b></span>
      </div>
      <div class="p-actions">
        ${backBtn}
        <button class="close" data-act="close">Set sail (F)</button>
      </div>
    </div>
    <div class="p-body">
      <div class="p-stage">${scene}</div>
      <div class="p-drawer">${drawer}</div>
    </div>`;
  cells = {};
  panel.querySelectorAll('[data-k]').forEach(el => { cells[el.dataset.k] = el; });
  refreshPanel();
  if (hadFocus) ((focusSel && panel.querySelector(focusSel)) || panel.querySelector('.scene-wrap .active') || panel.querySelector('.scene-wrap button')).focus();
}

function openPanel(pi) {
  docked = pi; lastPort = pi; player.v = 0; sailLevel = 0; spyglass = false; showMap = false;
  portTab = 'overview'; marketSel = 0; tavSel = 'crew'; yardSel = 'repair';
  ports[pi].visited = true; ports[pi].charted = true; chartDirty = true;
  audio.dock();
  panel.style.display = 'flex';
  renderPortPanel();
}

function refreshPanel() {
  if (docked < 0) return;
  const p = ports[docked];
  if (cells.gold) cells.gold.textContent = gold;
  if (cells.hold) cells.hold.textContent = `${cargoUsed()} / ${hold}`;
  if (cells.hull) cells.hull.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
  if (cells.crew) {
    cells.crew.textContent = `${player.crew} / ${player.maxCrew}`;
    cells.crew.className = player.crew < player.maxCrew * 0.5 ? 'warn' : '';
  }
  if (cells.ammo) {
    cells.ammo.textContent = `${ammo} / ${ballCap()}`;
    cells.ammo.className = ammo <= 6 ? 'warn' : '';
  }
  if (cells.food) {
    cells.food.textContent = `${Math.floor(food)} / ${FOOD_CAP}`;
    cells.food.className = food < FOOD_CAP * 0.2 ? 'warn' : '';
  }
  if (cells.water) {
    cells.water.textContent = `${Math.floor(water)} / ${WATER_CAP}`;
    cells.water.className = water < WATER_CAP * 0.2 ? 'warn' : '';
  }
  if (portTab === 'market') {
    if (marketSel === 'prov') {
      const fp = foodPrice(p), fNeed = Math.ceil(FOOD_CAP - food), wNeed = Math.ceil(WATER_CAP - water);
      const allCost = fNeed * fp + wNeed * WATER_PRICE;
      cells.provInfo.textContent = p.pirate
        ? `Smuggled provisions: Food ${Math.floor(food)}/${FOOD_CAP} (${fp}g) · Water ${Math.floor(water)}/${WATER_CAP} (${WATER_PRICE}g)`
        : `Uses Grain & Salt: Food ${Math.floor(food)}/${FOOD_CAP} (${fp}g) · Water ${Math.floor(water)}/${WATER_CAP} (${WATER_PRICE}g)`;
      cells.food10.textContent = `+10 Food (${10 * fp}g)`;
      cells.resupply.textContent = allCost > 0 ? `Fill both (${allCost}g)` : 'Provisions full';
    } else if (cells.standInfo) {
      const i = marketSel;
      cells.standInfo.textContent = p.pirate
        ? `Fence pays ${sellPrice(p, i)}g each · In your hold: ${player.cargo[i]}`
        : `Port stock: ${Math.floor(p.stock[i])} · Buy: ${buyPrice(p, i)}g · Sell: ${sellPrice(p, i)}g · In your hold: ${player.cargo[i]}`;
    }
  } else if (portTab === 'tavern') {
    if (tavSel === 'crew' && cells.crewInfo) {
      const avail = Math.floor(p.crewAvail);
      cells.crewInfo.textContent = `${p.pirate ? 'Cutthroats' : 'Sailors'} looking for work: ${avail} · ${p.crewCost} gold each`;
      cells.crewStatus.textContent = player.crew < player.maxCrew * 0.5
        ? 'Your ship is short-handed! Sails, anchor, and cannons are slowed.'
        : `Current crew: ${player.crew} / ${player.maxCrew} (full efficiency)`;
      cells.hire1.textContent = `Hire 1 (${p.crewCost}g)`;
    } else if (tavSel === 'bartender') {
      if (p.pirate && cells.bribe) {
        const bCost = Math.ceil(notoriety * 3);
        cells.bribeInfo.textContent = notoriety > 0 ? `Current notoriety: ${Math.round(notoriety)}. Pay off officials to clear your name.` : 'Your record is clean with the Wardens.';
        cells.bribe.textContent = notoriety > 0 ? `Clear bounty (${bCost} gold)` : 'No bounty';
      } else if (cells.chart) {
        cells.chart.textContent = p.chartBought ? 'Local sea chart: owned' : 'Buy local sea chart (60 gold)';
        const hidden = piratePorts.filter(i => !ports[i].charted);
        cells.rumour.textContent = hidden.length ? 'Pirate Cove rumour (40 gold)' : 'All coves charted';
      }
    }
  } else if (portTab === 'shipyard') {
    if (yardSel === 'repair' && cells.repair) {
      const dmg = Math.ceil(player.maxHp - player.hp), rRate = repairRate(p);
      cells.hullTxt.textContent = `${Math.ceil(player.hp)} / ${player.maxHp}`;
      cells.hullBar.style.width = `${clamp((player.hp / player.maxHp) * 100, 0, 100)}%`;
      cells.repInfo.textContent = p.pirate ? 'Careening beach patch-up (cheap timber)' : `Uses Timber (${Math.floor(p.stock[1])} in port)`;
      cells.repair.textContent = dmg > 0 ? `Repair hull (${Math.ceil(dmg * rRate)} gold)` : 'Hull is sound';
    } else if (yardSel === 'ammo' && cells.ammoInfo) {
      const cap = ballCap(), need = cap - ammo, sp = shotPrice(p);
      cells.ammoInfo.textContent = p.pirate ? `Smuggled iron shot · ${sp}g per ball` : `Uses Iron (${Math.floor(p.stock[4])} in port) · ${sp}g per ball`;
      cells.ammo10.textContent = `+10 Shot (${10 * sp}g)`;
      cells.ammoFill.textContent = need > 0 ? `Fill shot (${need * sp}g)` : 'Locker full';
    } else if (yardSel === 'upgrades') {
      for (const k of p.upgrades) {
        if (cells['pip_' + k]) cells['pip_' + k].textContent = '●'.repeat(upg[k]) + '○'.repeat(UPG[k].max - upg[k]);
        if (cells['u_' + k]) cells['u_' + k].textContent = upg[k] >= UPG[k].max ? 'Maxed out' : `Upgrade (${upgCost(p, k)} gold)`;
      }
    }
  }
}

function closePanel() { docked = -1; panel.style.display = 'none'; audio.stopTavernMusic(); }
panel.addEventListener('click', e => {
  if (docked < 0) return;
  const tabEl = e.target.closest('[data-tab]');
  if (tabEl) {
    portTab = tabEl.dataset.tab;
    if (portTab === 'tavern') audio.startTavernMusic(false);
    else audio.stopTavernMusic();
    renderPortPanel();
    return;
  }
  const mEl = e.target.closest('[data-msel]');
  if (mEl) { marketSel = mEl.dataset.msel === 'prov' ? 'prov' : +mEl.dataset.msel; renderPortPanel(); return; }
  const tEl = e.target.closest('[data-tav]');
  if (tEl) {
    tavSel = tEl.dataset.tav;
    if (tavSel === 'bard') audio.startTavernMusic(true);
    renderPortPanel();
    return;
  }
  const yEl = e.target.closest('[data-yard]');
  if (yEl) { yardSel = yEl.dataset.yard; renderPortPanel(); return; }
  const b = e.target.closest('button');
  if (!b) return;
  const p = ports[docked], act = b.dataset.act;
  if (act === 'close') return closePanel();
  if (act === 'nextTune') { audio.startTavernMusic(true); return; }
  if (act === 'buy' || act === 'sell') {
    const g = +b.dataset.g;
    let n = +b.dataset.n, moved = 0;
    while (n-- > 0) {
      if (act === 'buy') {
        const c = buyPrice(p, g);
        if (gold < c || p.stock[g] < 1 || cargoUsed() >= hold) break;
        gold -= c; p.stock[g] -= 1; player.cargo[g]++; moved++;
      } else {
        if (player.cargo[g] < 1) break;
        gold += sellPrice(p, g); p.stock[g] += 1; player.cargo[g]--; moved++;
      }
    }
    if (moved > 0) { audio.coin(act === 'sell'); renderPortPanel(); return; }
  } else if (act === 'hire') {
    let n = +b.dataset.n, hired = 0;
    while (n-- > 0 && player.crew < player.maxCrew && p.crewAvail >= 1 && gold >= p.crewCost) {
      gold -= p.crewCost; p.crewAvail -= 1; player.crew++; hired++;
    }
    if (hired > 0) audio.coin(false);
  } else if (act === 'prov') {
    const kind = b.dataset.p, fp = foodPrice(p);
    let bought = 0;
    if (kind === 'food' || kind === 'all') {
      const want = kind === 'all' ? Math.ceil(FOOD_CAP - food) : Math.min(+b.dataset.n, Math.ceil(FOOD_CAP - food));
      const can = Math.min(want, Math.floor(gold / fp));
      if (can > 0) {
        gold -= can * fp; food = Math.min(FOOD_CAP, food + can); bought += can;
        p.stock[0] = Math.max(0, p.stock[0] - can * 0.15);
        p.stock[2] = Math.max(0, p.stock[2] - can * 0.08);
      }
    }
    if (kind === 'water' || kind === 'all') {
      const want = kind === 'all' ? Math.ceil(WATER_CAP - water) : Math.min(+b.dataset.n, Math.ceil(WATER_CAP - water));
      const can = Math.min(want, Math.floor(gold / WATER_PRICE));
      if (can > 0) { gold -= can * WATER_PRICE; water = Math.min(WATER_CAP, water + can); bought += can; }
    }
    if (bought > 0) audio.coin(false);
  } else if (act === 'ammo') {
    const cap = ballCap(), sp = shotPrice(p), want = Math.min(+b.dataset.n, cap - ammo);
    const can = Math.min(want, Math.floor(gold / sp));
    if (can > 0) {
      gold -= can * sp; ammo += can;
      p.stock[4] = Math.max(0, p.stock[4] - can * 0.25);
      audio.coin(false);
    }
  } else if (act === 'repair') {
    const rRate = repairRate(p), pts = Math.min(player.maxHp - player.hp, gold / rRate);
    if (pts > 0) {
      gold -= Math.ceil(pts * rRate); if (gold < 0) gold = 0;
      player.hp += pts;
      p.stock[1] = Math.max(0, p.stock[1] - pts * 0.15);
      audio.upgrade(false);
      renderPortPanel();
      return;
    }
  } else if (act === 'chart') {
    if (!p.chartBought && gold >= 60) {
      gold -= 60;
      p.chartBought = true;
      revealChart(p.x, p.y, 3800, false);
      audio.chart();
      toast(`Purchased local sea chart for ${p.name}'s waters.`);
    }
  } else if (act === 'rumour') {
    const hidden = piratePorts.filter(i => !ports[i].charted);
    if (hidden.length && gold >= 40) {
      gold -= 40;
      const cp = ports[hidden[0]];
      revealChart(cp.x, cp.y, 1100, true);
      audio.chart();
      toast(`Marked hidden cove ${cp.name} on your sea chart!`);
    }
  } else if (act === 'bribe') {
    const bCost = Math.ceil(notoriety * 3);
    if (notoriety > 0 && gold >= bCost) {
      gold -= bCost;
      notoriety = 0;
      audio.coin(false);
      toast('Bounty cleared! Lawful ports will welcome you again.');
    }
  } else if (act === 'upg') {
    const k = b.dataset.u, cost = upgCost(p, k);
    if (p.upgrades.includes(k) && upg[k] < UPG[k].max && gold >= cost) {
      gold -= cost; upg[k]++;
      p.stock[UPG_MAT[k]] = Math.max(0, p.stock[UPG_MAT[k]] - 12);
      if (k === 'hull') { player.maxHp += 40; player.hp += 40; }
      if (k === 'cannons') player.cannons += 2;
      if (k === 'hold') hold += 20;
      if (k === 'sails') player.speed = KIND.player.speed * (1 + upg.sails * 0.08);
      audio.upgrade(true);
    }
  }
  refreshPanel();
});

// ---------- update ----------
let panelT = 0, gullT = 2.5;
function nearShore() {
  for (const r of [110, 210, 320]) {
    let sx = 0, hits = 0;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, x = player.x + Math.cos(a) * r, y = player.y + Math.sin(a) * r;
      if (x >= 0 && y >= 0 && x < WORLD && y < WORLD && isLand(x, y)) { sx += Math.cos(a); hits++; }
    }
    if (hits > 0) return { pan: clamp((sx / hits) * 0.85, -0.85, 0.85), closeness: 1 - (r - 110) / 340 };
  }
  return null;
}
function update(dt) {
  time += dt;
  windA += (Math.sin(time * 0.07) * 0.03 + Math.sin(time * 0.013 + 2) * 0.02) * dt;
  for (const p of ports) {
    for (let g = 0; g < G; g++) {
      p.stock[g] = clamp(p.stock[g] + (p.prodRate[g] - p.consRate[g]) * dt + (p.natural[g] - p.stock[g]) * 0.0012 * dt, 0, p.maxStock);
    }
    const fed = clamp((p.stock[0] + p.stock[2]) / 120, 0.25, 1.4);
    p.crewAvail = Math.min(p.maxCrewPool, p.crewAvail + 0.03 * p.size * fed * dt);
  }
  notoriety = Math.max(0, notoriety - 0.6 * dt);
  harbourWarnT -= dt;
  lowProvWarnT -= dt;
  ammoWarnT -= dt;
  squallWarnT -= dt;
  updateStorms(dt);

  // player
  if (player.dead) {
    spyglass = false; anchored = false; anchorT = 0;
    deathT -= dt;
    if (deathT <= 0) { gold = Math.floor(gold * 0.7); notoriety = 0; sailLevel = 0; food = FOOD_CAP; water = WATER_CAP; ammo = 20; starveT = 0; resetShip(player); toast(`Washed ashore at ${ports[lastPort].name}. You lost your cargo and some gold.`); }
  } else if (docked >= 0) {
    stepShip(player, dt, 0, 0);
    panelT -= dt; if (panelT <= 0) { panelT = 0.5; refreshPanel(); }
  } else {
    if (anchorT > 0) {
      anchorT -= dt;
      if (anchorT <= 0) {
        anchorT = 0;
        anchored = anchorTarget;
        toast(anchored ? 'Anchor dropped.' : 'Anchor weighed.');
      }
    }
    if (spyglass) {
      const pan = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
      spyAngle = (spyAngle + pan * 1.15 * dt + TAU) % TAU;
      stepShip(player, dt, 0, sailLevel / 2);
    } else {
      const turn = (keys.d || keys.arrowright ? 1 : 0) - (keys.a || keys.arrowleft ? 1 : 0);
      stepShip(player, dt, turn, sailLevel / 2);
      if (keys.q || keys[' ']) playerFire(-1);
      if (keys.e || keys[' ']) playerFire(1);
    }
    // Full-sail hull strain deep inside a storm core
    if (playerStorm > 0.65 && player.sailNow > 0.78 && !anchored) {
      if (squallWarnT <= 0) { squallWarnT = 10; toast('Heavy squall! Reef sails to half or furled!'); }
      squallT += dt;
      if (squallT >= 2.8) { squallT = 0; damage(player, null, 2); }
    } else squallT = 0;
    // Crew consumes food & water while at sea
    food = Math.max(0, food - player.crew * 0.010 * dt);
    water = Math.max(0, water - player.crew * 0.014 * dt);
    if ((food < FOOD_CAP * 0.15 || water < WATER_CAP * 0.15) && lowProvWarnT <= 0) {
      lowProvWarnT = 25;
      toast(water < food ? 'Fresh water is running low!' : 'Food rations are running low!');
    }
    if (food <= 0 || water <= 0) {
      starveT += dt;
      if (starveT >= 12) {
        starveT = 0;
        if (player.crew > 1) {
          player.crew--;
          toast(water <= 0 ? 'A crewman succumbed to thirst! Reach a port!' : 'A crewman starved! Reach a port!');
        }
      }
    } else starveT = 0;
  }
  if (!player.dead && Math.hypot(player.x - lastRevealX, player.y - lastRevealY) > 90) {
    lastRevealX = player.x; lastRevealY = player.y;
    revealChart(player.x, player.y, 760);
  }
  nearPort = -1;
  if (!player.dead) for (let i = 0; i < NP; i++) if (Math.hypot(ports[i].dx - player.x, ports[i].dy - player.y) < 170) nearPort = i;

  // AI ships
  for (const s of ships) {
    if (s === player) continue;
    if (s.dead) { s.respawn -= dt; if (s.respawn <= 0) resetShip(s); continue; }
    if (s.kind === 'trader') updateTrader(s, dt); else updateFighter(s, dt);
  }

  // ship-to-ship collisions
  for (let i = 0; i < ships.length; i++) {
    const a = ships[i];
    if (a.dead || a.state === 'docked' || (a === player && docked >= 0)) continue;
    const la = KIND[a.kind].len;
    for (let j = i + 1; j < ships.length; j++) {
      const b = ships[j];
      if (b.dead || b.state === 'docked' || (b === player && docked >= 0)) continue;
      const lb = KIND[b.kind].len, minD = (la + lb) * 0.62;
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 >= minD * minD) continue;
      const d = Math.sqrt(d2) || 0.01, nx = dx / d, ny = dy / d, push = (minD - d) * 0.52;
      if (!isLand(a.x - nx * push, a.y - ny * push)) { a.x -= nx * push; a.y -= ny * push; }
      if (!isLand(b.x + nx * push, b.y + ny * push)) { b.x += nx * push; b.y += ny * push; }
      const rvx = Math.cos(a.a) * a.v - Math.cos(b.a) * b.v, rvy = Math.sin(a.a) * a.v - Math.sin(b.a) * b.v;
      const impact = Math.max(Math.abs(rvx * nx + rvy * ny), Math.max(Math.abs(a.v), Math.abs(b.v)) * 0.5);
      a.v *= 0.55; b.v *= 0.55;
      if (impact > 6) {
        if (a.bumpT <= 0) { a.bumpT = 0.55; damage(a, b, Math.max(2, Math.round(impact * 0.14 * (lb / la)))); }
        if (!b.dead && b.bumpT <= 0) { b.bumpT = 0.55; damage(b, a, Math.max(2, Math.round(impact * 0.14 * (la / lb)))); }
      }
    }
  }

  // cannonballs
  for (let i = balls.length - 1; i >= 0; i--) {
    const b = balls[i];
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    let gone = b.life <= 0 || isLand(b.x, b.y);
    if (!gone) for (const s of ships) {
      if (s === b.owner || s.dead) continue;
      const dx = s.x - b.x, dy = s.y - b.y;
      if (dx * dx + dy * dy < 240) { damage(s, b.owner, BALL_DMG); gone = true; break; }
    }
    if (gone) {
      if (b.life <= 0) {
        parts.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0.4, max: 0.4, r: 6, col: '200,230,255' });
        audio.splash(b.x, b.y);
      }
      balls.splice(i, 1);
    }
  }
  for (let i = parts.length - 1; i >= 0; i--) { const p = parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; if (p.life <= 0) parts.splice(i, 1); }

  // floating crates
  for (let i = crates.length - 1; i >= 0; i--) {
    const c = crates[i];
    c.life -= dt;
    const cur = currentAt(c.x, c.y);
    const cx = c.x + cur.x * dt * 0.85, cy = c.y + cur.y * dt * 0.85;
    if (!isLand(cx, cy)) { c.x = cx; c.y = cy; }
    if (!player.dead && Math.hypot(c.x - player.x, c.y - player.y) < 30) {
      if (c.good === -1) { gold += c.qty; toast(`Salvaged ${c.qty} gold`); audio.salvage(true); c.qty = 0; }
      else if (c.good === -2) {
        const take = Math.min(c.qty, ballCap() - ammo);
        if (take > 0) { ammo += take; c.qty -= take; toast(`Salvaged ${take} cannonballs`); audio.salvage(false); }
      } else {
        const take = Math.min(c.qty, hold - cargoUsed());
        if (take > 0) { player.cargo[c.good] += take; c.qty -= take; toast(`Salvaged ${take} ${GOODS[c.good].n}`); audio.salvage(false); }
      }
    }
    if (c.life <= 0 || c.qty <= 0) crates.splice(i, 1);
  }

  if (toastT > 0) { toastT -= dt; if (toastT <= 0) toastEl.style.opacity = 0; }
  audio.updateAmbient(player.v, docked >= 0, playerStorm);
  updateStreaks(dt);
  gullT -= dt;
  if (gullT <= 0) {
    const sh = !player.dead && playerStorm < 0.35 ? nearShore() : null;
    if (sh) { audio.gull(sh.pan, sh.closeness); gullT = 4.5 + Math.random() * 6.5; }
    else gullT = 1.5;
  }
}

// ---------- render ----------
const canvas = $('c'), ctx = canvas.getContext('2d', { alpha: false });
let W = 0, H = 0;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize); resize();

// Painted top-down sprites & seamless ocean tile
let oceanImg = null;
{
  const oi = new Image();
  oi.onload = () => { oceanImg = oi; };
  oi.src = 'assets/ocean.jpg';
}
const shipImgs = {};
for (const k of ['player', 'trader', 'raider', 'warden']) {
  const im = new Image();
  im.src = `assets/ship_${k}.png`;
  shipImgs[k] = im;
}

// Pre-painted golden-hour watercolor canopy sprites (3 variations, warm NW sunlit tips & cool SE cast shadows)
const treeSprites = [0, 1, 2].map(v => {
  const tc = document.createElement('canvas');
  tc.width = tc.height = 64;
  const g = tc.getContext('2d');
  // Longer cool-slate golden-hour SE cast shadow
  g.fillStyle = 'rgba(14, 24, 34, 0.32)';
  g.beginPath(); g.ellipse(38, 39, 22, 19, 0.25, 0, TAU); g.fill();
  // Deep cool-emerald shadow base -> warm olive midtones -> golden-hour NW sunlit crown
  const baseCols = v === 0 ? ['#1e4430', '#336838', '#5d8e42', '#9ab654', '#cfc868']
    : v === 1 ? ['#244c32', '#3f763c', '#709e48', '#abc458', '#dcd272']
    : ['#193d32', '#2b5e3c', '#4b804a', '#82aa54', '#b8c46a'];
  for (let i = 0; i < 42; i++) {
    const a = h2(i * 11 + v * 37, 19) * TAU;
    const rad = Math.sqrt(h2(i * 23 + v * 13, 41)) * 16.5;
    const bx = 29 + Math.cos(a) * rad, by = 29 + Math.sin(a) * rad;
    const dr = 4.5 + h2(i * 7 + v, 73) * 6.2;
    const nw = clamp((-Math.cos(a) - Math.sin(a)) * 0.5 + 0.5, 0, 1);
    const ci = Math.min(4, Math.floor((nw * 0.8 + h2(i, v + 5) * 0.3) * 4.4));
    g.fillStyle = baseCols[ci];
    g.globalAlpha = ci === 4 ? 0.65 : 0.78;
    g.beginPath(); g.arc(bx, by, dr, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  return tc;
});

// Pre-rendered soft radial sprites (eliminates per-frame createRadialGradient allocations)
function mkRadialSpr(size, stops) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d'), h = size / 2;
  const gr = g.createRadialGradient(h, h, size * 0.06, h, h, h);
  for (const [t, col] of stops) gr.addColorStop(t, col);
  g.fillStyle = gr; g.fillRect(0, 0, size, size);
  return c;
}
const cloudSpr = mkRadialSpr(128, [[0, 'rgba(18,30,46,0.11)'], [1, 'rgba(18,30,46,0)']]);
const stormSpr = mkRadialSpr(256, [[0, 'rgba(10,18,28,0.52)'], [0.62, 'rgba(14,24,36,0.28)'], [1, 'rgba(14,24,36,0)']]);
const puffSpr = mkRadialSpr(128, [[0, 'rgba(14,22,34,0.28)'], [1, 'rgba(14,22,34,0)']]);
const flashSpr = mkRadialSpr(128, [[0, 'rgba(215,238,255,0.55)'], [1, 'rgba(180,215,255,0)']]);
const lanternSpr = mkRadialSpr(32, [[0, 'rgba(255,220,120,0.9)'], [1, 'rgba(255,190,80,0)']]);
const beamSpr = (() => {
  const c = document.createElement('canvas'); c.width = 96; c.height = 48;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 24, 96, 24);
  gr.addColorStop(0, 'rgba(255, 232, 150, 0.42)');
  gr.addColorStop(0.55, 'rgba(255, 224, 130, 0.14)');
  gr.addColorStop(1, 'rgba(255, 220, 120, 0)');
  g.fillStyle = gr;
  g.beginPath(); g.moveTo(0, 22); g.lineTo(96, 4); g.lineTo(96, 44); g.lineTo(0, 26); g.closePath(); g.fill();
  return c;
})();

// Pre-rendered painterly golden-hour island prop sprites (palm, pine, crag, bush)
const palmSpr = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  // Long warm-hour SE shadow
  g.fillStyle = 'rgba(16, 26, 30, 0.28)'; g.beginPath(); g.ellipse(39, 40, 17, 13, 0.3, 0, TAU); g.fill();
  // Curved warm-umber trunk
  g.strokeStyle = '#6e4a28'; g.lineWidth = 3.6; g.lineCap = 'round';
  g.beginPath(); g.moveTo(20, 36); g.quadraticCurveTo(27, 30, 33, 31); g.stroke();
  g.strokeStyle = '#9e7444'; g.lineWidth = 1.4;
  g.beginPath(); g.moveTo(20, 35); g.quadraticCurveTo(26, 29, 32, 30); g.stroke();
  // 7 feathery fronds with golden-hour NW sunlit tips & darker emerald undersides
  for (let f = 0; f < 7; f++) {
    const fa = f * (TAU / 7) + 0.25;
    const nw = (-Math.cos(fa) - Math.sin(fa)) > 0;
    const ex = 33 + Math.cos(fa) * 21, ey = 31 + Math.sin(fa) * 21;
    const cx = 33 + Math.cos(fa + 0.22) * 11, cy = 31 + Math.sin(fa + 0.22) * 11;
    g.strokeStyle = nw ? '#568d3a' : '#2d6130'; g.lineWidth = 3.8;
    g.beginPath(); g.moveTo(33, 31); g.quadraticCurveTo(cx, cy, ex, ey); g.stroke();
    g.strokeStyle = nw ? '#b4c658' : '#4a853c'; g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(33, 31); g.quadraticCurveTo(cx - 0.8, cy - 0.8, ex, ey); g.stroke();
  }
  g.fillStyle = '#5c381a'; g.beginPath(); g.arc(33, 31, 2.8, 0, TAU); g.fill();
  return c;
})();
const pineSpr = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  // Soft cool SE shadow
  g.fillStyle = 'rgba(10, 20, 28, 0.34)'; g.beginPath(); g.ellipse(37, 38, 19, 17, 0.2, 0, TAU); g.fill();
  // Layered painterly spruce brush clusters (no spiky polygon star)
  const tiers = [
    { r: 19, n: 12, col: '#183d2c', off: 0 },
    { r: 14, n: 10, col: '#285c3a', off: -1.5 },
    { r: 9, n: 8, col: '#4a8046', off: -3 },
    { r: 5, n: 6, col: '#8cb058', off: -4.5 }
  ];
  for (const t of tiers) {
    g.fillStyle = t.col;
    for (let i = 0; i < t.n; i++) {
      const a = (i / t.n) * TAU + t.r;
      const bx = 31 + t.off + Math.cos(a) * t.r * 0.55;
      const by = 31 + t.off + Math.sin(a) * t.r * 0.55;
      g.beginPath(); g.arc(bx, by, t.r * 0.42, 0, TAU); g.fill();
    }
  }
  return c;
})();
const cragSpr = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  // Cool slate-blue SE cast shadow
  g.fillStyle = 'rgba(16, 22, 32, 0.36)'; g.beginPath(); g.ellipse(38, 39, 21, 15, 0.22, 0, TAU); g.fill();
  // Shaded limestone base
  g.fillStyle = '#6f6a62'; g.beginPath();
  g.moveTo(11, 33); g.lineTo(23, 14); g.lineTo(44, 18); g.lineTo(52, 36); g.lineTo(36, 49); g.lineTo(17, 44); g.closePath(); g.fill();
  // Warm golden-hour NW sunlit face
  g.fillStyle = '#cbbba0'; g.beginPath();
  g.moveTo(12, 32); g.lineTo(24, 15); g.lineTo(41, 22); g.lineTo(30, 35); g.closePath(); g.fill();
  // Warm sunlit ridge highlight
  g.fillStyle = '#e8dcc2'; g.beginPath();
  g.moveTo(16, 28); g.lineTo(24, 17); g.lineTo(34, 22); g.lineTo(25, 29); g.closePath(); g.fill();
  // Subtle mossy crevice dab
  g.fillStyle = 'rgba(72, 108, 54, 0.55)'; g.beginPath(); g.arc(28, 37, 4.5, 0, TAU); g.arc(38, 32, 3.5, 0, TAU); g.fill();
  return c;
})();
const bushSpr = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(14, 24, 26, 0.25)'; g.beginPath(); g.ellipse(27, 27, 13, 11, 0.2, 0, TAU); g.fill();
  g.fillStyle = '#3c6e34'; g.beginPath(); g.arc(22, 24, 11, 0, TAU); g.arc(29, 22, 8.5, 0, TAU); g.fill();
  g.fillStyle = '#6e9e42'; g.beginPath(); g.arc(20, 21, 7.5, 0, TAU); g.fill();
  g.fillStyle = '#b4c25a'; g.beginPath(); g.arc(17, 18, 4.2, 0, TAU); g.fill();
  return c;
})();

// Pre-rendered painterly colonial harbour buildings (3 terracotta variants + 2 weathered pirate shacks)
function mkHouseSpr(wall, roofLit, roofDark, ridge, isPirate) {
  const c = document.createElement('canvas'); c.width = c.height = 48;
  const g = c.getContext('2d');
  // Warm golden-hour SE cast shadow
  g.fillStyle = 'rgba(14, 20, 30, 0.38)';
  g.beginPath(); g.roundRect(14, 15, 26, 24, 3); g.fill();
  // Stucco / timber walls
  g.fillStyle = wall;
  g.fillRect(10, 11, 25, 23);
  // Subtle wall shade on bottom/right edge
  g.fillStyle = 'rgba(42, 28, 16, 0.22)';
  g.fillRect(10, 30, 25, 4); g.fillRect(31, 11, 4, 23);
  // Pitched terracotta / timber roof (NW sunlit slope + SE shaded slope)
  g.fillStyle = roofLit;
  g.beginPath(); g.moveTo(8, 10); g.lineTo(37, 10); g.lineTo(37, 22); g.lineTo(8, 22); g.closePath(); g.fill();
  g.fillStyle = roofDark;
  g.beginPath(); g.moveTo(8, 22); g.lineTo(37, 22); g.lineTo(37, 34); g.lineTo(8, 34); g.closePath(); g.fill();
  // Painterly roof tile / plank texture lines
  g.strokeStyle = isPirate ? 'rgba(30,20,14,0.32)' : 'rgba(110,36,18,0.28)'; g.lineWidth = 1;
  for (let x = 12; x <= 34; x += 4.5) {
    g.beginPath(); g.moveTo(x, 10); g.lineTo(x, 34); g.stroke();
  }
  // Sunlit ridge beam + tiny stone chimney
  g.strokeStyle = ridge; g.lineWidth = 2.2;
  g.beginPath(); g.moveTo(8, 22); g.lineTo(37, 22); g.stroke();
  g.fillStyle = isPirate ? '#4e3c2e' : '#d6c4a4';
  g.fillRect(27, 13, 5, 5);
  g.fillStyle = '#2a201a'; g.fillRect(28.2, 14.2, 2.6, 2.6);
  // Soft inked painterly outline
  g.strokeStyle = 'rgba(36, 22, 12, 0.45)'; g.lineWidth = 1.2;
  g.strokeRect(8.5, 10.5, 28, 23);
  return c;
}
const houseSprs = [
  mkHouseSpr('#f0dfc0', '#d96c45', '#a64228', '#f0a06a', false),
  mkHouseSpr('#ead2aa', '#c95c38', '#8f3620', '#e6905c', false),
  mkHouseSpr('#f5e8cc', '#c87e3c', '#945622', '#e8b068', false)
];
const pirateHouseSprs = [
  mkHouseSpr('#7a5b3e', '#5a4332', '#3a2a20', '#8c6b4e', true),
  mkHouseSpr('#6c523c', '#6a3c2c', '#45241a', '#965c42', true)
];

// Pre-rendered painterly top-down Iron Mine & Quarry sprite (terraced rock pit, tunnel adit, rail tracks, ore heap & shed)
const mineSpr = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 96;
  const g = c.getContext('2d');
  // Soft dusty quarry apron blending into surrounding terrain
  const bg = g.createRadialGradient(48, 48, 12, 48, 48, 44);
  bg.addColorStop(0, 'rgba(132, 114, 88, 0.72)');
  bg.addColorStop(0.68, 'rgba(132, 114, 88, 0.36)');
  bg.addColorStop(1, 'rgba(132, 114, 88, 0)');
  g.fillStyle = bg; g.fillRect(0, 0, 96, 96);

  // Irregular terraced quarry rock walls (outer sunlit rim -> mid ledge -> deep pit)
  const poly = (pts, col) => {
    g.fillStyle = col; g.beginPath();
    pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y));
    g.closePath(); g.fill();
  };
  // Outer rocky cliff lip (warm sunlit NW, shaded SE)
  poly([[20,42],[28,22],[50,16],[72,24],[78,44],[70,66],[48,72],[26,64]], '#8c7d66');
  poly([[20,42],[28,22],[50,16],[66,22],[54,34],[32,38]], '#b8a88c'); // NW sunlit lip
  // Mid excavated terrace
  poly([[28,44],[34,29],[52,24],[66,32],[68,48],[60,60],[44,63],[30,56]], '#5e554a');
  // Deep shaded quarry floor & tunnel adit opening
  poly([[36,44],[42,33],[56,31],[62,42],[56,52],[42,53]], '#2e2924');
  poly([[41,37],[51,33],[55,41],[44,44]], '#161311'); // dark shaft entrance

  // Heavy timber portal framing the mine adit
  g.strokeStyle = '#6e4724'; g.lineWidth = 2.6; g.lineCap = 'butt';
  g.beginPath();
  g.moveTo(41, 34); g.lineTo(54, 34); // cross lintel
  g.moveTo(43, 34); g.lineTo(43, 43); // left post
  g.moveTo(52, 34); g.lineTo(52, 43); // right post
  g.stroke();

  // Narrow wooden mine-cart rails curving out of the pit to the south-west
  g.strokeStyle = '#5c3b1e'; g.lineWidth = 1.4;
  for (let t = 0; t <= 1; t += 0.14) {
    const rx = 47 - t * 18, ry = 43 + t * 28;
    g.beginPath(); g.moveTo(rx - 3.5, ry - 1.5); g.lineTo(rx + 3.5, ry + 1.5); g.stroke();
  }
  g.strokeStyle = '#8f8880'; g.lineWidth = 1.1;
  g.beginPath();
  g.moveTo(45.5, 42); g.lineTo(27.5, 70);
  g.moveTo(49.5, 43.5); g.lineTo(31.5, 71.5);
  g.stroke();

  // Tiny iron ore cart on the rails
  g.save(); g.translate(38, 56); g.rotate(0.55);
  g.fillStyle = 'rgba(14,18,24,0.35)'; g.fillRect(-3.5, -2.5, 9, 7);
  g.fillStyle = '#6e4522'; g.fillRect(-4.5, -3.5, 9, 7);
  g.fillStyle = '#4a4e54'; g.fillRect(-3, -2, 6, 4);
  g.restore();

  // Jagged dark-iron ore & rubble boulders heaped beside the pit
  const rocks = [
    [66, 58, 6.5, '#464a50', '#7e848c'],
    [73, 52, 5.2, '#3d4046', '#6e737a'],
    [62, 65, 4.8, '#544e46', '#8c8376'],
    [24, 52, 5.0, '#5a534a', '#968b7a'],
    [29, 25, 4.5, '#665e52', '#a89c88']
  ];
  for (const [rx, ry, rr, dark, lit] of rocks) {
    g.fillStyle = 'rgba(14,18,26,0.3)';
    g.beginPath(); g.ellipse(rx + 2, ry + 2.5, rr, rr * 0.78, 0.2, 0, TAU); g.fill();
    g.fillStyle = dark;
    g.beginPath();
    g.moveTo(rx - rr, ry + 1); g.lineTo(rx - rr * 0.4, ry - rr * 0.85);
    g.lineTo(rx + rr * 0.7, ry - rr * 0.5); g.lineTo(rx + rr, ry + rr * 0.35);
    g.lineTo(rx + rr * 0.1, ry + rr * 0.85); g.closePath(); g.fill();
    g.fillStyle = lit;
    g.beginPath();
    g.moveTo(rx - rr * 0.85, ry); g.lineTo(rx - rr * 0.35, ry - rr * 0.75);
    g.lineTo(rx + rr * 0.35, ry - rr * 0.35); g.lineTo(rx - rr * 0.1, ry + rr * 0.2);
    g.closePath(); g.fill();
  }

  // Small weathered timber mine shed on the upper-right rim
  g.drawImage(pirateHouseSprs[0], 56, 12, 24, 24);
  return c;
})();

const DOT = { player: '#ffffff', trader: '#e6c98f', raider: '#ff4a3a', warden: '#5aa0e6' };

// sea current visual streaks
const streaks = Array.from({ length: 95 }, () => ({ x: 0, y: 0, life: 0, max: 1, pts: [] }));
function respawnStreak(st) {
  const hw = (W / zoom) * 0.65, hh = (H / zoom) * 0.65;
  st.x = player.x + (Math.random() * 2 - 1) * hw;
  st.y = player.y + (Math.random() * 2 - 1) * hh;
  st.max = 2.2 + Math.random() * 2.2;
  st.life = st.max;
  st.pts = [st.x, st.y];
}
function updateStreaks(dt) {
  const hw = (W / zoom) * 0.72, hh = (H / zoom) * 0.72;
  for (const st of streaks) {
    st.life -= dt;
    if (st.life <= 0 || Math.abs(st.x - player.x) > hw || Math.abs(st.y - player.y) > hh || isLand(st.x, st.y)) {
      respawnStreak(st);
      continue;
    }
    const cur = currentAt(st.x, st.y);
    const spd = Math.hypot(cur.x, cur.y);
    if (spd < 1.5) { st.life = 0; continue; }
    st.x += cur.x * 2.4 * dt;
    st.y += cur.y * 2.4 * dt;
    st.pts.push(st.x, st.y);
    if (st.pts.length > 14) st.pts.splice(0, 2);
  }
}

function drawShip(s) {
  const k = KIND[s.kind], L = k.len, Wd = L * 0.42;
  if (s.wake.length >= 4) {
    for (let i = 2; i < s.wake.length; i += 2) {
      const f = i / s.wake.length;
      ctx.strokeStyle = `rgba(235,248,255,${(0.3 * f).toFixed(3)})`;
      ctx.lineWidth = 1.0 + 3.0 * (1 - f);
      ctx.beginPath(); ctx.moveTo(s.wake[i - 2], s.wake[i - 1]); ctx.lineTo(s.wake[i], s.wake[i + 1]); ctx.stroke();
    }
  }
  ctx.save();
  ctx.translate(s.x, s.y); ctx.rotate(s.a);

  // Subtle bow V-wake foam when underway
  const spdF = clamp(Math.abs(s.v) / 55, 0, 1);
  if (spdF > 0.12) {
    ctx.strokeStyle = `rgba(235,248,255,${(0.28 * spdF).toFixed(2)})`;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(L * 0.92, 0); ctx.lineTo(-L * 0.65, -Wd * (1.2 + spdF * 0.7));
    ctx.moveTo(L * 0.92, 0); ctx.lineTo(-L * 0.65, Wd * (1.2 + spdF * 0.7));
    ctx.stroke();
  }

  if (s === player && anchored) {
    const r = 6 + ((time * 8) % 10);
    ctx.strokeStyle = `rgba(210,238,255,${(0.32 * (1 - (r - 6) / 10)).toFixed(2)})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(L + 10, 0, r, 0, TAU); ctx.stroke();
    ctx.strokeStyle = 'rgba(40, 36, 30, 0.85)'; ctx.lineWidth = 1.8; ctx.setLineDash([2, 2]);
    ctx.beginPath(); ctx.moveTo(L - 2, 0); ctx.lineTo(L + 10, 0); ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#2d2824';
    ctx.beginPath(); ctx.arc(L + 10, 0, 2.4, 0, TAU); ctx.fill();
  }

  // Water drop shadow
  ctx.fillStyle = 'rgba(4, 14, 24, 0.34)';
  ctx.beginPath();
  ctx.ellipse(2, 4, L * 1.15, Wd * 0.92, 0, 0, TAU);
  ctx.fill();

  const simg = shipImgs[s.kind];
  if (simg && simg.complete && simg.naturalWidth > 0) {
    const sw = L * 2.85, sh = sw * (simg.naturalHeight / simg.naturalWidth);
    ctx.drawImage(simg, -sw * 0.46, -sh * 0.5, sw, sh);
  } else {
    // Fallback painterly hull & sails while sprite loads
    ctx.fillStyle = k.hull; ctx.strokeStyle = 'rgba(32,20,10,0.34)'; ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(L, 0); ctx.quadraticCurveTo(L * 0.2, -Wd, -L, -Wd * 0.72);
    ctx.lineTo(-L, Wd * 0.72); ctx.quadraticCurveTo(L * 0.2, Wd, L, 0);
    ctx.fill(); ctx.stroke();
    const belly = 2.2 + 7.5 * s.sailNow;
    for (const mx of [L * 0.3, -L * 0.38]) {
      ctx.fillStyle = k.sail;
      ctx.beginPath(); ctx.moveTo(mx, -Wd * 1.2); ctx.quadraticCurveTo(mx + belly, 0, mx, Wd * 1.2); ctx.closePath(); ctx.fill();
    }
  }

  // Fluttering wind pennant on mainmast
  const pAng = angDiff(s.a, windA);
  ctx.save(); ctx.translate(L * 0.28, 0); ctx.rotate(pAng);
  ctx.fillStyle = s.kind === 'raider' ? '#c92a22' : s.kind === 'warden' ? '#367bc7' : s === player ? '#e8c374' : '#d6b472';
  const wave = Math.sin(time * 9 + s.x) * 1.1;
  ctx.beginPath(); ctx.moveTo(0, -1.2); ctx.lineTo(7, wave); ctx.lineTo(0, 1.2); ctx.closePath(); ctx.fill();
  ctx.restore();

  // Warm stern lantern glow in dark storm weather
  if (stormDark > 0.22) {
    ctx.globalAlpha = stormDark * 0.9;
    ctx.drawImage(lanternSpr, -L * 0.85 - 11, -11, 22, 22);
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  if (s.hp < s.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(s.x - 14, s.y - 24, 28, 4);
    ctx.fillStyle = s.hp / s.maxHp > 0.4 ? '#6fd66f' : '#ff5a4a'; ctx.fillRect(s.x - 14, s.y - 24, 28 * Math.max(0, s.hp / s.maxHp), 4);
  }
}

function drawWaves(vx0, vy0, vw, vh) {
  const step = 130;
  const wx0 = Math.floor(vx0 / step) * step - step;
  const wy0 = Math.floor(vy0 / step) * step - step;
  const wx1 = vx0 + vw + step, wy1 = vy0 + vh + step;
  const wc = Math.cos(windA), ws = Math.sin(windA);
  const px = -ws, py = wc;
  const driftX = (wc * time * 10) % step, driftY = (ws * time * 10) % step;
  const st = playerStorm;
  ctx.lineCap = 'round';
  ctx.strokeStyle = st > 0.2 ? `rgba(224,240,252,${(0.24 + st * 0.18).toFixed(2)})` : 'rgba(255,240,204,0.18)';
  ctx.lineWidth = st > 0.25 ? 1.7 : 1.2;
  ctx.beginPath();
  for (let gy = wy0; gy <= wy1; gy += step) {
    for (let gx = wx0; gx <= wx1; gx += step) {
      const ix = Math.round(gx / step), iy = Math.round(gy / step);
      const x = gx + (h2(ix, iy) - 0.5) * 80 + driftX;
      const y = gy + (h2(ix + 31, iy + 17) - 0.5) * 80 + driftY;
      if (x < vx0 - 24 || x > vx0 + vw + 24 || y < vy0 - 24 || y > vy0 + vh + 24) continue;
      if (isLand(x, y)) continue;
      if (Math.sin(time * (1.7 + st * 1.3) + ix * 1.3 + iy * 2.1) < 0.05 && st < 0.25) continue;
      const len = 10 + h2(ix * 7, iy * 5) * 10 + st * 7;
      ctx.moveTo(x - px * len, y - py * len);
      ctx.quadraticCurveTo(x - wc * (3 + st * 2), y - ws * (3 + st * 2), x + px * len, y + py * len);
    }
  }
  ctx.stroke();
}

function bakeIslandFoliage(is) {
  const sc = 1.35, pad = 32, R = is.r * 1.25 + pad;
  const sz = Math.ceil(R * 2 * sc);
  const fc = document.createElement('canvas');
  fc.width = fc.height = sz;
  const g = fc.getContext('2d');
  const x0 = is.x - R, y0 = is.y - R;
  is.reefs = [];
  for (const d of is.details) {
    if (d.type === 'reef') { is.reefs.push(d); continue; }
    const dx = (d.x - x0) * sc, dy = (d.y - y0) * sc;
    let spr, mul;
    if (d.type === 'tree') { spr = treeSprites[Math.floor(d.v * 3) % 3]; mul = 2.8; }
    else if (d.type === 'palm') { spr = palmSpr; mul = 2.9; }
    else if (d.type === 'pine') { spr = pineSpr; mul = 2.6; }
    else if (d.type === 'crag') { spr = cragSpr; mul = 2.5; }
    else { spr = bushSpr; mul = 2.8; }
    const s = d.s * mul * sc;
    g.drawImage(spr, dx - s * 0.5, dy - s * 0.5, s, s);
  }
  is.foliage = { canvas: fc, x: x0, y: y0, size: R * 2 };
}

function drawReef(d) {
  const { x, y, s } = d;
  const surf = 0.5 + 0.5 * Math.sin(time * 2.2 + x * 0.05);
  ctx.strokeStyle = `rgba(235, 250, 255, ${(0.22 + surf * 0.26).toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(x, y, s + 2.5 + surf * 3.5, 0, TAU); ctx.stroke();
  ctx.drawImage(cragSpr, x - s * 1.1, y - s * 1.1, s * 2.2, s * 2.2);
}

function drawLandmark(lm) {
  ctx.save();
  ctx.translate(lm.x, lm.y);
  if (lm.type === 'mine') {
    ctx.drawImage(mineSpr, -38, -38, 76, 76);
  } else if (lm.type === 'grain') {
    // Golden-hour wheat plots + painted stone windmill
    ctx.rotate(lm.ang);
    ctx.fillStyle = '#e0ba58'; ctx.strokeStyle = '#a3802e'; ctx.lineWidth = 1.1;
    ctx.fillRect(-26, -16, 24, 15); ctx.strokeRect(-26, -16, 24, 15);
    ctx.fillRect(2, -12, 24, 16); ctx.strokeRect(2, -12, 24, 16);
    ctx.fillRect(-16, 3, 28, 14); ctx.strokeRect(-16, 3, 28, 14);
    ctx.strokeStyle = 'rgba(176,132,38,0.55)'; ctx.lineWidth = 1;
    for (let y = -12; y <= 14; y += 4) { ctx.beginPath(); ctx.moveTo(-24, y); ctx.lineTo(24, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(14, 20, 28, 0.34)'; ctx.beginPath(); ctx.arc(3, 2, 6.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#f2e4c6'; ctx.strokeStyle = '#634424'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, -1, 6, 0, TAU); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#b84b30'; ctx.beginPath(); ctx.arc(0, -1, 2.5, 0, TAU); ctx.fill();
    ctx.save(); ctx.translate(0, -1); ctx.rotate(time * 1.1);
    ctx.strokeStyle = '#634220'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(-11, 0); ctx.lineTo(11, 0); ctx.moveTo(0, -11); ctx.lineTo(0, 11); ctx.stroke();
    ctx.restore();
  } else if (lm.type === 'plantation') {
    // Lush sunlit terraced spice/tea rows + painted terracotta drying house
    ctx.rotate(lm.ang);
    ctx.fillStyle = '#5c9142'; ctx.strokeStyle = '#335e28'; ctx.lineWidth = 1;
    ctx.fillRect(-24, -15, 48, 30); ctx.strokeRect(-24, -15, 48, 30);
    ctx.strokeStyle = '#386b2c'; ctx.lineWidth = 2.2;
    for (let y = -11; y <= 11; y += 5) { ctx.beginPath(); ctx.moveTo(-21, y); ctx.lineTo(21, y); ctx.stroke(); }
    ctx.drawImage(houseSprs[0], -12, -12, 24, 24);
  } else if (lm.type === 'lumber') {
    // Warm timber clearing + stacked logs + painted sawmill shed
    ctx.rotate(lm.ang);
    ctx.fillStyle = '#9e7c4c'; ctx.fillRect(-22, -14, 44, 28);
    ctx.fillStyle = '#734824'; ctx.strokeStyle = '#3d2410'; ctx.lineWidth = 1;
    for (let i = 0; i < 4; i++) { ctx.fillRect(-18, -10 + i * 4.5, 16, 3.5); ctx.strokeRect(-18, -10 + i * 4.5, 16, 3.5); }
    ctx.drawImage(houseSprs[2], -2, -14, 26, 26);
  } else if (lm.type === 'salt') {
    // Warm-lit coastal salt evaporation pans
    ctx.rotate(lm.ang);
    const cols = ['#f5f2e6', '#d6eae4', '#f7f4e8', '#dfeee8'];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 2; c++) {
      ctx.fillStyle = cols[r * 2 + c]; ctx.strokeStyle = '#998664'; ctx.lineWidth = 1.4;
      ctx.fillRect(-20 + c * 21, -13 + r * 14, 19, 12);
      ctx.strokeRect(-20 + c * 21, -13 + r * 14, 19, 12);
    }
  } else if (lm.type === 'pearls') {
    // Moored pearl-diver skiffs & floating marker buoys in turquoise shallows
    for (let i = 0; i < 3; i++) {
      const a = lm.ang + i * 2.1, bx = Math.cos(a) * 18, by = Math.sin(a) * 18;
      const bob = Math.sin(time * 2.5 + i * 2) * 1.2;
      ctx.fillStyle = '#f5ecd4'; ctx.strokeStyle = '#5a3d20'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(bx, by + bob, 3.2, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.fillStyle = '#85522c'; ctx.strokeStyle = '#2b190a'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 4, lm.ang, 0, TAU); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function drawCompassRose(cx, cy, r) {
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU - Math.PI / 2;
    const major = i % 2 === 0;
    const len = major ? r : r * 0.68;
    const w = major ? r * 0.19 : r * 0.12;
    ctx.save(); ctx.rotate(a);
    ctx.beginPath(); ctx.moveTo(len, 0); ctx.lineTo(0, -w); ctx.lineTo(0, 0); ctx.closePath();
    ctx.fillStyle = '#3b2614'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(len, 0); ctx.lineTo(0, w); ctx.lineTo(0, 0); ctx.closePath();
    ctx.fillStyle = '#c4a46c'; ctx.fill();
    ctx.strokeStyle = '#3b2614'; ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.moveTo(len, 0); ctx.lineTo(0, -w); ctx.lineTo(0, w); ctx.closePath(); ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath(); ctx.arc(0, 0, r * 0.16, 0, TAU); ctx.fillStyle = '#e8d7b0'; ctx.fill(); ctx.strokeStyle = '#3b2614'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#3b2614'; ctx.font = `bold ${Math.round(r * 0.34)}px Georgia`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('N', 0, -r - r * 0.24);
  ctx.fillText('S', 0, r + r * 0.26);
  ctx.fillText('E', r + r * 0.26, 0);
  ctx.fillText('W', -r - r * 0.28, 0);
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

function drawPeriodMap(x, y, size) {
  if (chartDirty) rebuildChart();
  const sc = size / WORLD;

  ctx.save();
  // Drop shadow & aged parchment base
  ctx.shadowColor = 'rgba(0,0,0,0.65)'; ctx.shadowBlur = 28;
  ctx.drawImage(parchment, x, y, size, size);
  ctx.shadowBlur = 0;

  // Revealed ink coastlines & sea wash
  ctx.drawImage(chartComposed, x, y, size, size);

  // Decorative double-ruled cartographic border with degree ticks
  const pad = 10;
  ctx.strokeStyle = '#4a3219'; ctx.lineWidth = 2.5;
  ctx.strokeRect(x + 2, y + 2, size - 4, size - 4);
  ctx.lineWidth = 1;
  ctx.strokeRect(x + pad, y + pad, size - pad * 2, size - pad * 2);
  const ticks = 16;
  for (let i = 1; i < ticks; i++) {
    const t = i / ticks;
    const tx = x + pad + t * (size - pad * 2), ty = y + pad + t * (size - pad * 2);
    ctx.beginPath();
    ctx.moveTo(tx, y + 2); ctx.lineTo(tx, y + pad);
    ctx.moveTo(tx, y + size - pad); ctx.lineTo(tx, y + size - 2);
    ctx.moveTo(x + 2, ty); ctx.lineTo(x + pad, ty);
    ctx.moveTo(x + size - pad, ty); ctx.lineTo(x + size - 2, ty);
    ctx.stroke();
  }

  // Title cartouche
  ctx.fillStyle = 'rgba(234, 216, 178, 0.88)';
  ctx.strokeStyle = '#5a3d20'; ctx.lineWidth = 1.2;
  const cw = 210, ch = 30;
  ctx.fillRect(x + (size - cw) / 2, y + pad + 8, cw, ch);
  ctx.strokeRect(x + (size - cw) / 2, y + pad + 8, cw, ch);
  ctx.fillStyle = '#3b2614'; ctx.font = 'italic bold 15px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('Chart of the Archipelago', x + size / 2, y + pad + 28);

  // Compass rose in bottom-left corner
  drawCompassRose(x + 62, y + size - 62, 30);

  // Discovered ports only
  ctx.textAlign = 'center';
  for (const p of ports) {
    if (!p.charted) continue;
    const px = x + p.dx * sc, py = y + p.dy * sc;
    if (p.pirate) {
      // Bold crimson X for discovered Pirate Coves
      ctx.strokeStyle = '#9c1c14'; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.moveTo(px - 5, py - 5); ctx.lineTo(px + 5, py + 5); ctx.moveTo(px + 5, py - 5); ctx.lineTo(px - 5, py + 5); ctx.stroke();
      ctx.font = 'italic bold 12px Georgia';
      ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(234, 216, 178, 0.9)'; ctx.fillStyle = '#8c1a12';
      ctx.strokeText(p.name, px, py - 9); ctx.fillText(p.name, px, py - 9);
      ctx.font = '10px Georgia';
      ctx.strokeText('Pirate Cove', px, py + 15); ctx.fillText('Pirate Cove', px, py + 15);
      continue;
    }
    // Sepia harbour ring + dot (scaled by port size)
    ctx.fillStyle = p.visited ? '#8c281c' : '#4a3219';
    ctx.beginPath(); ctx.arc(px, py, 2.8 + p.size * 1.1, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#f2e3c2'; ctx.lineWidth = 1.2; ctx.stroke();

    ctx.font = `italic bold ${11 + p.size}px Georgia`;
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(234, 216, 178, 0.9)'; ctx.fillStyle = '#2d1c0d';
    ctx.strokeText(p.name, px, py - 9); ctx.fillText(p.name, px, py - 9);

    ctx.font = '10px Georgia';
    const prod = p.produces.map(g => GOODS[g].n).join(', ');
    ctx.strokeText(prod, px, py + 15); ctx.fillStyle = '#2d5a27'; ctx.fillText(prod, px, py + 15);
    if (p.visited) {
      const want = 'Wants: ' + p.wants.map(g => GOODS[g].n).join(', ');
      ctx.strokeText(want, px, py + 26); ctx.fillStyle = '#8a2b1c'; ctx.fillText(want, px, py + 26);
    }
  }

  // Player vessel marker + spyglass sighting range rings + storms
  const px = x + player.x * sc, py = y + player.y * sc;
  const sr = spyRanges();
  ctx.save();
  ctx.beginPath(); ctx.rect(x + pad, y + pad, size - pad * 2, size - pad * 2); ctx.clip();
  // Active storms on the chart
  for (const st of storms) {
    const sx = x + st.x * sc, sy = y + st.y * sc, sr_ = st.r * sc;
    const sg = ctx.createRadialGradient(sx, sy, sr_ * 0.1, sx, sy, sr_);
    sg.addColorStop(0, 'rgba(26, 40, 58, 0.34)');
    sg.addColorStop(1, 'rgba(26, 40, 58, 0.08)');
    ctx.fillStyle = sg;
    ctx.beginPath(); ctx.arc(sx, sy, sr_, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(32, 48, 68, 0.62)'; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.arc(sx, sy, sr_, 0, TAU); ctx.stroke();
    ctx.setLineDash([]);
    // Small ink storm swirl in the center
    ctx.strokeStyle = 'rgba(28, 42, 60, 0.78)'; ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let a = 0; a < 9; a += 0.35) {
      const rr = a * 1.1;
      const rx = sx + Math.cos(a + time * 0.4) * rr, ry = sy + Math.sin(a + time * 0.4) * rr;
      if (a === 0) ctx.moveTo(rx, ry); else ctx.lineTo(rx, ry);
    }
    ctx.stroke();
  }
  // Outer ring: island sighting range
  const rIsl = sr.island * sc, rShip = sr.ship * sc;
  ctx.strokeStyle = 'rgba(78, 52, 24, 0.55)'; ctx.lineWidth = 1.25; ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.arc(px, py, rIsl, 0, TAU); ctx.stroke();
  // Inner ring: ship sighting range (base)
  ctx.strokeStyle = 'rgba(30, 86, 128, 0.68)'; ctx.lineWidth = 1.25; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.arc(px, py, rShip, 0, TAU); ctx.stroke();
  ctx.setLineDash([]);
  // Subtle labels on the rings (place top or bottom depending on space)
  const dirY = py - rIsl > y + pad + 44 ? -1 : 1;
  ctx.font = 'italic 10px Georgia'; ctx.textAlign = 'center';
  ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(234, 216, 178, 0.9)';
  const lyIsl = py + dirY * rIsl + (dirY < 0 ? -4 : 11);
  ctx.fillStyle = '#4a3219';
  ctx.strokeText('Spyglass: islands', px, lyIsl); ctx.fillText('Spyglass: islands', px, lyIsl);
  const lyShip = py + dirY * rShip + (dirY < 0 ? -4 : 11);
  ctx.fillStyle = '#1e5680';
  ctx.strokeText('Spyglass: ships', px, lyShip); ctx.fillText('Spyglass: ships', px, lyShip);
  ctx.restore();

  ctx.save();
  ctx.translate(px, py); ctx.rotate(player.a);
  ctx.fillStyle = '#24160a'; ctx.strokeStyle = '#f5e8c8'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(9, 0); ctx.lineTo(-6, -5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 5); ctx.closePath();
  ctx.fill(); ctx.stroke();
  ctx.restore();

  // Footer legend
  ctx.fillStyle = 'rgba(59, 38, 20, 0.8)'; ctx.font = 'italic 11px Georgia'; ctx.textAlign = 'right';
  ctx.fillText('Press M or Esc to fold chart', x + size - pad - 10, y + size - pad - 10);
  ctx.restore();
}

function spyRanges() {
  const screenW = Math.max(1200, W) / ZOOM;
  const visMul = 1 - playerStorm * 0.45;
  return { island: Math.max(1800, screenW * 1.4) * visMul, ship: Math.max(880, screenW * 0.7) * visMul };
}

const SPY_COL = {
  trader: { hull: [122, 82, 46], sail: [242, 224, 184] },
  raider: { hull: [48, 36, 36], sail: [188, 44, 36] },
  warden: { hull: [52, 70, 96], sail: [108, 172, 234] },
};
const mixRGB = (r1, g1, b1, r2, g2, b2, t) =>
  `rgb(${(r1 + (r2 - r1) * t) | 0},${(g1 + (g2 - g1) * t) | 0},${(b1 + (b2 - b1) * t) | 0})`;

function drawSpyglass() {
  const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.43;
  const hy = cy + R * 0.06;
  const FOV = 0.86;
  const sr = spyRanges();
  const islandRange = sr.island;
  const shipRangeBase = sr.ship;

  // Darken outside the glass
  ctx.fillStyle = 'rgba(5, 9, 14, 0.88)';
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.clip();

  // Sky gradient (darkens when approaching and inside a storm)
  const sky = ctx.createLinearGradient(0, cy - R, 0, hy);
  sky.addColorStop(0, mixRGB(90, 142, 184, 14, 20, 30, stormDark * 0.92));
  sky.addColorStop(0.62, mixRGB(158, 195, 220, 26, 36, 48, stormDark * 0.92));
  sky.addColorStop(1, mixRGB(220, 229, 226, 44, 56, 68, stormDark * 0.92));
  ctx.fillStyle = sky;
  ctx.fillRect(cx - R, cy - R, R * 2, hy - (cy - R));

  // Distant storm clouds & rain curtains visible on the horizon
  for (const st of storms) {
    const d = Math.hypot(st.x - player.x, st.y - player.y);
    if (d > 4800 || d < st.r * 0.3) continue;
    const b = Math.atan2(st.y - player.y, st.x - player.x);
    const da = angDiff(spyAngle, b);
    const angR = Math.atan2(st.r, d);
    if (Math.abs(da) > FOV * 0.55 + angR) continue;
    const sx = cx + (da / (FOV * 0.5)) * R;
    const sw = Math.max(40, (angR / (FOV * 0.5)) * R);
    const prox = clamp(1 - d / 4800, 0.15, 0.92);
    // Rain curtain down to horizon
    const rg = ctx.createLinearGradient(0, hy - R * 0.42, 0, hy);
    rg.addColorStop(0, `rgba(28, 38, 50, ${(prox * 0.65).toFixed(2)})`);
    rg.addColorStop(1, `rgba(42, 56, 70, ${(prox * 0.35).toFixed(2)})`);
    ctx.fillStyle = rg;
    ctx.fillRect(sx - sw * 0.85, hy - R * 0.36, sw * 1.7, R * 0.36);
    // Brooding thunderhead cloud bank
    ctx.fillStyle = `rgba(26, 34, 46, ${(prox * 0.82).toFixed(2)})`;
    ctx.beginPath(); ctx.ellipse(sx, hy - R * 0.34, sw, R * 0.16, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(sx - sw * 0.45, hy - R * 0.28, sw * 0.6, R * 0.12, 0, 0, TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(sx + sw * 0.45, hy - R * 0.29, sw * 0.6, R * 0.13, 0, 0, TAU); ctx.fill();
    if (st.flash > 0.1) {
      ctx.fillStyle = `rgba(220, 238, 255, ${(st.flash * prox * 0.6).toFixed(2)})`;
      ctx.beginPath(); ctx.ellipse(sx, hy - R * 0.22, sw * 0.5, R * 0.2, 0, 0, TAU); ctx.fill();
    }
  }

  // Soft clouds anchored in world azimuth so panning moves past them
  ctx.fillStyle = 'rgba(255, 252, 245, 0.42)';
  for (let i = 0; i < 14; i++) {
    const ca = (i / 14) * TAU + h2(i, 91) * 0.35 + time * 0.002;
    const da = angDiff(spyAngle, ca);
    if (Math.abs(da) > FOV * 0.65) continue;
    const sx = cx + (da / (FOV * 0.5)) * R;
    const sy = cy - R * (0.18 + h2(i, 37) * 0.48);
    const cw = 45 + h2(i, 19) * 75, ch = 12 + h2(i, 53) * 14;
    ctx.beginPath(); ctx.ellipse(sx, sy, cw, ch, 0, 0, TAU); ctx.fill();
  }

  // Sea gradient (darkens with storm proximity)
  const sea = ctx.createLinearGradient(0, hy, 0, cy + R);
  sea.addColorStop(0, mixRGB(78, 127, 158, 22, 34, 48, stormDark * 0.88));
  sea.addColorStop(0.18, mixRGB(35, 92, 132, 14, 26, 40, stormDark * 0.88));
  sea.addColorStop(1, mixRGB(16, 52, 82, 7, 15, 24, stormDark * 0.88));
  ctx.fillStyle = sea;
  ctx.fillRect(cx - R, hy, R * 2, cy + R - hy);

  // Subtle horizon wave glints
  ctx.strokeStyle = 'rgba(220, 242, 255, 0.18)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 28; i++) {
    const f = (i + 0.5) / 28;
    const wy = hy + Math.pow(f, 1.8) * (R * 0.88);
    const drift = ((i * 197 - spyAngle * 520 + time * (12 + f * 22)) % (R * 2) + R * 2) % (R * 2);
    const wx = cx - R + drift;
    const wl = 14 + f * 48;
    ctx.beginPath(); ctx.moveTo(wx - wl / 2, wy); ctx.lineTo(wx + wl / 2, wy); ctx.stroke();
  }

  // Raycast actual islands from heightfield hf (back-to-front per column)
  const COLS = 160;
  const colW = (R * 2) / COLS + 1;
  const landDist = new Float32Array(COLS).fill(islandRange + 1);
  const STEPS = 78;
  for (let c = 0; c < COLS; c++) {
    const u = c / (COLS - 1) - 0.5;
    const ang = spyAngle + u * FOV;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const sx = cx - R + (c / COLS) * (R * 2);
    for (let s = STEPS; s >= 1; s--) {
      const t = s / STEPS;
      const d = 90 + t * t * (islandRange - 90);
      const wx = player.x + ca * d, wy = player.y + sa * d;
      if (wx < 0 || wy < 0 || wx >= WORLD || wy >= WORLD) continue;
      const idx = ((wy / RES) | 0) * TW + ((wx / RES) | 0);
      const h = hf[idx];
      if (h > 0.18) {
        if (d < landDist[c]) landDist[c] = d;
        const baseY = hy + R * 0.62 * (170 / (d + 170));
        const elev = (h - 0.18) * 155 * (900 / (d + 520));
        const topY = baseY - Math.max(2, elev);
        let r, g, b;
        if (h < 0.25) { r = 224; g = 202; b = 148; }
        else if (h < 0.52) { r = 92; g = 148; b = 78; }
        else if (h < 0.78) { r = 62; g = 112; b = 66; }
        else { r = 118; g = 116; b = 108; }
        const haze = clamp(Math.pow(d / islandRange, 0.85) * 0.82, 0.04, 0.84);
        ctx.fillStyle = mixRGB(r, g, b, 198, 214, 222, haze);
        ctx.fillRect(sx, topY, colW, baseY - topY + 1);
      }
    }
  }

  // Visible island resource landmarks (mines, windmills/grain, plantations, lumber, salt pans, pearl boats)
  for (const p of ports) {
    for (const lm of p.landmarks) {
      const d = Math.hypot(lm.x - player.x, lm.y - player.y);
      if (d > islandRange * 0.85 || d < 70) continue;
      const b = Math.atan2(lm.y - player.y, lm.x - player.x);
      const da = angDiff(spyAngle, b);
      if (Math.abs(da) > FOV * 0.5) continue;
      const col = clamp(Math.floor(((da / FOV) + 0.5) * COLS), 0, COLS - 1);
      if (d > landDist[col] + 240) continue;
      const sx = cx + (da / (FOV * 0.5)) * R;
      const baseY = hy + R * 0.62 * (170 / (d + 170));
      const elev = Math.max(0, lm.h - 0.18) * 145 * (900 / (d + 520));
      const ly = baseY - elev;
      const sc = clamp(560 / (d + 200), 0.28, 1.8);
      const haze = clamp((d / islandRange) * 0.72, 0.04, 0.74);
      const hz = (r, g, b_) => mixRGB(r, g, b_, 198, 214, 222, haze);
      if (lm.type === 'mine') {
        // Dark mine adit + tall wooden headframe tower
        ctx.fillStyle = hz(44, 40, 38);
        ctx.beginPath(); ctx.arc(sx, ly, 6 * sc, Math.PI, 0); ctx.fill();
        ctx.strokeStyle = hz(108, 72, 36); ctx.lineWidth = Math.max(1.2, 2 * sc);
        ctx.beginPath();
        ctx.moveTo(sx - 6 * sc, ly); ctx.lineTo(sx, ly - 15 * sc); ctx.lineTo(sx + 6 * sc, ly);
        ctx.moveTo(sx - 4 * sc, ly - 8 * sc); ctx.lineTo(sx + 4 * sc, ly - 8 * sc);
        ctx.stroke();
      } else if (lm.type === 'grain') {
        // Golden wheat patch + spinning windmill on the hillside
        ctx.fillStyle = hz(224, 186, 76);
        ctx.fillRect(sx - 18 * sc, ly - 2 * sc, 36 * sc, 4 * sc);
        ctx.fillStyle = hz(240, 226, 196);
        ctx.beginPath(); ctx.moveTo(sx - 4 * sc, ly); ctx.lineTo(sx - 2.5 * sc, ly - 13 * sc); ctx.lineTo(sx + 2.5 * sc, ly - 13 * sc); ctx.lineTo(sx + 4 * sc, ly); ctx.closePath(); ctx.fill();
        ctx.save(); ctx.translate(sx, ly - 11 * sc); ctx.rotate(time * 1.1);
        ctx.strokeStyle = hz(96, 64, 32); ctx.lineWidth = Math.max(1, 1.6 * sc);
        ctx.beginPath(); ctx.moveTo(-9 * sc, 0); ctx.lineTo(9 * sc, 0); ctx.moveTo(0, -9 * sc); ctx.lineTo(0, 9 * sc); ctx.stroke();
        ctx.restore();
      } else if (lm.type === 'plantation') {
        // Ordered terraced green/amber rows + terracotta drying house
        ctx.fillStyle = hz(68, 134, 58);
        ctx.fillRect(sx - 16 * sc, ly - 4 * sc, 32 * sc, 5 * sc);
        ctx.fillStyle = hz(168, 118, 48);
        ctx.fillRect(sx - 14 * sc, ly - 2 * sc, 28 * sc, 2 * sc);
        ctx.fillStyle = hz(236, 222, 192);
        ctx.fillRect(sx - 5 * sc, ly - 9 * sc, 10 * sc, 5 * sc);
        ctx.fillStyle = hz(184, 72, 46);
        ctx.fillRect(sx - 6 * sc, ly - 11.5 * sc, 12 * sc, 3 * sc);
      } else if (lm.type === 'lumber') {
        // Tall pine silhouettes + timber sawmill shed
        ctx.fillStyle = hz(38, 86, 48);
        for (const ox of [-10, -4, 9]) {
          ctx.beginPath(); ctx.moveTo(sx + ox * sc, ly - 14 * sc); ctx.lineTo(sx + (ox - 4) * sc, ly); ctx.lineTo(sx + (ox + 4) * sc, ly); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = hz(156, 108, 60);
        ctx.fillRect(sx - 1 * sc, ly - 7 * sc, 9 * sc, 7 * sc);
        ctx.fillStyle = hz(126, 62, 34);
        ctx.fillRect(sx - 2 * sc, ly - 9.5 * sc, 11 * sc, 3 * sc);
      } else if (lm.type === 'salt') {
        // Bright white/aqua coastal salt pans
        ctx.fillStyle = hz(240, 248, 246);
        ctx.fillRect(sx - 14 * sc, baseY - 3 * sc, 28 * sc, 3.5 * sc);
        ctx.fillStyle = hz(192, 228, 226);
        ctx.fillRect(sx - 10 * sc, baseY - 5 * sc, 20 * sc, 2.2 * sc);
      } else if (lm.type === 'pearls') {
        // Small moored diver skiff & marker buoys offshore
        ctx.fillStyle = hz(122, 76, 38);
        ctx.fillRect(sx - 5 * sc, baseY - 2 * sc, 10 * sc, 2.5 * sc);
        ctx.fillStyle = hz(248, 240, 218);
        ctx.beginPath(); ctx.arc(sx - 10 * sc, baseY, 1.6 * sc, 0, TAU); ctx.arc(sx + 10 * sc, baseY, 1.6 * sc, 0, TAU); ctx.fill();
      }
    }
  }

  // Visible port settlements on islands (clearly shows where on the island the port sits)
  for (const p of ports) {
    const d = Math.hypot(p.x - player.x, p.y - player.y);
    if (d > islandRange * 0.92 || d < 75) continue;
    const b = Math.atan2(p.y - player.y, p.x - player.x);
    const da = angDiff(spyAngle, b);
    if (Math.abs(da) > FOV * 0.5) continue;
    const col = clamp(Math.floor(((da / FOV) + 0.5) * COLS), 0, COLS - 1);
    if (d > landDist[col] + 220) continue;
    const sx = cx + (da / (FOV * 0.5)) * R;
    const baseY = hy + R * 0.62 * (170 / (d + 170));
    const sc = clamp(560 / (d + 200), 0.26, 1.75);
    const haze = clamp((d / islandRange) * 0.72, 0.04, 0.74);
    const hz = (r, g, b_) => mixRGB(r, g, b_, 198, 214, 222, haze);
    // Wooden pier at waterline
    ctx.fillStyle = hz(106, 72, 40);
    ctx.fillRect(sx - 16 * sc, baseY - 1.5 * sc, 32 * sc, 3 * sc);
    // Clustered stucco town houses scaled by port size (or dark timber pirate shacks & Jolly Roger)
    if (p.pirate) {
      for (let i = 0; i < 3; i++) {
        const ox = (i - 1) * 9 * sc, bw = 8 * sc, bh = 5.5 * sc;
        ctx.fillStyle = hz(96, 68, 44); ctx.fillRect(sx + ox - bw / 2, baseY - bh - 1 * sc, bw, bh);
        ctx.fillStyle = hz(52, 42, 38); ctx.fillRect(sx + ox - bw * 0.58, baseY - bh - 3.5 * sc, bw * 1.16, 2.8 * sc);
      }
      // Tall pirate flagpole with black-and-crimson banner
      const fx = sx + 16 * sc;
      ctx.strokeStyle = hz(60, 42, 26); ctx.lineWidth = Math.max(1.2, 1.6 * sc);
      ctx.beginPath(); ctx.moveTo(fx, baseY); ctx.lineTo(fx, baseY - 17 * sc); ctx.stroke();
      ctx.fillStyle = hz(30, 24, 24); ctx.fillRect(fx, baseY - 17 * sc, 9 * sc, 5 * sc);
      ctx.fillStyle = hz(196, 42, 34); ctx.fillRect(fx, baseY - 17 * sc, 9 * sc, 1.4 * sc);
    } else {
      const nB = p.size === 1 ? 2 : p.size === 2 ? 4 : 6;
      for (let i = 0; i < nB; i++) {
        const ox = (i - (nB - 1) / 2) * 8.5 * sc;
        const bw = (7 + (i % 2) * 2.5) * sc, bh = (5.5 + (i % 3) * 1.8) * sc;
        ctx.fillStyle = hz(240, 226, 196);
        ctx.fillRect(sx + ox - bw / 2, baseY - bh - 1 * sc, bw, bh);
        ctx.fillStyle = hz(184, 72, 46);
        ctx.beginPath();
        ctx.moveTo(sx + ox - bw * 0.62, baseY - bh - 1 * sc);
        ctx.lineTo(sx + ox, baseY - bh - 4.5 * sc);
        ctx.lineTo(sx + ox + bw * 0.62, baseY - bh - 1 * sc);
        ctx.closePath(); ctx.fill();
      }
      // Harbour flagpole / watchtower lighthouse + warm beacon
      const twX = sx + (nB * 4.5 + 3) * sc;
      if (p.size >= 2) {
        const th = (p.size === 3 ? 21 : 15) * sc;
        ctx.fillStyle = hz(244, 238, 222);
        ctx.fillRect(twX - 2.2 * sc, baseY - th, 4.4 * sc, th);
        ctx.fillStyle = hz(184, 62, 42);
        ctx.fillRect(twX - 2.6 * sc, baseY - th - 3 * sc, 5.2 * sc, 3 * sc);
        ctx.fillStyle = `rgba(255, 228, 128, ${(0.85 * (1 - haze * 0.7)).toFixed(2)})`;
        ctx.beginPath(); ctx.arc(twX, baseY - th + 1 * sc, 3.2 * sc, 0, TAU); ctx.fill();
      } else {
        ctx.strokeStyle = hz(92, 62, 34); ctx.lineWidth = Math.max(1, 1.4 * sc);
        ctx.beginPath(); ctx.moveTo(twX, baseY); ctx.lineTo(twX, baseY - 12 * sc); ctx.stroke();
        ctx.fillStyle = hz(214, 76, 52);
        ctx.fillRect(twX, baseY - 12 * sc, 5.5 * sc, 3 * sc);
      }
    }
    // Subtle rising chimney smoke wisp so ports stand out cleanly
    ctx.fillStyle = `rgba(245, 245, 245, ${(0.36 * (1 - haze)).toFixed(2)})`;
    const drift = Math.sin(time * 1.4 + p.x) * 2.5 * sc;
    ctx.beginPath();
    ctx.arc(sx + drift, baseY - 14 * sc, 2.5 * sc, 0, TAU);
    ctx.arc(sx + drift * 1.6 + 2 * sc, baseY - 19 * sc, 3.4 * sc, 0, TAU);
    ctx.fill();
  }

  // Ships on the horizon (size & distance dependent, occluded by islands)
  const visibleShips = [];
  for (const s of ships) {
    if (s === player || s.dead) continue;
    const k = KIND[s.kind];
    const maxD = shipRangeBase * (k.len / 21);
    const d = Math.hypot(s.x - player.x, s.y - player.y);
    if (d > maxD || d < 40) continue;
    const b = Math.atan2(s.y - player.y, s.x - player.x);
    const da = angDiff(spyAngle, b);
    if (Math.abs(da) > FOV * 0.54) continue;
    const col = clamp(Math.floor(((da / FOV) + 0.5) * COLS), 0, COLS - 1);
    if (d > landDist[col] + 35) continue;
    visibleShips.push({ s, d, maxD, da, b, k });
  }
  visibleShips.sort((a, b) => b.d - a.d);

  for (const it of visibleShips) {
    const { s, d, maxD, da, b, k } = it;
    const sx = cx + (da / (FOV * 0.5)) * R;
    const sy = hy + R * 0.62 * (170 / (d + 170));
    const sc = (k.len / 21) * clamp(620 / (d + 190), 0.14, 2.3);
    const aspect = 0.42 + 0.58 * Math.abs(Math.sin(angDiff(b, s.a)));
    const haze = clamp(Math.pow(d / maxD, 0.9) * 0.82, 0.05, 0.84);
    const col = SPY_COL[s.kind] || SPY_COL.trader;
    const hullCol = mixRGB(col.hull[0], col.hull[1], col.hull[2], 165, 188, 202, haze);
    const sailCol = mixRGB(col.sail[0], col.sail[1], col.sail[2], 195, 212, 222, haze);

    const hw = 18 * sc * aspect, hh = 5.5 * sc;
    // Hull silhouette
    ctx.fillStyle = hullCol;
    ctx.beginPath();
    ctx.moveTo(sx - hw, sy - hh);
    ctx.lineTo(sx + hw, sy - hh);
    ctx.lineTo(sx + hw * 0.72, sy + 1);
    ctx.lineTo(sx - hw * 0.72, sy + 1);
    ctx.closePath();
    ctx.fill();

    // Masts & sails (wardens have 3 masts, others 2)
    const masts = s.kind === 'warden' ? [-0.52, 0, 0.5] : [-0.34, 0.34];
    const sailFull = 0.35 + 0.65 * Math.max(0.15, s.sailNow);
    ctx.strokeStyle = hullCol;
    ctx.lineWidth = Math.max(1, 1.5 * sc);
    for (let mi = 0; mi < masts.length; mi++) {
      const mx = sx + masts[mi] * hw * 1.1;
      const mh = (mi === 1 && masts.length === 3 ? 25 : 21) * sc;
      ctx.beginPath(); ctx.moveTo(mx, sy - hh); ctx.lineTo(mx, sy - hh - mh); ctx.stroke();
      const sw = (7.5 * sc * aspect) * sailFull;
      const sh = mh * 0.66 * sailFull;
      ctx.fillStyle = sailCol;
      ctx.beginPath();
      ctx.moveTo(mx - sw * 0.5, sy - hh - mh * 0.88);
      ctx.quadraticCurveTo(mx + sw * 0.9, sy - hh - mh * 0.55, mx - sw * 0.4, sy - hh - mh * 0.88 + sh);
      ctx.lineTo(mx - sw * 0.9, sy - hh - mh * 0.88 + sh * 0.92);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Horizon atmospheric sheen & subtle optical reticle
  if (playerStorm > 0.08) {
    ctx.strokeStyle = `rgba(195, 222, 240, ${(playerStorm * 0.48).toFixed(2)})`;
    ctx.lineWidth = 0.85;
    const drops = Math.floor(85 + playerStorm * 185);
    ctx.beginPath();
    for (let i = 0; i < drops; i++) {
      const rx = cx - R + ((h2(i, 11) * R * 2 + time * 310) % (R * 2));
      const ry = cy - R + ((h2(i, 29) * R * 2 + time * 760) % (R * 2));
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 3.5, ry + 8);
    }
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(20, 28, 34, 0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - R * 0.85, hy); ctx.lineTo(cx - R * 0.22, hy);
  ctx.moveTo(cx + R * 0.22, hy); ctx.lineTo(cx + R * 0.85, hy);
  ctx.stroke();

  // Compass bearing tape along the top of the spyglass lens
  const tapeY = cy - R + 34;
  ctx.fillStyle = 'rgba(15, 22, 30, 0.52)';
  ctx.fillRect(cx - R, cy - R, R * 2, 52);
  const CARD = [[0, 'E'], [Math.PI / 4, 'SE'], [Math.PI / 2, 'S'], [3 * Math.PI / 4, 'SW'], [Math.PI, 'W'], [-3 * Math.PI / 4, 'NW'], [-Math.PI / 2, 'N'], [-Math.PI / 4, 'NE']];
  ctx.textAlign = 'center';
  for (const [a, lbl] of CARD) {
    const da = angDiff(spyAngle, a);
    if (Math.abs(da) > FOV * 0.55) continue;
    const tx = cx + (da / (FOV * 0.5)) * R;
    ctx.fillStyle = lbl.length === 1 ? '#ffd76a' : '#e6dcc2';
    ctx.font = lbl.length === 1 ? 'bold 14px Georgia' : '11px Georgia';
    ctx.fillText(lbl, tx, tapeY);
    ctx.strokeStyle = 'rgba(244,234,210,0.45)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(tx, tapeY + 5); ctx.lineTo(tx, tapeY + 13); ctx.stroke();
  }
  // Ship bow heading indicator on the tape (or edge arrow if outside FOV)
  const bowDa = angDiff(spyAngle, player.a);
  ctx.fillStyle = '#7be3ff'; ctx.font = 'bold 11px Georgia';
  if (Math.abs(bowDa) <= FOV * 0.46) {
    const bx = cx + (bowDa / (FOV * 0.5)) * R;
    ctx.textAlign = 'center';
    ctx.fillText('▲ BOW', bx, tapeY + 25);
  } else {
    const side = bowDa < 0 ? -1 : 1;
    ctx.textAlign = side < 0 ? 'left' : 'right';
    ctx.fillText(side < 0 ? '◀ BOW' : 'BOW ▶', cx + side * (R * 0.62), tapeY + 25);
  }
  ctx.textAlign = 'center';
  // Center sighting notch
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath(); ctx.moveTo(cx, tapeY + 14); ctx.lineTo(cx - 5, tapeY + 21); ctx.lineTo(cx + 5, tapeY + 21); ctx.closePath(); ctx.fill();

  // Bearing & relative-to-ship readout at bottom inside lens
  const deg = Math.round((((spyAngle + Math.PI / 2) % TAU + TAU) % TAU) * 180 / Math.PI) % 360;
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const card = dirs[Math.round(deg / 45) % 8];
  const relDeg = Math.round(angDiff(player.a, spyAngle) * 180 / Math.PI);
  const relAbs = Math.abs(relDeg);
  const relTxt = relAbs <= 10 ? 'Dead Ahead' : relAbs >= 170 ? 'Astern' : `${relDeg > 0 ? 'Starboard' : 'Port'} ${relAbs}°`;
  ctx.fillStyle = 'rgba(15, 22, 30, 0.62)';
  ctx.fillRect(cx - 125, cy + R - 46, 250, 26);
  ctx.fillStyle = '#ffd76a'; ctx.font = 'bold 13px Georgia';
  ctx.fillText(`${card} (${String(deg).padStart(3, '0')}°)  ·  ${relTxt}`, cx, cy + R - 28);

  // Subtle glass reflection & inner shadow
  const vig = ctx.createRadialGradient(cx, cy, R * 0.72, cx, cy, R);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(0,0,0,0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.restore();

  // Brass spyglass bezel
  ctx.strokeStyle = '#3a2712'; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.arc(cx, cy, R + 5, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#b98d46'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.arc(cx, cy, R + 4, 0, TAU); ctx.stroke();
  ctx.strokeStyle = '#ebd08a'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(cx, cy, R + 1, 0, TAU); ctx.stroke();

  // Top-down brass orientation dial (shows ship heading + spyglass sight cone)
  const dr = 58;
  const dx = Math.min(W - dr - 24, cx + R + dr + 34);
  const dy = Math.min(H - dr - 24, cy + R - dr + 6);
  ctx.save();
  ctx.translate(dx, dy);
  ctx.fillStyle = 'rgba(16, 24, 34, 0.88)';
  ctx.beginPath(); ctx.arc(0, 0, dr, 0, TAU); ctx.fill();
  // Spyglass sight cone
  ctx.fillStyle = 'rgba(255, 215, 106, 0.28)';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, dr - 4, spyAngle - FOV / 2, spyAngle + FOV / 2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255, 215, 106, 0.85)'; ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(Math.cos(spyAngle - FOV / 2) * (dr - 4), Math.sin(spyAngle - FOV / 2) * (dr - 4));
  ctx.moveTo(0, 0); ctx.lineTo(Math.cos(spyAngle + FOV / 2) * (dr - 4), Math.sin(spyAngle + FOV / 2) * (dr - 4));
  ctx.stroke();
  // Center sightline
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(spyAngle) * (dr - 6), Math.sin(spyAngle) * (dr - 6)); ctx.stroke();
  ctx.setLineDash([]);
  // Ship silhouette in the center rotated to player.a
  ctx.save(); ctx.rotate(player.a);
  ctx.fillStyle = '#d9b98b'; ctx.strokeStyle = '#1c1208'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(15, 0); ctx.quadraticCurveTo(3, -6.5, -13, -4.5); ctx.lineTo(-13, 4.5); ctx.quadraticCurveTo(3, 6.5, 15, 0); ctx.fill(); ctx.stroke();
  // Bright bow pointer
  ctx.fillStyle = '#7be3ff';
  ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(15, -3.5); ctx.lineTo(15, 3.5); ctx.closePath(); ctx.fill();
  ctx.restore();
  // Brass rim + N/E/S/W labels
  ctx.strokeStyle = '#b98d46'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, dr, 0, TAU); ctx.stroke();
  ctx.fillStyle = '#f4ead2'; ctx.font = 'bold 11px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd76a'; ctx.fillText('N', 0, -dr + 10);
  ctx.fillStyle = '#e6dcc2'; ctx.fillText('S', 0, dr - 10); ctx.fillText('E', dr - 10, 0); ctx.fillText('W', -dr + 10, 0);
  ctx.textBaseline = 'alphabetic';
  ctx.restore();

  // Caption below lens
  ctx.fillStyle = '#f4ead2'; ctx.font = '14px Georgia'; ctx.textAlign = 'center';
  ctx.fillText('Spyglass  ·  A / D pan horizon  ·  N lower glass', cx, cy + R + 32);
}

function render() {
  const vx0 = player.x - W / 2 / zoom, vy0 = player.y - H / 2 / zoom, vw = W / zoom, vh = H / zoom;
  if (!oceanImg) { ctx.fillStyle = '#163f5b'; ctx.fillRect(0, 0, W, H); }
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(zoom, zoom); ctx.translate(-player.x, -player.y);

  // Seamless painted watercolor-and-oil ocean tile via direct GPU drawImage quads
  if (oceanImg) {
    const ts = 512;
    const ox = ((Math.cos(windA) * time * 4) % ts + ts) % ts;
    const oy = ((Math.sin(windA) * time * 4) % ts + ts) % ts;
    const xStart = Math.floor((vx0 - ox) / ts) * ts + ox;
    const yStart = Math.floor((vy0 - oy) / ts) * ts + oy;
    for (let ty = yStart; ty < vy0 + vh; ty += ts) {
      for (let tx = xStart; tx < vx0 + vw; tx += ts) {
        ctx.drawImage(oceanImg, tx, ty, ts, ts);
      }
    }
  }

  const vis = (o, m) => o.x > vx0 - m && o.x < vx0 + vw + m && o.y > vy0 - m && o.y < vy0 + vh + m;

  // terrain (4x sharper lazily-baked per-island painterly terrain — zero cost at open sea)
  for (const is of islands) {
    const R = is.r * 1.28;
    if (!vis(is, R + 16)) continue;
    if (!is.terrain) bakeIslandTerrain(is);
    ctx.drawImage(is.terrain.canvas, is.terrain.x, is.terrain.y, is.terrain.size, is.terrain.size);
  }

  // animated ocean waves & storm whitecaps
  drawWaves(vx0, vy0, vw, vh);

  // sea current streaks
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  for (const st of streaks) {
    if (st.pts.length < 4 || isLand(st.x, st.y)) continue;
    const a = Math.sin((st.life / st.max) * Math.PI) * 0.22;
    ctx.strokeStyle = `rgba(205,238,255,${a.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(st.pts[0], st.pts[1]);
    for (let i = 2; i < st.pts.length; i += 2) ctx.lineTo(st.pts[i], st.pts[i + 1]);
    ctx.stroke();
  }

  // island trails, high-res world-space trees/palms/reefs/crags, and resource landmarks
  for (const p of ports) {
    if (!vis(p.island, p.island.r + 160)) continue;
    // Soft organic dusty footpaths connecting port to its inland landmarks
    for (const lm of p.landmarks) {
      if (lm.type === 'pearls') continue;
      const mx = (p.x + lm.x) * 0.5 + Math.sin(lm.ang) * 26;
      const my = (p.y + lm.y) * 0.5 + Math.cos(lm.ang) * 26;
      ctx.strokeStyle = 'rgba(132, 106, 72, 0.32)'; ctx.lineWidth = 5.5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(mx, my, lm.x, lm.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(216, 192, 146, 0.56)'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(mx, my, lm.x, lm.y); ctx.stroke();
    }
  }
  for (const is of islands) {
    if (!vis(is, is.r * 1.3 + 40)) continue;
    if (!is.foliage) bakeIslandFoliage(is);
    ctx.drawImage(is.foliage.canvas, is.foliage.x, is.foliage.y, is.foliage.size, is.foliage.size);
    for (const d of is.reefs) if (vis(d, 30)) drawReef(d);
  }
  for (const p of ports) {
    if (!vis(p.island, p.island.r + 120)) continue;
    for (const lm of p.landmarks) if (vis(lm, 60)) drawLandmark(lm);
  }

  // ports
  ctx.textAlign = 'center';
  for (let i = 0; i < NP; i++) {
    const p = ports[i];
    if (!vis({ x: p.dx, y: p.dy }, 400)) continue;
    ctx.strokeStyle = p.pirate ? 'rgba(220,70,50,0.24)' : 'rgba(255,255,255,0.16)'; ctx.lineWidth = 2; ctx.setLineDash([10, 12]);
    ctx.beginPath(); ctx.arc(p.dx, p.dy, HARBOUR_R, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
    // Finely-proportioned painted cobblestone quay + square-planked timber jetty & T-berth
    const rawLen = Math.hypot(p.dx - p.x, p.dy - p.y) || 1;
    const ux = (p.dx - p.x) / rawLen, uy = (p.dy - p.y) / rawLen;
    const pAng = Math.atan2(uy, ux);
    const jLen = Math.min(rawLen * 0.65, 34 + p.size * 10);
    const jW = p.pirate ? 6.5 : 7 + p.size * 1.1;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(pAng);
    if (!p.pirate) {
      // Warm cobblestone harbour apron hugging the shoreline
      const qW = 14 + p.size * 5;
      ctx.fillStyle = 'rgba(14, 22, 32, 0.28)';
      ctx.beginPath(); ctx.roundRect(-7, -qW + 2, 15, qW * 2, 3); ctx.fill();
      ctx.fillStyle = '#d4c3a1';
      ctx.beginPath(); ctx.roundRect(-9, -qW, 15, qW * 2, 3); ctx.fill();
      // Subtle stone-block paving joints
      ctx.strokeStyle = 'rgba(110, 92, 66, 0.35)'; ctx.lineWidth = 0.8;
      ctx.strokeRect(-8.5, -qW + 0.5, 14, qW * 2 - 1);
      ctx.beginPath();
      for (let y = -qW + 6; y < qW - 3; y += 6) { ctx.moveTo(-8, y); ctx.lineTo(5, y); }
      ctx.moveTo(-2, -qW + 1); ctx.lineTo(-2, qW - 1);
      ctx.stroke();
      // Tiny cargo crates & barrel on quay
      ctx.fillStyle = '#9c6b3b'; ctx.fillRect(-5, -qW + 4, 4.5, 4.5);
      ctx.fillStyle = '#b58048'; ctx.fillRect(-4, -qW + 9.5, 3.8, 3.8);
      ctx.fillStyle = '#734824'; ctx.beginPath(); ctx.arc(-2, qW - 6, 2.3, 0, TAU); ctx.fill();
    }
    // Soft water drop shadow under timber jetty
    ctx.fillStyle = 'rgba(10, 22, 34, 0.32)';
    ctx.fillRect(4, -jW / 2 + 2.5, jLen + 1, jW);
    if (!p.pirate && p.size >= 2) {
      const tHalf = 10 + p.size * 4;
      ctx.fillRect(jLen - 7, -tHalf + 2.5, 8.5, tHalf * 2);
    }
    // Timber deck planks (crisp square ends)
    ctx.fillStyle = p.pirate ? '#694728' : '#966b3e';
    ctx.fillRect(3, -jW / 2, jLen, jW);
    ctx.fillStyle = p.pirate ? '#7c5634' : '#ab7d4c';
    ctx.fillRect(3, -jW / 2, jLen, jW * 0.45);
    // Plank cross-seams
    ctx.strokeStyle = 'rgba(42, 24, 10, 0.42)'; ctx.lineWidth = 0.85;
    ctx.beginPath();
    for (let x = 7; x < jLen; x += 4.2) { ctx.moveTo(x, -jW / 2); ctx.lineTo(x, jW / 2); }
    ctx.stroke();
    // Side stringer rails & mooring bollards
    ctx.strokeStyle = 'rgba(54, 32, 14, 0.55)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(3, -jW / 2); ctx.lineTo(3 + jLen, -jW / 2);
    ctx.moveTo(3, jW / 2); ctx.lineTo(3 + jLen, jW / 2);
    ctx.stroke();
    // T-head berth at end for Town / Major Ports
    if (!p.pirate && p.size >= 2) {
      const tHalf = 10 + p.size * 4;
      ctx.fillStyle = '#966b3e'; ctx.fillRect(jLen - 8, -tHalf, 8, tHalf * 2);
      ctx.fillStyle = '#ab7d4c'; ctx.fillRect(jLen - 8, -tHalf, 4, tHalf * 2);
      ctx.strokeStyle = 'rgba(42, 24, 10, 0.42)'; ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let y = -tHalf + 4; y < tHalf; y += 4.2) { ctx.moveTo(jLen - 8, y); ctx.lineTo(jLen, y); }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(54, 32, 14, 0.55)'; ctx.strokeRect(jLen - 8, -tHalf, 8, tHalf * 2);
      // Corner pilings / bollards on T-head
      ctx.fillStyle = '#3d2410';
      for (const py_ of [-tHalf + 1.5, tHalf - 1.5]) {
        ctx.beginPath(); ctx.arc(jLen - 1.5, py_, 1.5, 0, TAU); ctx.arc(jLen - 6.5, py_, 1.3, 0, TAU); ctx.fill();
      }
    }
    // Mooring pilings along main jetty
    ctx.fillStyle = '#3d2410';
    for (let x = 10; x < jLen - 6; x += 13) {
      ctx.beginPath(); ctx.arc(x, -jW / 2, 1.3, 0, TAU); ctx.arc(x, jW / 2, 1.3, 0, TAU); ctx.fill();
    }
    // Painted moored rowboat bobbing gently beside the jetty
    const bob = Math.sin(time * 2.4 + p.x) * 1.1;
    ctx.save();
    ctx.translate(jLen * 0.56, jW / 2 + 6.5 + bob);
    ctx.fillStyle = 'rgba(10, 22, 34, 0.28)';
    ctx.beginPath(); ctx.ellipse(1.5, 2, 7.5, 3.2, 0, 0, TAU); ctx.fill();
    // Hull with pointed bow & transom stern
    ctx.fillStyle = '#a36e3e'; ctx.strokeStyle = '#3b220e'; ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(7.5, 0); ctx.quadraticCurveTo(2, -3.4, -6.5, -2.5);
    ctx.lineTo(-6.5, 2.5); ctx.quadraticCurveTo(2, 3.4, 7.5, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    // Interior deck & wooden thwarts
    ctx.fillStyle = '#c49460';
    ctx.beginPath(); ctx.ellipse(0, 0, 4.6, 1.8, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = '#5c3818'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-1.5, -2.2); ctx.lineTo(-1.5, 2.2); ctx.moveTo(2, -1.9); ctx.lineTo(2, 1.9); ctx.stroke();
    ctx.restore();
    ctx.restore();

    // Pre-painted terracotta / timber colonial houses with golden-hour shadows
    const hSet = p.pirate ? pirateHouseSprs : houseSprs;
    for (let hi = 0; hi < p.houses.length; hi++) {
      const h = p.houses[hi];
      const spr = hSet[hi % hSet.length];
      const sz = h.s * 1.72;
      ctx.drawImage(spr, p.x + h.x - sz * 0.48, p.y + h.y - sz * 0.48, sz, sz);
    }
    if (p.pirate) {
      const fl = 0.72 + Math.sin(time * 9 + p.x) * 0.28;
      ctx.globalAlpha = fl * 0.85;
      ctx.drawImage(lanternSpr, p.x - 18, p.y - 18, 36, 36);
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#241c1c'; ctx.fillRect(p.x - 1, p.y - 22, 2, 22);
      ctx.fillStyle = '#b3261e'; ctx.fillRect(p.x + 1, p.y - 22, 12, 7);
    } else if (p.size >= 3) {
      // Major port stone lighthouse perched beside the quay (not blocking the pier)
      const lx = p.x - uy * 22 - ux * 4, ly = p.y + ux * 22 - uy * 4;
      const ba = time * 0.7 + i;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(ba);
      ctx.drawImage(beamSpr, 0, -24, 96, 48);
      ctx.restore();
      ctx.fillStyle = 'rgba(14, 20, 30, 0.36)'; ctx.beginPath(); ctx.ellipse(lx + 4, ly + 4.5, 8.5, 7, 0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#efe2c6'; ctx.strokeStyle = '#5a442a'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(lx, ly, 7.2, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#b8422c'; ctx.beginPath(); ctx.arc(lx - 0.5, ly - 0.5, 3.8, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fff2b0'; ctx.beginPath(); ctx.arc(lx - 0.8, ly - 0.8, 1.8, 0, TAU); ctx.fill();
    }
    ctx.font = `bold ${15 + p.size * 1.5}px Georgia`; ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.fillStyle = i === nearPort ? '#ffd76a' : p.pirate ? '#ff8e7a' : '#fff';
    ctx.strokeText(p.name, p.x, p.y - 46 - p.size * 4); ctx.fillText(p.name, p.x, p.y - 46 - p.size * 4);
  }

  // Animated circling seagulls high above visible islands (quiet during heavy storms)
  if (playerStorm < 0.35) {
    ctx.strokeStyle = 'rgba(252, 250, 244, 0.82)'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
    for (const is of islands) {
      if (!vis(is, is.r + 80)) continue;
      for (const g of is.gulls) {
        const ga = g.a + time * g.sp;
        const gx = is.x + Math.cos(ga) * g.r, gy = is.y + Math.sin(ga) * g.r;
        if (!vis({ x: gx, y: gy }, 20)) continue;
        const flap = Math.sin(time * 7 + g.ph) * 2.4;
        ctx.save(); ctx.translate(gx, gy); ctx.rotate(ga + (g.sp > 0 ? Math.PI / 2 : -Math.PI / 2));
        ctx.beginPath(); ctx.moveTo(-4, -flap); ctx.quadraticCurveTo(0, -3, 0, 0); ctx.quadraticCurveTo(0, 3, -4, flap); ctx.stroke();
        ctx.restore();
      }
    }
  }

  // crates
  for (const c of crates) {
    if (!vis(c, 30)) continue;
    const bob = Math.sin(time * 3 + c.x) * 1.5;
    ctx.fillStyle = c.good === -1 ? '#ffd76a' : c.good === -2 ? '#4d555e' : '#a8743a'; ctx.strokeStyle = '#3a2a16'; ctx.lineWidth = 1.5;
    ctx.fillRect(c.x - 6, c.y - 6 + bob, 12, 12); ctx.strokeRect(c.x - 6, c.y - 6 + bob, 12, 12);
  }

  for (const s of ships) if (!s.dead && vis(s, 80)) drawShip(s);

  ctx.fillStyle = '#16181c';
  for (const b of balls) { ctx.beginPath(); ctx.arc(b.x, b.y, 3, 0, TAU); ctx.fill(); }
  for (const p of parts) {
    const t = p.life / p.max;
    ctx.fillStyle = `rgba(${p.col},${t * 0.8})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (1.6 - t), 0, TAU); ctx.fill();
  }

  // Drifting sunlit cloud shadows (sparse, pre-rendered sprite — zero gradient cost)
  {
    const cStep = 820, wx0 = Math.floor(vx0 / cStep) * cStep - cStep, wy0 = Math.floor(vy0 / cStep) * cStep - cStep;
    const dx = (Math.cos(windA) * time * 16) % cStep, dy = (Math.sin(windA) * time * 16) % cStep;
    for (let gy = wy0; gy <= vy0 + vh + cStep; gy += cStep) {
      for (let gx = wx0; gx <= vx0 + vw + cStep; gx += cStep) {
        const ix = Math.round(gx / cStep), iy = Math.round(gy / cStep);
        if (h2(ix + 11, iy + 23) < 0.62) continue;
        const cx_ = gx + dx + (h2(ix, iy) - 0.5) * 260;
        const cy_ = gy + dy + (h2(ix + 7, iy + 13) - 0.5) * 260;
        const cr = 140 + h2(ix * 3, iy * 5) * 140;
        ctx.drawImage(cloudSpr, cx_ - cr * 1.2, cy_ - cr * 0.8, cr * 2.4, cr * 1.6);
      }
    }
  }

  // storm cloud shadows over the sea (pre-rendered sprites — zero gradient cost)
  for (const st of storms) {
    if (!vis(st, st.r + 120)) continue;
    ctx.drawImage(stormSpr, st.x - st.r, st.y - st.r, st.r * 2, st.r * 2);
    for (let k = 0; k < 5; k++) {
      const a = st.phase + k * 1.256 + time * 0.09;
      const cr = st.r * (0.24 + (k % 2) * 0.25);
      const px_ = st.x + Math.cos(a) * cr, py_ = st.y + Math.sin(a) * cr, pr = st.r * 0.42;
      ctx.drawImage(puffSpr, px_ - pr, py_ - pr, pr * 2, pr * 2);
    }
    if (st.flash > 0.15) {
      const fr = st.r * 0.55;
      ctx.globalAlpha = st.flash;
      ctx.drawImage(flashSpr, st.x - fr, st.y - fr, fr * 2, fr * 2);
      ctx.globalAlpha = 1;
    }
    // Dense, fine rain localized strictly inside this storm's area
    const rx0 = Math.max(vx0 - 20, st.x - st.r), rx1 = Math.min(vx0 + vw + 20, st.x + st.r);
    const ry0 = Math.max(vy0 - 20, st.y - st.r), ry1 = Math.min(vy0 + vh + 20, st.y + st.r);
    const rw = rx1 - rx0, rh = ry1 - ry0;
    if (rw > 0 && rh > 0) {
      const dx = Math.cos(windA) * 6, dy = Math.sin(windA) * 6 + 5;
      const r2 = (st.r * 0.96) * (st.r * 0.96);
      const count = Math.min(480, Math.floor((rw * rh) / 2200));
      ctx.strokeStyle = 'rgba(205, 232, 248, 0.42)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const x = rx0 + (((h2(i, 71) * rw + time * dx * 36) % rw) + rw) % rw;
        const y = ry0 + (((h2(i, 83) * rh + time * dy * 36) % rh) + rh) % rh;
        const ox = x - st.x, oy = y - st.y;
        if (ox * ox + oy * oy <= r2) { ctx.moveTo(x, y); ctx.lineTo(x + dx, y + dy); }
      }
      ctx.stroke();
    }
  }
  ctx.restore();

  // screen-space storm gloom (approaching & inside) & lightning flash
  if (stormDark > 0.01 && !spyglass && !showMap) {
    ctx.fillStyle = `rgba(6, 12, 22, ${(stormDark * 0.62).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }
  if (lightningA > 0.01 && !showMap) {
    ctx.fillStyle = `rgba(225, 240, 255, ${(lightningA * 0.48).toFixed(3)})`;
    ctx.fillRect(0, 0, W, H);
  }

  // wind compass
  const cx = W - 60, cy = 60;
  ctx.fillStyle = 'rgba(20,30,40,0.72)'; ctx.beginPath(); ctx.arc(cx, cy, 40, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(244,234,210,0.4)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(windA);
  ctx.fillStyle = '#f4ead2'; ctx.beginPath(); ctx.moveTo(28, 0); ctx.lineTo(8, -9); ctx.lineTo(8, -3); ctx.lineTo(-26, -3); ctx.lineTo(-26, 3); ctx.lineTo(8, 3); ctx.lineTo(8, 9); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#f4ead2'; ctx.font = '12px Georgia'; ctx.textAlign = 'center'; ctx.fillText('Wind', cx, cy + 56);

  // overlays: stylized period chart (M) or 2D horizon spyglass (N)
  if (showMap) {
    ctx.fillStyle = 'rgba(12, 16, 20, 0.78)'; ctx.fillRect(0, 0, W, H);
    const size = Math.min(W, H) - 56;
    drawPeriodMap((W - size) / 2, (H - size) / 2, size);
  } else if (spyglass) {
    drawSpyglass();
  }

  // DOM HUD
  const wanted = notoriety >= 40;
  const shortHanded = player.crew < player.maxCrew * 0.5;
  const sailTxt = anchorT > 0 ? (anchorTarget ? 'dropping anchor…' : 'weighing anchor…')
    : anchored ? 'ANCHORED' : `${['furled', 'half', 'full'][sailLevel]}</b> (${Math.round(Math.abs(player.v))} kn)`;
  const fCls = food < FOOD_CAP * 0.2 ? ' class="warn"' : '';
  const wCls = water < WATER_CAP * 0.2 ? ' class="warn"' : '';
  const aCls = ammo <= 6 ? ' class="warn"' : '';
  const stormTxt = playerStorm > 0.15 ? `<br>Weather: <span class="warn">${playerStorm > 0.65 ? 'HEAVY STORM' : 'SQUALL'}</span>` : '';
  const st = `Gold: <b>${gold}</b><br>Hull: <b>${Math.max(0, Math.ceil(player.hp))} / ${player.maxHp}</b><br>Crew: <b>${player.crew} / ${player.maxCrew}</b>${shortHanded ? ' <span class="warn">LOW</span>' : ''}<br>Food: <b${fCls}>${Math.floor(food)}</b>/${FOOD_CAP} · Water: <b${wCls}>${Math.floor(water)}</b>/${WATER_CAP}<br>Hold: <b>${cargoUsed()} / ${hold}</b><br>Cannons: <b>${player.cannons}</b> · Shot: <b${aCls}>${ammo}</b>/${ballCap()}<br>Sails: <b>${(anchored || anchorT > 0) ? sailTxt + '</b>' : sailTxt}<br>Notoriety: <b>${Math.round(notoriety)}</b>${wanted ? ' <span class="warn">WANTED</span>' : ''}${stormTxt}`;
  if (st !== lastStats) { statsEl.innerHTML = st; lastStats = st; }
  const hint = nearPort >= 0 && docked < 0
    ? (!ports[nearPort].pirate && wanted ? `WANTED — ${ports[nearPort].name} refuses docking (find a Pirate Cove)` : `Press F to dock at ${ports[nearPort].name}`)
    : '';
  if (hintEl.textContent !== hint) { hintEl.textContent = hint; hintEl.style.display = hint ? 'block' : 'none'; }
}

// ---------- main loop ----------
const fpsEl = $('fps');
let lastT = performance.now(), fpsFrames = 0, fpsAcc = 0;
function frame(now) {
  const rawDt = (now - lastT) / 1000;
  const dt = Math.min(0.05, rawDt);
  lastT = now;
  fpsFrames++;
  fpsAcc += rawDt;
  if (fpsAcc >= 0.25) {
    const fps = Math.round(fpsFrames / fpsAcc);
    fpsEl.textContent = `${fps} FPS`;
    fpsEl.className = fps < 30 ? 'hud low' : fps < 50 ? 'hud med' : 'hud';
    fpsFrames = 0; fpsAcc = 0;
  }
  update(dt);
  if (docked < 0) render(); // the port panel is opaque and covers the whole canvas
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// debugging handle
window.__game = { ships, ports, player, get gold() { return gold; }, set gold(v) { gold = v; } };
})();
