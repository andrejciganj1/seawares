import { $ } from './util.js';
import { ships, state, player } from './state.js';
import { ports } from './world/ports.js';
import { render } from './render/scene.js';
import { newWorld } from './sim/ships.js';
import { update } from './sim/update.js';
import { updateHud } from './ui/hud.js';
import { openPanel } from './ui/port.js';
import { toast } from './ui/toast.js';
import { restore, initSaves } from './save.js';
import { savedGame } from './session.js';

const fpsEl = $('fps');
let lastT = performance.now(), fpsFrames = 0, fpsAcc = 0;
function frame(now) {
  const rawDt = (now - lastT) / 1000;
  const dt = Math.min(0.05, rawDt);
  lastT = now;
  fpsFrames++;
  fpsAcc += rawDt;
  if (fpsAcc >= 0.25) {
    const fps = Math.round(fpsFrames / fpsAcc);
    fpsEl.textContent = `${fps} FPS`;
    fpsEl.className = fps < 30 ? 'hud low' : fps < 50 ? 'hud med' : 'hud';
    fpsFrames = 0; fpsAcc = 0;
  }
  update(dt);
  if (state.docked < 0) { render(); updateHud(); } // the port panel is opaque and covers everything
  requestAnimationFrame(frame);
}
newWorld();
if (savedGame && restore(savedGame)) {
  if (state.docked >= 0) openPanel(state.docked);
  toast('Voyage resumed.');
}
initSaves();
requestAnimationFrame(frame);

// debugging handle
window.__game = { ships, ports, player, get gold() { return state.gold; }, set gold(v) { state.gold = v; } };
