// Quests as the player reads them: the tavern's notice board, the list of quests taken, and the reminder at sea.
import { $ } from '../util.js';
import { state, player } from '../state.js';
import { ports } from '../world/ports.js';
import { offersAt, describe, refusal, questTarget, timeLeft, clock, MAX_QUESTS } from '../sim/quests.js';

const LEAGUE = 300; // world units
const HURRY = 45;   // seconds left at which a deadline turns red
const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const compass = (a, b) => COMPASS[(Math.round(Math.atan2(b.y - a.y, b.x - a.x) / (Math.PI / 4)) + 8) % 8];
const leagues = t => Math.max(1, Math.round(Math.hypot(t.x - player.x, t.y - player.y) / LEAGUE));
const count = n => `${n} league${n === 1 ? '' : 's'}`;

/** The board on the tavern wall, inked like the painting around it, with one notice for each quest on offer. */
export function boardPicture(pi) {
  const n = offersAt(pi).length, ink = 'stroke="#36220f" stroke-linejoin="round"';
  const notice = (x, y, turn, i) => i >= n ? '' : `<g transform="translate(${x} ${y}) rotate(${turn})">
    <path d="M0 1 L33 0 L34 41 Q26 44 18 42 T1 43 Z" fill="#ecd9b0" ${ink} stroke-width="1.4"/>
    <path d="M6 9 H28 M6 15 H25 M6 21 H28 M6 27 H20" stroke="#7a5a38" stroke-width="1.5" fill="none"/>
    <circle cx="26" cy="34" r="4.6" fill="#a82a1e" ${ink} stroke-width="1"/><circle cx="17" cy="3" r="2" fill="#4a3a2a"/></g>`;
  return `<svg class="board" viewBox="0 0 150 92" aria-hidden="true">
    <path d="M40 14 L75 1 L110 14" fill="none" stroke="#2a1a0d" stroke-width="2"/>
    <path d="M4 14 L146 12 L147 87 L3 89 Z" fill="#6b4727" ${ink} stroke-width="2.4"/>
    <path d="M11 21 L139 20 L140 80 L10 82 Z" fill="#a67c4b" ${ink} stroke-width="1.4"/>
    <path d="M12 38 Q70 34 139 39 M11 60 Q80 64 139 58" stroke="rgba(70,42,20,0.4)" fill="none"/>
    ${notice(17, 27, -4, 0)}${notice(59, 29, 2, 1)}${notice(100, 26, 5, 2)}</svg>`;
}

function deadline(q) {
  const t = q.until ? timeLeft(q) : q.time;
  return t === undefined || t === null ? '' : `${clock(t)}${q.until ? ' left' : ' to get there'}`;
}
/** The drawer under the tavern scene. */
export function boardDrawer(pi) {
  const p = ports[pi], offers = offersAt(pi);
  const cards = offers.map(q => {
    const d = describe(q), t = q.kind === 'hunt' ? null : questTarget(q), no = refusal(q);
    const facts = [t && t.port !== p ? `${count(leagues(t))} ${compass(p, t)}` : '', deadline(q)].filter(Boolean).join(' · ');
    return `<div class="card quest"><h4>${d.title}</h4><div class="sub">${d.text}</div>
      <div class="quest-foot"><span><b>${q.reward} gold</b>${facts ? `<br>${facts}` : ''}</span>
      <button data-act="takeQuest" data-q="${q.id}"${no ? ` disabled title="${no}"` : ''}>Take it</button></div>${no ? `<div class="sub quest-no">${no}.</div>` : ''}</div>`;
  }).join('');
  const mine = state.quests.map(q => `<div class="trade-row quest-row"><div class="sub"><b>${describe(q).title}</b> · ${describe(q).todo} · ${q.reward} gold${q.until ? ` · <span data-k="due_${q.id}"></span>` : ''}</div>
    <button data-act="dropQuest" data-q="${q.id}">Give up</button></div>`).join('');
  return `<h3>${p.pirate ? 'Whispers &amp; Dirty Work' : 'Notice Board'}</h3>
    ${cards ? `<div class="cards">${cards}</div>` : '<div class="sub">No notices left. New ones go up every few minutes, so call again.</div>'}
    ${mine ? `<h3 class="quest-mine">Your quests (${state.quests.length} of ${MAX_QUESTS})</h3>${mine}` : ''}`;
}
/** Changes when the drawer has to be drawn again, for instance because a deadline passed. */
export const boardKey = () => state.quests.map(q => q.id).join();
export function refreshDeadlines(cells) {
  for (const q of state.quests) { const el = cells[`due_${q.id}`]; if (el) { el.textContent = deadline(q); el.className = timeLeft(q) < HURRY ? 'pill-want' : ''; } }
}

const el = $('quests');
let last = '';
/** The reminder on the right while at sea, with an arrow towards each goal. */
export function updateQuestHud() {
  const html = state.quests.map(q => {
    const t = questTarget(q), d = describe(q), left = timeLeft(q);
    const turn = t && Math.round(Math.atan2(t.y - player.y, t.x - player.x) * 180 / Math.PI / 5) * 5;
    const facts = [t ? count(leagues(t)) : '', left === null ? '' : `<span${left < HURRY ? ' class="warn"' : ''}>${deadline(q)}</span>`].filter(Boolean).join(' · ');
    return `<div class="q"><svg viewBox="-10 -10 20 20" aria-hidden="true">${t ? `<path transform="rotate(${turn})" d="M9 0 L-6 -6 L-3 0 L-6 6 Z"/>` : '<circle r="4"/>'}</svg><div><b>${d.title}</b><br>${d.todo}${facts ? `<br>${facts}` : ''}</div></div>`;
  }).join('');
  if (html === last) return;
  last = html; el.innerHTML = html; el.style.display = html ? 'block' : 'none';
}
