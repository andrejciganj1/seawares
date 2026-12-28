import { ZOOM } from '../config.js';
import { $ } from '../util.js';

export const zoom = ZOOM;

export const canvas = $('c'), ctx = canvas.getContext('2d', { alpha: false });
export let W = 0, H = 0;
function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  W = innerWidth; H = innerHeight;
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
addEventListener('resize', resize);
 resize();
