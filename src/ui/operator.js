import { shiftCsv } from '../engine/operator.js';
import { clock, phase } from '../engine/catalog.js';
const $ = (id) => document.getElementById(id);
const n = (x, p = 1) => x.toFixed(p);
function download(text, name) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
let current,
  last,
  focus = 0;
export function installOperator(get, review) {
  const dialog = document.createElement('dialog');
  dialog.id = 'opDialog';
  dialog.setAttribute('aria-labelledby', 'opTitle');
  dialog.innerHTML =
    '<div class="row"><h2 id="opTitle">Operator · Shift report</h2><button id="opClose">Close</button></div><p id="opAsOf"></p><div id="opStats" class="opStats"></div><div id="opFleet"></div><div class="row opActions"><h2>Operator messages</h2><button id="opAck">Acknowledge all</button><button id="opSave">Shift CSV ↓</button></div><div id="opEvents"></div><div id="opSnapshot"></div><p>Local simulation · Latest 2,000 messages. Export the shift before restart. Open frame pauses the truck history while the event is still in the 600-frame buffer.</p>';
  document.body.append(dialog);
  $('opOpen').onclick = () => {
    dialog.showModal();
    focus = 0;
    last = '';
    drawOperator(get());
  };
  $('opClose').onclick = () => dialog.close();
  $('opSave').onclick = () =>
    download(shiftCsv(get()), 'Digital-Twin-shift-' + get().ticks + '.csv');
  $('opAck').onclick = () => {
    get().notices.forEach((e) => (e.ack = true));
    last = '';
    drawOperator(get());
  };
  $('opEvents').onclick = (e) => {
    const id = e.target.closest('button')?.dataset.event;
    if (!id) return;
    focus = +id;
    const note = get().notices.find((n) => n.id === focus);
    if (note) note.ack = true;
    last = '';
    drawOperator(get());
  };
  $('opSnapshot').onclick = (e) => {
    if (e.target.id !== 'opTrace') return;
    const f = get(),
      a = f.assets.find((a) => a.p.id === e.target.dataset.unit),
      i = a.frames.findIndex((r) => r.tick === +e.target.dataset.tick);
    if (i >= 0) {
      dialog.close();
      review(a.index, i, a.frames[i]);
    } else drawOperator(f);
  };
}
export function drawOperator(f) {
  if (!$('opDialog')) return;
  if (f !== current) {
    last = '';
    focus = 0;
    current = f;
  }
  const count = f.notices.reduce((k, e) => k + !e.ack, 0);
  if ($('opBadge').textContent !== String(count)) $('opBadge').textContent = count;
  $('opBadge').hidden = !count;
  $('opOpen').title = f.notices.length
    ? f.notices[0].truck + ' · ' + f.notices[0].message
    : 'Operator report';
  if (!$('opDialog').open) return;
  const assets = f.assets;
  $('opAsOf').textContent =
    (f.testRun ? 'Isolated test · fleet paused' : 'Fleet shift') +
    '   /   ' +
    clock(f.time) +
    ' simulated   /   ' +
    count +
    ' unacknowledged';
  $('opStats').innerHTML = [
    ['Ore dumped', n(f.dumped) + ' t'],
    ['Unloads', assets.reduce((m, a) => m + a.shift.deliveries, 0)],
    ['Round trips', assets.reduce((m, a) => m + a.trips, 0)],
    ['Reversing', n(assets.reduce((m, a) => m + a.shift.reverse, 0)) + ' m'],
    ['Overlaps', f.contacts],
  ]
    .map(([l, v]) => '<div><small>' + l + '</small><b>' + v + '</b></div>')
    .join('');
  $('opFleet').innerHTML =
    '<table><thead><tr>' +
    ['Truck', 'Status', 'Cycles', 'Drops', 'Delivered', 'Distance', 'Reverse', 'Stopped', 'Review¹']
      .map((x) => '<th>' + x + '</th>')
      .join('') +
    '</tr></thead><tbody>' +
    assets
      .map((a) => {
        const z = a.shift;
        return (
          '<tr>' +
          [
            a.p.id,
            phase[a.run.truck.state] || a.run.truck.state,
            a.trips,
            z.deliveries,
            n(z.received) + ' t',
            n(a.distance) + ' m',
            n(z.reverse, 2) + ' m',
            n(z.idle) + ' s',
            z.reviews + ' / ' + z.frames,
          ]
            .map((x) => '<td>' + x + '</td>')
            .join('') +
          '</tr>'
        );
      })
      .join('') +
    '</tbody></table>';
  $('opAck').disabled = !count;
  const selected = f.notices.find((e) => e.id === focus) || f.notices[0];
  if (last !== f.sequence + '-' + focus + '-' + count) {
    last = f.sequence + '-' + focus + '-' + count;
    $('opEvents').innerHTML =
      f.notices
        .map(
          (e) =>
            '<button data-event="' +
            e.id +
            '" class="' +
            e.type +
            (e === selected ? ' selected' : '') +
            '"><time>' +
            clock(e.time) +
            '</time><b>' +
            e.truck +
            '</b><span>' +
            e.message +
            '</span><small>' +
            (e.ack ? 'Seen' : 'New') +
            '</small></button>',
        )
        .join('') || '<p>Waiting for dispatch</p>';
  }
  const e = selected;
  if (!e) {
    $('opSnapshot').innerHTML = '¹ Frames needing review / total frames.';
    return;
  }
  const inBuffer = assets.find((a) => a.p.id === e.truck)?.frames[0]?.tick <= e.tick;
  const snap =
    '<div class="row"><b>' +
    e.truck +
    ' · #' +
    e.tick +
    ' · ' +
    e.message +
    '</b>' +
    (inBuffer
      ? '<button id="opTrace" data-unit="' +
        e.truck +
        '" data-tick="' +
        e.tick +
        '">Open frame →</button>'
      : '<small>Saved snapshot</small>') +
    '</div><p>' +
    e.reason +
    ' · ' +
    e.gear +
    ' · ' +
    n(e.speed, 3) +
    ' km/h · ' +
    n(e.shaft) +
    ' N·m per motor · brake ' +
    n(e.brake) +
    '%' +
    (e.reference == null ? '' : ' · rear reference ' + n(e.reference / 10, 3) + ' m') +
    '<br>Pump ' +
    n(e.rpm) +
    ' rpm → ' +
    n(e.flow) +
    ' L/min → ' +
    n(e.stroke * 1000) +
    ' mm → bed ' +
    n(e.bed) +
    '° · ' +
    n(e.payload) +
    ' t remaining</p><small>¹ Frames needing review / total frames</small>';
  if ($('opSnapshot')._last !== snap) {
    $('opSnapshot').innerHTML = snap;
    $('opSnapshot')._last = snap;
  }
}
