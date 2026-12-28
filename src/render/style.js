// The game's one visual style: ink outlines over warm watercolour, lit by late sun from the north-west.
// Every view (sea, chart, spyglass, harbour) takes its colours from here.
import { clamp } from '../util.js';

export const INK = [54, 34, 20];
export const HAZE = [226, 218, 196];
export const PARCHMENT = '#ead8b2';
export const WALLS = [[242, 226, 196], [236, 212, 172], [247, 236, 212], [226, 200, 166]];
export const ROOFS = [[206, 98, 62], [188, 80, 52], [204, 132, 70], [166, 92, 70]];
export const THATCH = [196, 160, 98], SLATE = [112, 118, 128], STONE = [206, 194, 170], TIMBER = [142, 98, 58], DARK = [64, 46, 36];
export const COVE_WALLS = [[122, 94, 66], [106, 82, 60]], COVE_ROOFS = [[92, 68, 50], [108, 62, 46]];
export const FLAG = [196, 58, 42];

export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const rgb = (c, alpha = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${alpha})`;
export const LIGHT = [-0.62, -0.28, 0.73];
/** Sunlit sides turn warmer, shaded sides cooler, as in the port paintings. */
export function lit(c, n) {
  const d = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2], k = 0.77 + 0.31 * Math.max(0, d);
  return [c[0] * k + Math.max(0, d) * 10, c[1] * k, c[2] * (k + 0.05)];
}

const LAND = [[0.18, [226, 200, 146]], [0.215, [238, 216, 162]], [0.25, [196, 192, 118]], [0.33, [146, 168, 88]],
  [0.5, [96, 136, 76]], [0.66, [110, 130, 86]], [0.8, [166, 150, 122]], [1, [212, 196, 166]]];
/** Colour of the ground at a height (0.18 is the waterline). */
export function ground(h) {
  if (h <= LAND[0][0]) return LAND[0][1];
  for (let i = 1; i < LAND.length; i++) if (h < LAND[i][0]) return mix(LAND[i - 1][1], LAND[i][1], (h - LAND[i - 1][0]) / (LAND[i][0] - LAND[i - 1][0]));
  return LAND[LAND.length - 1][1];
}
export const DEEP = [38, 108, 130];
const SHALLOW = [112, 190, 178];
export const water = h => mix(DEEP, SHALLOW, Math.pow(clamp((h + 0.26) / 0.44, 0, 1), 1.3));
