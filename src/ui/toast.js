import { $ } from '../util.js';
import { state } from '../state.js';

export const toastEl = $('toast');
export function toast(msg) { toastEl.textContent = msg; toastEl.style.opacity = 1; state.toastT = 3.5; }
