import { state } from './state.js';
import { audio } from './audio.js';
import { $ } from './util.js';

const banner = $('paused'), btn = $('pause');

export function setPaused(on) {
  if (state.docked >= 0) on = false; // time keeps passing in port
  state.paused = on;
  banner.style.display = on ? 'block' : 'none';
  btn.textContent = on ? 'Resume' : 'Pause';
  if (on) audio.updateAmbient(0, true, 0); // calm the wake and storm noise; update() restores it
}
const toggle = () => { setPaused(!state.paused); btn.blur(); banner.blur(); };
btn.addEventListener('click', toggle);
banner.addEventListener('click', toggle);
