import { state, player, keys } from './state.js';
import { isShallow } from './world/terrain.js';
import { ports, inHarbour } from './world/ports.js';
import { audio } from './audio.js';
import { stopTavern } from './music/index.js';
import { setPaused } from './pause.js';
import { fire } from './sim/combat.js';
import { crewFactor } from './sim/ships.js';
import { fitHands } from './sim/morale.js';
import { renderPortPanel, openPanel, closePanel } from './ui/port.js';
import { toast } from './ui/toast.js';

addEventListener('pointerdown', () => audio.init(), { passive: true });
addEventListener('keydown', e => {
  audio.init();
  const k = e.key.toLowerCase();
  if (k === ' ' && state.docked < 0) e.preventDefault(); // in port, Space activates the focused button
  if (e.repeat) return;
  keys[k] = true;
  if (k === 'v') { audio.toggleMute(); return; }
  if (state.docked >= 0) {
    if (k === 'f') { closePanel(); return; }
    if (k === 'escape') {
      if (state.portTab !== 'overview') { state.portTab = 'overview'; stopTavern(); renderPortPanel(); }
      else closePanel();
      return;
    }
    return;
  }
  if (k === 'p') { setPaused(!state.paused); return; }
  if (state.paused && k !== 'm' && k !== 'escape') return;
  if (k === 'escape') {
    if (state.spyglass) { state.spyglass = false; audio.spyglass(false); }
    if (state.showMap) state.showMap = false;
    return;
  }
  if (k === 'n' && !player.dead) {
    state.spyglass = !state.spyglass;
    if (state.spyglass) { state.spyAngle = player.a; state.showMap = false; }
    audio.spyglass(state.spyglass);
    return;
  }
  if (k === 'm') {
    state.showMap = !state.showMap;
    if (state.showMap && state.spyglass) state.spyglass = false;
    audio.chart();
    return;
  }
  if (k === 'w' || k === 'arrowup') {
    if (state.anchorT > 0) return;
    if (state.anchored) {
      state.anchorTarget = false; state.anchorT = 1.15 / crewFactor(player);
      toast(fitHands(player) < player.maxCrew * 0.5 ? 'Weighing anchor (short-handed)…' : 'Weighing anchor…');
      audio.anchor(false);
      return;
    }
    const prev = state.sailLevel; state.sailLevel = Math.min(2, state.sailLevel + 1); if (state.sailLevel !== prev) audio.sail(state.sailLevel, true);
  }
  if (k === 's' || k === 'arrowdown') {
    if (state.anchorT > 0 || state.anchored) return;
    if (state.sailLevel === 0) {
      if (!isShallow(player.x, player.y)) { toast('Water is too deep to anchor here.'); audio.warn(); return; }
      state.anchorTarget = true; state.anchorT = 0.65 / crewFactor(player);
      toast(fitHands(player) < player.maxCrew * 0.5 ? 'Dropping anchor (short-handed)…' : 'Dropping anchor…');
      audio.anchor(true);
      return;
    }
    const prev = state.sailLevel; state.sailLevel = Math.max(0, state.sailLevel - 1); if (state.sailLevel !== prev) audio.sail(state.sailLevel, false);
  }
  if (k === 'f' && state.nearPort >= 0 && !player.dead) {
    if (!ports[state.nearPort].pirate && state.notoriety >= 40) {
      toast(`${ports[state.nearPort].name} refuses a WANTED pirate! Find a Pirate Cove.`);
      audio.warn();
    } else openPanel(state.nearPort);
  }
});
addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
// The keyup is never delivered if focus leaves while a key is held, so release everything
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

export function playerFire(side) {
  if (inHarbour(player)) { if (state.harbourWarnT <= 0) { toast('Harbour law: no firing near a port.'); audio.warn(); state.harbourWarnT = 2; } return; }
  fire(player, side);
}
