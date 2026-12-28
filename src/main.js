import { $ } from './util.js';
import { ships, state, player } from './state.js';
import { ports } from './world/ports.js';
import { render } from './render/scene.js';
import { newWorld } from './sim/ships.js';
import { update } from './sim/update.js';
import { updateHud } from './ui/hud.js';
import { openPanel, animatePort } from './ui/port.js';
import { toast, updateToast } from './ui/toast.js';
import { rememberPositions, drawBetweenSteps } from './render/interpolate.js';
import { setPaused } from './pause.js';
import { restore, initSaves } from './save.js';
import { savedGame } from './session.js';
import { view3d, wants3d, show3d } from './render/view3d.js';

const fpsEl = $('fps');
const STEP = 1 / 60;        // simulation step in seconds, whatever the display's refresh rate
const MAX_CATCH_UP = 0.25; // after a stall, drop time beyond this instead of fast-forwarding
let lastT = performance.now(), fpsFrames = 0, fpsAcc = 0, pending = 0;
function frame(now) {
  const rawDt = Math.max(0, now - lastT) / 1000; // the first frame can be stamped before this script ran
  lastT = now;
  fpsFrames++;
  fpsAcc += rawDt;
  if (fpsAcc >= 0.25) {
    const fps = Math.round(fpsFrames / fpsAcc);
    fpsEl.textContent = `${fps} FPS`;
    fpsEl.className = fps < 30 ? 'hud low' : fps < 50 ? 'hud med' : 'hud';
    fpsFrames = 0; fpsAcc = 0;
  }
  pending += Math.min(MAX_CATCH_UP, rawDt);
  for (; pending >= STEP; pending -= STEP) {
    if (state.paused) continue;
    rememberPositions();
    update(STEP);
  }
  updateToast(rawDt);
  if (state.docked < 0) { drawBetweenSteps(state.paused ? 1 : pending / STEP, STEP, render); updateHud(); } else animatePort(); // the port panel is opaque and covers everything
  requestAnimationFrame(frame);
}
newWorld();
if (savedGame && restore(savedGame)) {
  if (state.docked >= 0) openPanel(state.docked);
  else setPaused(true); // give the player a moment before the voyage continues
  toast('Voyage resumed.');
}
initSaves();
const viewBtn = $('view3d'), labelView = on => { viewBtn.textContent = on ? 'View: 3D' : 'View: 2D'; $('help3d').hidden = !on; };
async function switchView(on) {
  viewBtn.textContent = 'Loading…';
  const now = await show3d(on);
  labelView(now);
  if (on && !now) toast('This browser cannot show the 3D view.');
}
viewBtn.addEventListener('click', () => { viewBtn.blur(); switchView(!view3d.on); });
if (wants3d()) switchView(true);
requestAnimationFrame(frame);

// debugging handle
window.__game = { ships, ports, player, get gold() { return state.gold; }, set gold(v) { state.gold = v; } };
