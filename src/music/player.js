// Plays the tunes in songs.js with a few real notes per instrument from samples.mp3.
//
//   const music = createMusic(audioContext, destinationNode, 'path/to/samples.mp3');
//   await music.load();                  // optional: play() loads the samples if needed
//   music.play('small-beer');            // loops until stopped
//   music.play('small-beer', { loop: false, onend });
//   music.play('fair-wind', { solo: 'fiddle' });   // one musician: 'fiddle', 'pipe' or 'drum'
//   music.play('fair-wind', { volume: 0.5 });      // quieter
//   music.stop();                        // short fade
//
// arrange(song) turns a tune into a list of timed notes for the whole band and
// needs no browser.
import { SONGS } from './songs.js';
import { SAMPLES, CLICK } from './samples.js';

const STEP = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pc = s => STEP[s[0]] + (s[1] === '#' ? 1 : s[1] === 'b' ? -1 : 0);
export const midi = s => 12 * (+s.at(-1) + 1) + pc(s);
const chord = name => {
  const root = (pc(name) + 12) % 12, minor = name.endsWith('m');
  return { root, tones: [root, (root + (minor ? 3 : 4)) % 12, (root + 7) % 12] };
};
// lowest note at or above `low` with this pitch class
const above = (low, c) => low + ((c - low) % 12 + 12) % 12;

export function strain(tune) {
  return tune.split('|').map(bar => bar.trim().split(/\s+/).map(tok => {
    const [note, len] = tok.split('.');
    return { note, len: +(len || 1) };
  }));
}

function dice(seed) {                         // repeatable random numbers
  let a = seed;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// -> { events: [{ t, dur, inst, midi, vel }] in seconds, length: seconds of one pass }
export function arrange(song, solo) {
  if (solo) {                                 // a single musician on deck
    const inst = solo === 'pipe' ? 'recorder' : solo;
    const all = arrange({ ...song, drum: 1, rounds: song.rounds.map(() => [inst === 'drum' ? 'fiddle' : inst]) });
    return { ...all, events: all.events.filter(e => e.inst === inst) };
  }
  const rnd = dice(song.id.length * 97 + song.upm), unit = 60 / song.upm, ev = [];
  const lively = song.style === 'jig';
  let at = 0;                                 // position in units
  const add = (inst, u, len, m, vel, loose = 0.007) => ev.push({
    t: Math.max(0, u * unit + (rnd() - 0.5) * 2 * loose), dur: len * unit, inst, midi: m,
    vel: vel * (0.92 + rnd() * 0.16) });
  const strum = (u, c, vel, up) => {
    const notes = [];
    for (let m = 50; m < 68; m++) if (c.tones.includes(m % 12)) notes.push(m);
    (up ? notes.slice(-3).reverse() : notes).forEach((m, i) => add('cittern', u + i * 0.012 / unit, 3, m, vel, 0.001));
  };

  song.rounds.forEach(([lead, second], r) => {
    [...song.form].forEach(part => {
      const chords = song[part + 'c'].split('|').map(b => b.trim().split(/\s+/).map(chord));
      strain(song[part]).forEach((bar, b) => {
        const cs = chords[b], span = song.bar / cs.length;
        const at_ = u => cs[Math.min(cs.length - 1, Math.floor(u / span))];
        // tune, and a second voice on the chord note at least a third below
        let u = 0;
        for (const { note, len } of bar) {
          if (note !== '-') {
            const m = midi(note), accent = u === 0 ? 1 : u % song.pulse === 0 ? 0.9 : 0.78;
            const oct = lead === 'viol' ? -12 : lead === 'recorder' && song.style !== 'slow' ? 12 : 0;
            if (lively && len >= 2 && u % song.pulse === 0 && rnd() < 0.3) add(lead, at + u - 0.18, 0.2, m + 2 + oct, accent * 0.6, 0);
            add(lead, at + u, len * 0.94, m + oct, accent);
            const answers = second === 'call' ? b % 4 > 1 : !!second;
            if (answers) {
              const who = second === 'call' ? 'recorder' : second;
              let h = m - 3;
              while (!at_(u).tones.includes(h % 12)) h--;
              if (who === 'viol') h -= 12;
              if (len >= 2 || u % song.pulse === 0) add(who, at + u, Math.max(len, 1) * 0.94, h, accent * 0.6);
            }
          }
          u += len;
        }
        // the band
        const bass = (u, len, fifth) => add('bass', at + u, len, above(40, at_(u).root) + (fifth ? (above(40, at_(u).root) > 45 ? -5 : 7) : 0), 0.9);
        if (song.style === 'jig') {
          for (let p = 0; p < song.bar; p += song.pulse) {
            bass(p, song.pulse, cs.length === 1 && p > 0 && (p / song.pulse) % 2 === 1);
            strum(at + p, at_(p), p ? 0.42 : 0.55);
            strum(at + p + song.pulse - 1, at_(p), 0.3, true);
          }
        } else if (song.style === 'march') {
          bass(0, 4); bass(4, 4, true);
          for (const p of [0, 2, 4, 6]) strum(at + p, at_(p), p % 4 ? 0.38 : 0.52);
        } else if (song.style === 'sway') {
          bass(0, song.bar);
          strum(at + 2, at_(2), 0.38); strum(at + 4, at_(4), 0.32, true);
        } else if (song.style === 'ground') {
          bass(0, song.bar);
          for (const [p, v] of [[0, 0.4], [2, 0.6], [5, 0.36]]) strum(at + p, at_(p), v, p === 5);
        } else {                              // slow: broken chords
          bass(0, song.bar);
          const c = at_(0), low = above(50, c.root), arp = [low, above(low + 1, c.tones[2]), low + 12, above(low + 12, c.tones[1])];
          for (let p = 0; p < song.bar; p++) add('cittern', at + p, 4, arp[[0, 1, 2, 3, 2, 1, 2, 1][p]], p ? 0.36 : 0.5);
        }
        if (song.drone) for (const d of [0, 7]) add('drone', at, song.bar, above(50, pc(song.drone)) + d, 0.5, 0);
        if (song.drum) for (let p = 0; p < song.bar; p += song.pulse) {
          add('drum', at + p, 1, 41, p ? 0.55 : 0.95);
          if (song.style !== 'sway' && (r > 0 || part === 'B')) add('drum', at + p + song.pulse - 1, 1, 64, 0.3);
        }
        at += song.bar;
      });
    });
  });
  ev.sort((a, b) => a.t - b.t);
  return { events: ev, length: at * unit };
}

const VOLUME = 0.8;
// where each player sits, from -1 (left) to 1 (right)
const PAN = { fiddle: -0.3, recorder: 0.35, viol: 0.2, guitar: -0.15, cittern: 0.5, bass: 0, drone: -0.45, drum: 0.05 };
// seconds a note takes to die away once it is let go
const RELEASE = { fiddle: 0.14, recorder: 0.1, viol: 0.18, guitar: 0.3, cittern: 0.35, bass: 0.2, drone: 0.2, drum: 0.5 };

export function createMusic(ac, dest, url = new URL('./samples.mp3', import.meta.url)) {
  let loading = null, sound = null, shift = 0, room = null, now = null;

  function load() {
    return loading ??= (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`samples: ${res.status}`);
      const buf = await ac.decodeAudioData(await res.arrayBuffer());
      // the click tells how much delay this browser's MP3 decoder added
      const x = buf.getChannelData(0), n = Math.floor(0.3 * buf.sampleRate);
      let at = 0;
      for (let i = 1; i < n; i++) if (Math.abs(x[i]) > Math.abs(x[at])) at = i;
      shift = at / buf.sampleRate - CLICK;
      const sr = ac.sampleRate, rnd = dice(5), len = Math.floor(sr * 1.3);
      room = ac.createBuffer(2, len, sr);     // a small wooden room
      for (let c = 0; c < 2; c++) {
        const d = room.getChannelData(c);
        let lp = 0;
        for (let i = Math.floor(sr * 0.012); i < len; i++) { lp += ((rnd() * 2 - 1) - lp) * 0.3; d[i] = lp * Math.exp(-i / sr / 0.26); }
      }
      sound = buf;
    })().catch(e => { loading = null; throw e; });
  }

  function bus() {
    const out = ac.createGain(), dry = ac.createGain(), wet = ac.createConvolver(), wetGain = ac.createGain(), pans = {};
    out.gain.value = VOLUME; wet.buffer = room; wetGain.gain.value = 0.3;
    dry.connect(out); dry.connect(wet); wet.connect(wetGain); wetGain.connect(out); out.connect(dest);
    for (const k in PAN) {
      const p = pans[k] = ac.createStereoPanner();
      p.pan.value = PAN[k]; p.connect(dry);
    }
    return { out, pans };
  }

  function voice({ inst, midi: m, vel, dur }, t, to) {
    const list = SAMPLES[inst === 'drone' ? 'fiddle' : inst];
    const [note, start, len] = list.reduce((a, b) => Math.abs(b[0] - m) < Math.abs(a[0] - m) ? b : a);
    const s = ac.createBufferSource(), g = ac.createGain(), rate = 2 ** ((m - note) / 12);
    const hold = Math.min(inst === 'drum' ? 0.25 : dur, len / rate - RELEASE[inst]), end = t + hold + RELEASE[inst];
    const v = (0.35 + 0.65 * Math.min(vel, 1.2)) ** 2 * (inst === 'drone' ? 0.09 : 1);
    s.buffer = sound; s.playbackRate.value = rate;
    g.gain.setValueAtTime(v, t); g.gain.setValueAtTime(v, t + hold); g.gain.linearRampToValueAtTime(0, end);
    s.connect(g); g.connect(to);
    s.start(t, start + shift); s.stop(end);
  }

  // Schedule a whole pass at once: for rendering to a file with OfflineAudioContext,
  // after load().
  function schedule(id, at = 0) {
    const a = arrange(SONGS.find(s => s.id === id)), b = bus();
    a.events.forEach(e => voice(e, at + e.t, b.pans[e.inst]));
    return a.length;
  }

  function stop(fade) { asked++; halt(fade); }

  function halt(fade = 0.5) {
    if (!now) return;
    const { out, timer } = now, t = ac.currentTime;
    clearInterval(timer);
    out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + fade);
    setTimeout(() => out.disconnect(), fade * 1000 + 200);
    now = null;
  }

  let asked = 0;
  async function play(id, { loop = true, onend, solo, volume = 1 } = {}) {
    const mine = ++asked;
    halt(0.3);
    await load();
    if (mine !== asked) return;               // something else was asked for meanwhile
    const song = SONGS.find(s => s.id === id);
    if (!song) return;
    const a = arrange(song, solo), b = bus(), me = { id, out: b.out, start: ac.currentTime + 0.15, length: a.length };
    b.out.gain.value = VOLUME * volume;
    let i = 0, pass = 0;
    const fill = () => {
      // 1.5 s ahead, because browsers slow timers down in background tabs
      while (now === me) {
        if (i === a.events.length) {
          if (!loop) { if (ac.currentTime > me.start + a.length + 1) { stop(0.1); onend?.(); } return; }
          i = 0; pass++;
        }
        const e = a.events[i], t = me.start + pass * a.length + e.t;
        if (t > ac.currentTime + 1.5) return;
        if (t > ac.currentTime - 0.05) voice(e, Math.max(t, ac.currentTime), b.pans[e.inst]);
        i++;
      }
    };
    now = me;
    me.timer = setInterval(fill, 200);
    fill();
  }

  return { load, play, stop, schedule, get playing() { return now && now.id; },
    get position() { return now ? Math.max(0, ac.currentTime - now.start) % now.length : 0; } };
}
