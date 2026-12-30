import { state } from '../state.js';
import { ctx, W, H } from './canvas.js';
import { drawSpyglass } from './spyglass.js';
import { view3d } from './view3d.js';

const CHART_MS = 1000 / 31;
let charted = -1e9, size = '';
export function render() {
  if (state.showMap) { // the chart and spyglass fill the view, so there is no need to draw the sea behind them
    // Little moves on the chart, so it is not drawn every frame. What was drawn stays, unless the window changes size
    const now = performance.now();
    if (now - charted >= CHART_MS || size !== `${W}x${H}`) { charted = now; size = `${W}x${H}`; view3d.chart(); }
    return;
  }
  charted = -1e9;
  if (state.spyglass) { ctx.fillStyle = '#12242e'; ctx.fillRect(0, 0, W, H); drawSpyglass(); return; }
  view3d.sea();
}
