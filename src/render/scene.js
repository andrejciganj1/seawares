import { state } from '../state.js';
import { ctx, W, H } from './canvas.js';
import { drawSpyglass } from './spyglass.js';
import { view3d } from './view3d.js';

export function render() {
  if (state.showMap) return view3d.chart(); // the chart and spyglass fill the view, so there is no need to draw the sea behind them
  if (state.spyglass) { ctx.fillStyle = '#12242e'; ctx.fillRect(0, 0, W, H); drawSpyglass(); return; }
  view3d.sea();
}
