import { $ } from '../util.js';
import { state } from '../state.js';

const toastEl = $('toast');
export function toast(msg) { toastEl.textContent = msg; toastEl.style.opacity = 1; state.toastT = 3.5; }
export function updateToast(dt) {
  if (state.toastT > 0) { state.toastT -= dt; if (state.toastT <= 0) toastEl.style.opacity = 0; }
}
