// Which tune plays where: every tavern has its own set, and a musician aboard plays at sea.
import { audio } from '../audio.js';
import { state } from '../state.js';
import { ports, lawfulPorts, piratePorts } from '../world/ports.js';
import { deckMusic } from '../sim/morale.js';
import { SONGS } from './songs.js';

const REST = 25;           // seconds of quiet between tunes at sea, so that music stays a treat
const at = place => SONGS.filter(s => s.place === place).map(s => s.id);
const AT_SEA = at('sea');

/** Every way to pick `n` of `ids`, in every order. */
const picks = (ids, n) => n === 0 ? [[]] : ids.flatMap(id => picks(ids.filter(x => x !== id), n - 1).map(r => [id, ...r]));
const TAVERN_SETS = picks(at('tavern'), 3), COVE_SETS = picks(at('cove'), 2);

/** The tunes the band at port `pi` knows. The strides keep neighbouring ports from sharing a first tune. */
export function tavernSet(pi) {
  return ports[pi].pirate
    ? COVE_SETS[piratePorts.indexOf(pi) * 5 % COVE_SETS.length]
    : TAVERN_SETS[lawfulPorts.indexOf(pi) * 7 % TAVERN_SETS.length];
}

const turn = new Map();    // port -> how many tunes its band has moved on
export const tavernTune = pi => {
  const set = tavernSet(pi);
  return SONGS.find(s => s.id === set[(turn.get(pi) ?? 0) % set.length]);
};
export function playTavern(pi, next = false) {
  if (next) turn.set(pi, (turn.get(pi) ?? 0) + 1);
  playing = null;
  audio.playTune(tavernTune(pi).id).catch(() => {}); // a tavern without music is still a tavern
}
/** What is heard in the tavern at port `pi`, and how far into it we are. Without sound the band plays on by the clock `t`. */
export const nowPlaying = (pi, t) => audio.tuneNow() ?? { id: tavernTune(pi).id, at: t };
export const stopTavern = () => audio.stopTune();

let playing = null;        // the instrument heard on deck, or null
let tune = 0, quietUntil = 0;
/** Called every frame: starts and stops the musician on deck. */
export function updateDeckMusic() {
  const want = deckMusic();
  if (playing && want !== playing) { playing = null; audio.stopTune(); }
  if (!want || playing || state.time < quietUntil || !audio.running()) return;
  playing = want;
  const over = () => {
    if (playing !== want) return;
    playing = null; tune++; quietUntil = state.time + REST;
  };
  audio.playTune(AT_SEA[tune % AT_SEA.length], { solo: want, volume: 0.55, loop: false, onend: over }).catch(over);
}
