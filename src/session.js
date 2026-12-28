// Decides, before the world is generated, which seed to use and which save (if any) to resume.
// - Every world has its own autosave, so opening a ?seed= link never overwrites another voyage.
// - There is one manual save slot. "Load" sets a one-shot flag and reloads the page into it.
export const SAVE_VERSION = 1; // bump whenever world generation or the save format changes
export const MANUAL_KEY = 'tw_save', LAST_KEY = 'tw_last_seed', BOOT_KEY = 'tw_boot';
export const autoKey = seed => `tw_auto_${seed}`;

export function readSave(key) {
  try {
    const d = JSON.parse(localStorage.getItem(key));
    return d && d.v === SAVE_VERSION && Number.isInteger(d.seed) ? d : null;
  } catch { return null; }
}
function takeManualBoot() {
  try {
    const wanted = sessionStorage.getItem(BOOT_KEY) === 'manual';
    sessionStorage.removeItem(BOOT_KEY);
    return wanted ? readSave(MANUAL_KEY) : null;
  } catch { return null; }
}
function lastSeed() {
  try { return parseInt(localStorage.getItem(LAST_KEY), 10); } catch { return 0; }
}

const manual = takeManualBoot();
const urlSeed = parseInt(new URLSearchParams(location.search).get('seed'), 10);
export const SEED = (manual?.seed || urlSeed || lastSeed() || Math.floor(Math.random() * 1e9)) >>> 0;
export const savedGame = manual ?? readSave(autoKey(SEED));
