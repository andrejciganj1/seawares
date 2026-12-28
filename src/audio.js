import { $, clamp } from './util.js';
import { player } from './state.js';

export const audio = (() => {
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
