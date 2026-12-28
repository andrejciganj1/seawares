import { h2 } from '../random.js';
import { state } from '../state.js';
import { ctx, W, H } from './canvas.js';
import { drawPeriodMap } from './chart.js';
import { drawSpyglass } from './spyglass.js';
import { view3d } from './view3d.js';

let table = null;
function drawChartTable() {
  if (table?.width !== Math.ceil(W) || table?.height !== Math.ceil(H)) {
    table = document.createElement('canvas'); table.width = Math.ceil(W); table.height = Math.ceil(H);
    const g = table.getContext('2d');
    for (let y = 0, i = 0; y < H; y += 74, i++) { // oak planks of the captain's table
      const k = h2(i, 5) * 12;
      g.fillStyle = `rgb(${62 + k},${42 + k * 0.8},${27 + k * 0.6})`; g.fillRect(0, y, W, 74);
      for (let j = 0; j < 16; j++) { g.strokeStyle = `rgba(26,16,9,${0.1 + h2(i, j) * 0.14})`; g.beginPath(); const yy = y + 4 + h2(j, i + 40) * 66; g.moveTo(0, yy); g.bezierCurveTo(W * 0.3, yy + 5, W * 0.6, yy - 6, W, yy + 2); g.stroke(); }
      g.fillStyle = 'rgba(14,8,4,0.65)'; g.fillRect(0, y, W, 2);
    }
  }
  ctx.drawImage(table, 0, 0, W, H);
  const size = Math.min(W, H) - 40;
  drawPeriodMap((W - size) / 2, (H - size) / 2, size);
}

export function render() {
  if (state.showMap) return drawChartTable(); // the chart and spyglass fill the view, so there is no need to draw the sea behind them
  if (state.spyglass) { ctx.fillStyle = '#12242e'; ctx.fillRect(0, 0, W, H); drawSpyglass(); return; }
  view3d.sea();
}
