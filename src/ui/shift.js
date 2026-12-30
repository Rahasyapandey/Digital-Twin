import { updateSlots } from '../engine/schedule.js';
import { clock, locations } from '../engine/catalog.js';
import { status } from '../engine/fleet.js';
import { icon } from './icons.js';
const $ = (id) => document.getElementById(id);
const set = (id, v) => {
  if ($(id).textContent !== String(v)) $(id).textContent = v;
};
function phase(a) {
  const t = a.run.truck;
  if (t.staged || t.state === 'complete' || (!t.route.length && t.target === 'start')) return 0;
  if (!t.route.length) return t.target === 'load' ? 1 : 2;
  return t.route[0].from === 'dump' ? 3 : t.route[0].from === 'load' ? 2 : 1;
}
export function task(a) {
  const t = a.run.truck;
  if (a.arrival) return 'Hold · ' + locations[a.mission];
  if (t.staged)
    return a.fleet.dispatchHeld
      ? 'Gate held'
      : a.slot <= a.now
        ? 'Awaiting gap'
        : 'Out ' + clock(a.slot).slice(3);
  if (t.yieldTo) return 'Wait · ' + t.yieldTo;
  if (a.request || a.mission || a.pending)
    return locations[a.pending || a.mission] || 'Bay requested';
  if (t.noRoute) return 'Road blocked';
  return ['Workshop', 'Excavation', 'Dumping bay', 'Returning'][phase(a)];
}
export function installShift(getFleet, select, draw) {
  const dialog = document.createElement('dialog');
  dialog.id = 'manifest';
  dialog.setAttribute('aria-labelledby', 'planTitle');
  dialog.innerHTML = `<div class="row"><h2 id="planTitle">${icon('log')}Shift schedule</h2><button id="planClose">Close</button></div>
 <div class="shiftOptions"><label>Minimum departure gap <select id="interval"><option value="9">9 seconds</option><option value="15">15 seconds</option><option value="25">25 seconds</option></select></label><button id="gate"></button></div>
 <p>Workshop departures follow queue order. After unloading, each truck returns for a six-second check. A busy ramp or platform can delay the next slot.</p>
 <div class="planScroll"><div id="planHeader" class="planRow"><b>Truck</b><b>Phase</b><b>Gate time</b><b>Speed</b><b>Payload</b><b>Cycles</b></div>
 <div id="planRows"></div></div><p id="planFoot"></p><div id="planStats"></div>`;
  document.body.append(dialog);
  $('planRows').innerHTML = getFleet()
    .assets.map(
      (a) =>
        '<button class="planRow" data-unit="' +
        a.index +
        '"><b>' +
        a.p.id +
        '</b><span></span><span></span><span></span><span></span><span></span></button>',
    )
    .join('');
  $('planRows').onclick = (e) => {
    const row = e.target.closest('[data-unit]');
    if (row) {
      dialog.close();
      select(+row.dataset.unit);
    }
  };
  $('showSchedule').onclick = () => {
    dialog.showModal();
    draw();
  };
  $('planClose').onclick = () => dialog.close();
  $('gate').onclick = () => {
    const f = getFleet();
    f.dispatchHeld = !f.dispatchHeld;
    draw();
  };
  $('interval').onchange = (e) => {
    getFleet().headway = +e.target.value;
    updateSlots(getFleet());
    draw();
  };
}
export function drawShift(f, a) {
  const front = f.line[0];
  const next = front
    ? front.run.truck.depotHold
      ? front.p.id + ' · Held'
      : f.dispatchHeld
        ? 'Gate held'
        : front.p.id +
          ' · ' +
          (front.slot <= f.time ? 'Waiting' : Math.ceil(front.slot - f.time) + ' s')
    : 'All dispatched';
  set('nextTruck', next);
  set('waitingCount', f.line.length + ' staged');
  const completed = f.assets.reduce((sum, b) => sum + b.trips, 0);
  set('doneTrips', completed + (completed === 1 ? ' cycle' : ' cycles'));
  for (const key of ['load', 'dump']) {
    const z = f.zones[key];
    set(
      'slot-' + key,
      z.owner
        ? z.owner.p.id + (z.waiting.length ? ' · ' + z.waiting.length + ' waiting' : '')
        : 'Available',
    );
  }
  set('closest', f.nearest.toFixed(1) + ' m');
  set('overlaps', f.contacts);
  $('overlaps').style.color = f.contacts ? 'var(--red)' : 'var(--mint)';
  const k = phase(a);
  document.querySelectorAll('#cycleStrip span').forEach((s, i) => {
    s.classList.toggle('done', i < k);
    s.classList.toggle('here', i === k);
  });
  set(
    'cycleNumber',
    'Trip ' + (a.run.truck.state === 'complete' && a.trips ? a.trips : a.trips + 1),
  );
  if (!$('manifest').open) return;
  $('interval').value = f.headway;
  set('gate', f.dispatchHeld ? 'Resume dispatch' : 'Hold dispatch');
  for (const b of f.assets) {
    const t = b.run.truck;
    const cells = $('planRows').children[b.index].children;
    const values = [
      t.depotHold
        ? 'Holding'
        : t.staged
          ? 'Workshop · #' + (f.line.indexOf(b) + 1)
          : status(b) === 'In transit'
            ? task(b)
            : status(b),
      t.staged
        ? t.depotHold || f.dispatchHeld
          ? 'Held'
          : b.slot <= f.time
            ? 'Waiting'
            : 'Due ' + clock(b.slot)
        : 'Out ' + clock(b.departed ?? 0),
      b.values.speed.toFixed(1) + ' km/h',
      b.values.payload.toFixed(1) + ' t',
      b.trips,
    ];
    values.forEach((v, j) => {
      if (cells[j + 1].textContent !== String(v)) cells[j + 1].textContent = v;
    });
  }
  set(
    'planFoot',
    'Select a row to inspect that truck. Times use the simulation clock. Due times are estimates.',
  );
  set(
    'planStats',
    clock(f.time) +
      '  ·  ' +
      f.releases +
      ' departures  ·  ' +
      f.minimum.toFixed(2) +
      ' m minimum centre spacing  ·  ' +
      f.contacts +
      ' overlaps',
  );
}
