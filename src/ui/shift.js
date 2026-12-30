import { updateSlots } from '../engine/schedule.js';
import { assignOutlet, endShift, recovery, washRate } from '../engine/shift-cycle.js';
import { clock, locations } from '../engine/catalog.js';
import { status } from '../engine/fleet.js';
import { icon } from './icons.js';
const $ = (id) => document.getElementById(id);
function set(id, v) {
  const el = $(id);
  if (el.textContent !== String(v)) el.textContent = v;
}
function returning(t) {
  return ['dump', 'plant', 'merge', 'yard'].includes(t.route[0]?.from) && !t.cargo;
}
function outlet(t) {
  return (['dump', 'plant'].includes(t.target) ? t.target : t.outlet) === 'plant'
    ? 'Wash plant'
    : 'Dumping bay';
}
export function task(a) {
  const t = a.run.truck;
  if (t.state === 'offDuty') return 'Off shift';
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
  if (t.target === 'start') return 'To workshop';
  if (t.target === 'load') return returning(t) ? 'Back to excavation' : 'Excavation';
  return outlet(t);
}
function cycle(a) {
  const t = a.run.truck,
    home = t.state === 'offDuty' || t.target === 'start';
  const back = returning(t) && t.target === 'load';
  const first = !a.trips && t.target === 'load' && !back;
  const labels = first
    ? ['Workshop', 'Excavation', outlet(t), t.closing ? 'Workshop' : 'Empty return']
    : [
        'Excavation',
        'Hauling',
        outlet(t),
        home || (t.closing && !back) ? 'Workshop' : 'Empty return',
      ];
  let current =
    home || back
      ? 3
      : first
        ? t.staged
          ? 0
          : 1
        : t.target === 'load'
          ? 0
          : t.route.length
            ? 1
            : 2;
  if (a.mission || a.request) {
    const goal = locations[a.mission] || 'Next bay';
    labels.splice(0, 4, 'Assigned', goal, 'Hold', 'Release');
    current = a.arrival || t.parked ? 2 : t.staged ? 0 : 1;
  }
  document.querySelectorAll('#cycleStrip span').forEach((el, i) => {
    if (el.textContent !== labels[i]) el.textContent = labels[i];
    el.classList.toggle('done', i < current && !(home && !a.trips));
    el.classList.toggle('here', i === current);
  });
  set(
    'cycleNumber',
    t.state === 'offDuty'
      ? 'Off shift'
      : a.mission || a.request
        ? 'Order'
        : 'Haul ' + Math.max(1, a.trips + (home || back ? 0 : 1)),
  );
}
export function installShift(getFleet, select, draw) {
  const dialog = document.createElement('dialog');
  dialog.id = 'manifest';
  dialog.setAttribute('aria-labelledby', 'planTitle');
  dialog.innerHTML = `<div class="row"><h2 id="planTitle">${icon('log')}Shift schedule</h2><span id="shiftClock"></span><button id="planClose">Close</button></div>
 <div class="shiftOptions"><label>Shift length<select id="shiftLength"><option value="600">10 min</option><option value="900">15 min</option><option value="1800">30 min</option><option value="3600">1 hour</option><option value="28800">8 hours</option></select></label>
 <label>Departure gap<select id="interval"><option value="9">9 seconds</option><option value="15">15 seconds</option><option value="25">25 seconds</option></select></label><button id="gate"></button><button id="finishShift">End shift</button></div>
 <p id="shiftHelp">Trucks return directly to excavation after unloading. End shift stops departures and brings trucks home after their last haul.</p>
 <div class="planScroll"><div id="planHeader" class="planRow"><b>Truck</b><b>Activity</b><b>Gate time</b><b>Payload</b><b>Hauls</b><b>Next load</b></div><div id="planRows"></div></div>
 <p id="planFoot"></p><div id="plantTotals"><div><strong>Coal wash plant</strong><b id="plantState"></b></div><div>Raw feed<b id="plantFeed"></b></div><div>Waiting<b id="plantQueue"></b></div><div>Clean coal<b id="plantCoal"></b></div><div>Mud &amp; rejects<b id="plantReject"></b></div></div>
 <p>Simulated dry mass · Up to ${washRate} t/s · ${Math.round(recovery * 100)}% clean coal and ${Math.round(100 - recovery * 100)}% rejects assumed. Water is excluded.</p>
 <div id="planStats"></div>`;
  document.body.append(dialog);
  $('planRows').innerHTML = getFleet()
    .assets.map(
      (a) =>
        `<div class="planRow"><button data-unit="${a.index}" title="Inspect ${a.p.id}"><b>${a.p.id}</b></button><span></span><span></span><span></span><span></span><select id="outlet${a.index}" aria-label="Next load for ${a.p.id}"><option value="dump">Dumping bay</option><option value="plant">Wash plant</option></select></div>`,
    )
    .join('');
  $('planRows').onclick = (e) => {
    const row = e.target.closest('[data-unit]');
    if (row) {
      dialog.close();
      select(+row.dataset.unit);
    }
  };
  $('planRows').onchange = (e) => {
    const b = getFleet().assets[Number(e.target.id.slice(6))];
    if (b) assignOutlet(b, e.target.value);
    draw();
  };
  $('shiftPlan').onclick = $('showSchedule').onclick = () => {
    if (getFleet().testRun) return;
    dialog.showModal();
    draw();
  };
  $('planClose').onclick = () => dialog.close();
  $('gate').onclick = () => {
    const f = getFleet();
    if (!f.closing) f.dispatchHeld = !f.dispatchHeld;
    draw();
  };
  $('interval').onchange = (e) => {
    getFleet().headway = +e.target.value;
    updateSlots(getFleet());
    draw();
  };
  $('shiftLength').onchange = (e) => {
    const f = getFleet();
    if (!f.closing && +e.target.value > f.time) f.duration = +e.target.value;
    draw();
  };
  $('finishShift').onclick = () => {
    endShift(getFleet());
    draw();
  };
}
const tonnes = (v) => v.toFixed(1) + ' t';
export function drawShift(f, a) {
  const front = f.line[0],
    p = f.plant;
  const parked = f.assets.filter((b) => b.run.truck.state === 'offDuty').length;
  const closed = f.completedAt !== null;
  const next = closed
    ? 'Shift complete'
    : f.closing
      ? 'Returning to workshop'
      : front
        ? front.run.truck.depotHold
          ? front.p.id + ' · Held'
          : f.dispatchHeld
            ? 'Gate held'
            : front.p.id +
              ' · ' +
              (front.slot <= f.time ? 'Waiting' : Math.ceil(front.slot - f.time) + ' s')
        : 'All dispatched';
  set('nextTruck', next);
  set('waitingCount', f.closing ? parked + ' parked' : f.line.length + ' staged');
  const completed = f.assets.reduce((sum, b) => sum + b.trips, 0);
  set('doneTrips', completed + (completed === 1 ? ' haul' : ' hauls'));
  set(
    'shiftName',
    closed ? 'Shift done' : f.closing ? 'Shift · ' + parked + '/' + f.assets.length : 'Shift',
  );
  for (const key of ['load', 'dump', 'plant']) {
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
  cycle(a);
  const state =
    p.rate > 0
      ? 'Washing · ' + p.rate.toFixed(1) + ' t/s'
      : p.feed
        ? 'Feed cleared'
        : 'Awaiting feed';
  set('washStatus', state);
  for (const [key, v] of Object.entries({
    Feed: p.feed,
    Queue: p.stock,
    Coal: p.clean,
    Reject: p.reject,
  })) {
    set('wash' + key, tonnes(v));
    if ($('manifest').open) set('plant' + key, tonnes(v));
  }
  if (!$('manifest').open) return;
  set('plantState', state);
  set(
    'shiftClock',
    closed
      ? 'Shift complete'
      : f.closing
        ? parked + ' / ' + f.assets.length + ' parked'
        : clock(Math.ceil(Math.max(0, f.duration - f.time))) + ' left',
  );
  $('interval').value = f.headway;
  $('shiftLength').value = f.duration;
  for (const op of $('shiftLength').options) op.disabled = Number(op.value) <= f.time;
  for (const id of ['shiftLength', 'interval', 'gate', 'finishShift']) $(id).disabled = f.closing;
  $('gate').disabled = f.closing || !front;
  set(
    'gate',
    f.closing
      ? 'Gate closed'
      : !front
        ? 'Dispatched'
        : f.dispatchHeld
          ? 'Resume dispatch'
          : 'Hold dispatch',
  );
  set('finishShift', closed ? 'Shift ended' : f.closing ? 'Ending shift' : 'End shift');
  for (const b of f.assets) {
    const t = b.run.truck,
      cells = $('planRows').children[b.index].children;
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
        : b.departed === undefined
          ? '—'
          : 'Out ' + clock(b.departed),
      tonnes(b.values.payload),
      b.trips,
    ];
    values.forEach((v, j) => {
      if (cells[j + 1].textContent !== String(v)) cells[j + 1].textContent = v;
    });
    const el = $('outlet' + b.index);
    if (el.value !== b.outlet) el.value = b.outlet;
    el.disabled = f.closing;
    el.classList.toggle('wash', el.value === 'plant');
  }
  const held = f.assets.filter((b) => b.mission || b.pending || b.request).map((b) => b.p.id);
  set(
    'planFoot',
    closed
      ? 'All trucks are parked. Use Restart to begin a new shift.'
      : f.closing
        ? held.length
          ? 'Release orders for ' + held.join(', ') + ' to finish parking.'
          : 'Finish the last haul, empty the hopper and park at the workshop. Keep the simulation running.'
        : 'Select a truck ID to inspect it. Next load applies when loading finishes. Trucks already hauling keep their current destination.',
  );
  set(
    'planStats',
    clock(f.time) +
      ' simulated   ·   ' +
      f.releases +
      ' departures   ·   ' +
      f.minimum.toFixed(2) +
      ' m minimum centre spacing   ·   ' +
      f.contacts +
      ' overlaps',
  );
}
