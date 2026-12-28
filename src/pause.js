import { state } from './state.js';
import { audio } from './audio.js';
import { $ } from './util.js';

const banner = $('paused'), btn = $('pause');

const usual = banner.textContent;
/** `news` replaces the usual words on the banner until the voyage goes on. */
export function setPaused(on, news = usual) {
  if (state.docked >= 0) on = false; // time keeps passing in port
  state.paused = on;
  banner.style.display = on ? 'block' : 'none';
  banner.textContent = news;
  btn.textContent = on ? 'Resume' : 'Pause';
  if (on) audio.updateAmbient(0, true, 0); // calm the wake and storm noise; update() restores it
}
const toggle = () => { setPaused(!state.paused); btn.blur(); banner.blur(); };
btn.addEventListener('click', toggle);
banner.addEventListener('click', toggle);
