import { edges, spurs } from '../world/route-map.js';
import { sites } from '../world/obstacles.js';
import { toggleSite } from '../engine/fleet.js';
import { icon } from './icons.js';

const entries = Object.values(sites);
const $ = (id) => document.getElementById(id);
export function installRoadEditor(getFleet, onChange, isPaused, pause) {
  const dialog = document.createElement('dialog');
  dialog.id = 'roadEditor';
  dialog.setAttribute('aria-labelledby', 'roadTitle');
  const routes = [...edges, ...spurs]
    .map(
      (edge) =>
        '<polyline points="' +
        edge.pts.map((p) => Math.round(p.x) + ',' + Math.round(p.y)).join(' ') +
        '"/>',
    )
    .join('');
  const item = (s, i) =>
    '<button data-site="' +
    s.id +
    '" aria-pressed="false"><b>' +
    (i + 1) +
    '</b>' +
    s.label +
    '<span></span></button>';
  dialog.innerHTML = `
    <div class="roadTitle"><h2 id="roadTitle">${icon('rock')}Place rocks</h2><strong id="rockTotal"></strong></div>
    <p>Select a point or road to add a rock. Select it again to clear it.</p>
    <div class="roadLayout">
      <div class="roadMap">
        <svg viewBox="0 0 1180 740" aria-hidden="true">
          <g fill="none" stroke-linejoin="round" stroke-linecap="round">
            <g stroke="#375067" stroke-width="38">${routes}</g>
            <g stroke="#213649" stroke-width="31">${routes}</g>
            <g stroke="#7f9aac" stroke-width="3" stroke-dasharray="9 10">${routes}</g>
          </g>
          <g fill="#bbd0df" font-size="30" font-weight="600" text-anchor="middle">
            <text x="235" y="503">Start</text><text x="962" y="655">Load</text><text x="338" y="110">Crusher</text>
          </g>
        </svg>
        ${entries.map((s, i) => `<button data-site="${s.id}" title="${s.label}" aria-label="${s.label}" style="left:${(100 * s.x) / 1180}%;top:${(100 * s.y) / 740}%">${i + 1}</button>`).join('')}
      </div>
      <div class="roadList"><h3>Haul roads</h3>${entries.slice(0, 8).map(item).join('')}<h3>Bay roads</h3>${entries
        .slice(8)
        .map((s, i) => item(s, i + 8))
        .join('')}</div>
    </div>
    <p id="roadMsg" role="status"></p>
    <div class="roadActions"><button id="clearRocks">Clear all</button><button class="csBtn csAccent" id="roadsDone">Done</button></div>`;
  document.body.append(dialog);
  let running;
  function render(message = '') {
    const f = getFleet();
    $('rockTotal').textContent = f.rocks.length + ' / ' + entries.length + ' blocked';
    $('clearRocks').disabled = !f.rocks.length;
    $('roadMsg').textContent =
      message || 'A free bay can serve as a detour. Trucks wait if there is no open path.';
    $('roadMsg').classList.toggle('roadWarning', !!message);
    for (const btn of dialog.querySelectorAll('[data-site]')) {
      const blocked = f.rocks.includes(btn.dataset.site);
      btn.setAttribute('aria-pressed', String(blocked));
      const label = btn.querySelector('span');
      if (label) label.textContent = blocked ? 'Clear' : '＋';
    }
  }
  function open() {
    running = !isPaused();
    if (running) pause(true);
    render();
    dialog.showModal();
  }
  dialog.onclick = (e) => {
    const key = e.target.closest('[data-site]')?.dataset.site;
    if (!key) return;
    const issue = toggleSite(getFleet(), key);
    render(issue);
    if (!issue) onChange();
  };
  $('clearRocks').onclick = () => {
    const fleet = getFleet();
    for (const key of fleet.rocks) toggleSite(fleet, key);
    render();
    onChange();
  };
  $('roadsDone').onclick = () => dialog.close();
  dialog.onclose = () => {
    if (running) pause(false);
  };
  $('rock').onclick = $('csRock').onclick = open;
}
