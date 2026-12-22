import { createRoadMask } from './world/road-mask.js';
import { newFleet, advance, inject, repair, status, rock, csv } from './engine/fleet.js';
import { wheelIds, wheels, faults, locations, clock, format } from './engine/catalog.js';
import { forecast } from './engine/forecast.js';
import { studio } from './view/studio.js';
import { chart, map } from './ui/charts.js';
import { icon, installIcons } from './ui/icons.js';
const $ = (id) => document.getElementById(id),
  all = (s) => document.querySelectorAll(s);
installIcons();
let dirty = true,
  paused = false,
  rate = 1,
  intensity = 1,
  index = 0,
  tab = 'twin',
  mode = 'truck',
  pinned = 'fl',
  hovered = '',
  hoverPos,
  markers = true;
let scene,
  anchors = [],
  toastTimer,
  serviceKey = '',
  logKey = '',
  activeKey = '';
function notify(msg) {
  $('notice').textContent = msg;
  $('notice').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('notice').hidden = true), 2400);
}
const roadAt = createRoadMask((w, h) =>
  Object.assign(document.createElement('canvas'), { width: w, height: h }),
);
const fleet = newFleet(roadAt);
let a = fleet.assets[0];
const channel = (id, asset = a) => asset.channels.find((c) => c.id === id);
const value = (id, values = a.values, asset = a) => {
  const c = channel(id, asset);
  return format(c, values[id]) + (Number.isFinite(values[id]) ? ' <small>' + c.unit + '</small>' : '');
};
const classes = (f) => (!f ? 'ok' : f.level === 2 ? 'bad' : 'warn');
const degree = (asset) => (asset.level === 2 ? 'bad' : asset.issues.length ? 'warn' : 'ok');
const state = (asset) => (asset.level === 1 ? 'Speed limited' : status(asset));
const option = (id, label) => '<option value="' + id + '">' + label + '</option>';
const metricList = ['speed', 'payload', 'fuel', 'health'];
function setup() {
  scene = studio($('mesh'), fleet.assets, roadAt, {
    fleet,
    invalidate: () => (dirty = true),
    hover,
    select: pin,
  });
  $('units').innerHTML = fleet.assets
    .map(
      (asset, i) =>
        '<button class="asset" data-truck="' +
        i +
        '"><span class="unitName">' +
        asset.p.id +
        '<span class="unitState"></span></span><img alt="" src="' +
        scene.previews[i] +
        '"/><span class="unitType">' +
        asset.p.name +
        '</span><span class="capacity"></span><span class="bar"><b></b></span></button>',
    )
    .join('');
  $('metrics').innerHTML = metricList
    .map(
      (id) =>
        '<button data-metric="' +
        id +
        '"><span>' +
        icon(id) +
        { speed: 'Speed', payload: 'Payload', fuel: 'Fuel level', health: 'Health' }[id] +
        '</span><div></div><canvas></canvas></button>',
    )
    .join('');
  $('fault').innerHTML = Object.entries(faults)
    .map(([key, f]) => option(key, f.name))
    .join('');
  $('group').innerHTML =
    option('', 'All groups') +
    [...new Set(a.channels.map((c) => c.group))].map((g) => option(g, g)).join('');
  $('num').textContent = fleet.assets.reduce((n, b) => n + b.channels.length, 0);
  select(0);
  $('boot').remove();
}
function select(i) {
  const changed = index !== i;
  index = i;
  a = fleet.assets[i];
  $('unit').textContent = $('target').textContent = a.p.id;
  $('sub').textContent = a.p.name + '  ·  ' + a.p.cap + ' t capacity';
  $('wheel').innerHTML = wheelIds(a.p)
    .map((id) => option(id, wheels[id]))
    .join('');
  if (!channel(pinned) || changed) pinned = 'fl';
  serviceKey = logKey = activeKey = '';
  hovered = '';
  scene.set(index, mode);
  if (tab === 'data') makeRows();
  updateForm();
  drawAll();
}
function switchTab(id) {
  tab = id;
  all('.page').forEach((p) => (p.hidden = p.id !== id));
  all('nav button').forEach((b) => b.classList.toggle('active', b.dataset.tab === id));
  if (id === 'data') makeRows();
  hovered = '';
  dirty = true;
  drawAll();
}
function view(m) {
  mode = m;
  markers = true;
  hovered = '';
  scene.set(index, mode);
  all('.modes button').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  $('stage').classList.toggle('underground', m !== 'truck');
  $('hint').hidden = m !== 'truck';
  $('rock').hidden = m === 'truck';
  $('pinswitch').hidden = m === 'follow';
  $('pinswitch').classList.remove('off');
  switchTab('twin');
}
function pin(id) {
  if (id.startsWith('truck')) {
    select(Number(id[5]));
    return;
  }
  if (!channel(id)) return;
  pinned = id;
  hovered = '';
  if (wheels[id]) {
    $('fault').value = 'tire';
    $('wheel').value = id;
  } else {
    const type = Object.keys(faults).find((k) => faults[k].key === id);
    if (type) $('fault').value = type;
  }
  updateForm();
  dirty = true;
  switchTab('twin');
}
function hover(id, e) {
  hovered = id;
  if (e) {
    const r = $('mesh').getBoundingClientRect();
    hoverPos = { x: e.clientX - r.x, y: e.clientY - r.y };
  }
  tooltip();
}
function tipData(id) {
  if (id.startsWith('truck')) {
    const b = fleet.assets[Number(id[5])];
    return [
      b.p.id + ' · ' + state(b),
      value('speed', b.values, b),
      'Payload ' + value('payload', b.values, b),
      degree(b),
    ];
  }
  if (!channel(id)) return null;
  const pair = {
    radar: 'radarD',
    visibility: 'lidar',
    hyd: 'hydT',
    payload: 'util',
    bed: 'lift',
    coolant: 'oilT',
    rpm: 'load',
    vib: 'hub',
    brake: 'brakeP',
    exhaust: 'rpm',
    rear: 'returns',
  };
  const second = wheels[id] ? id + 'T' : pair[id];
  return [
    wheels[id] ? wheels[id] + ' tyre' : channel(id).name,
    value(id),
    second
      ? (wheels[id] ? 'Temperature' : channel(second).name) + ' ' + value(second)
      : channel(id).group,
    classes(a.issues.find((f) => f.key === id)),
  ];
}
function tooltip() {
  $('connector').hidden = true;
  const el = $('tooltip'),
    id = hovered || (mode === 'truck' && markers ? pinned : '');
  const point = hovered ? hoverPos : anchors.find((p) => p.id === id);
  const data = id && tipData(id);
  if (!data || !point) {
    el.hidden = true;
    return;
  }
  el.hidden = false;
  el.className = data[3];
  el.innerHTML =
    '<div><b class="led"></b>' +
    data[0] +
    '</div><strong>' +
    data[1] +
    '</strong><span>' +
    data[2] +
    '</span>';
  const w = $('stage').clientWidth,
    h = $('stage').clientHeight,
    bw = el.offsetWidth,
    bh = el.offsetHeight;
  let x = point.x > w / 2 ? point.x + 23 : point.x - 23 - bw,
    y = point.y - bh * 0.5;
  if (hovered) {
    x = point.x + 18;
    y = point.y - bh - 14;
    if (x + bw > w - 12) x = point.x - bw - 14;
    if (y < 10) y = point.y + 18;
  } else if (wheels[id]) {
    const edge = point.x > w / 2 ? 1 : -1;
    y = point.y + 5;
    x = edge === 1 ? w - bw - 21 : 21;
    const end = edge === 1 ? x : x + bw;
    if ((end - point.x) * edge > 15) {
      const dy = Math.min(h - bh - 52, y) + bh / 2 - point.y,
        dx = end - point.x;
      $('connector').hidden = false;
      Object.assign($('connector').style, {
        left: point.x + 'px',
        top: point.y + 'px',
        width: Math.hypot(dx, dy) + 'px',
        transform: 'rotate(' + Math.atan2(dy, dx) + 'rad)',
      });
    } else {
      x = point.x + (edge === 1 ? 21 : -bw - 21);
    }
  }
  el.style.left = Math.min(w - bw - 9, Math.max(9, x)) + 'px';
  el.style.top = Math.max(8, Math.min(h - bh - 52, y)) + 'px';
}
function drawScene() {
  if (tab !== 'twin') return;
  anchors = scene
    .draw()
    .filter(
      (p) =>
        p.visible && p.x > 0 && p.x < $('stage').clientWidth && p.y > 0 && p.y < $('stage').clientHeight,
    );
  const used = new Set();
  if (markers)
    for (const pt of anchors) {
      const { id, x, y } = pt;
      let el = $('p-' + id);
      if (!el) {
        el = document.createElement('button');
        el.id = 'p-' + id;
        el.textContent = pt.label || '';
        el.setAttribute('aria-label', channel(id)?.name || pt.label);
        el.onpointerenter = (e) => hover(id, e);
        el.onpointerleave = () => hover('');
        el.onclick = () => pin(id);
        $('pins').append(el);
      }
      const truck = id.startsWith('truck'),
        f = a.issues.find((f) => f.key === id);
      el.className =
        (pt.label ? (truck ? 'flag' : 'station') : 'spot') +
        ' ' +
        (id === pinned || id === 'truck' + index ? 'chosen ' : '') +
        (f ? classes(f) : truck ? degree(fleet.assets[Number(id[5])]) : id === 'rock' ? 'bad' : '');
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      used.add(el);
    }
  for (const el of [...$('pins').children]) if (!used.has(el)) el.remove();
  tooltip();
  dirty = false;
}
function updateForm() {
  const type = $('fault').value,
    spec = faults[type];
  $('wheels').hidden = type !== 'tire';
  $('rates').hidden = !spec.rate;
  $('effect').textContent = spec.desc;
  const exists = a.issues.some((f) => f.key === (type === 'tire' ? $('wheel').value : spec.key));
  $('inject').disabled = exists;
  $('inject').innerHTML = icon(exists ? 'ok' : 'bolt') + (exists ? 'Fault active' : 'Inject fault');
}
function drawFaults() {
  const first = a.issues.find((f) => f.key === pinned) || a.issues.at(-1);
  $('active').hidden = !first;
  $('alerts').textContent = fleet.assets.reduce((s, b) => s + b.issues.length, 0) || '';
  const key = a.p.id + a.issues.map((f) => f.key + f.level).join() + first?.key;
  if (key !== activeKey) {
    activeKey = key;
    updateForm();
    $('active').innerHTML = first
      ? '<div class="row"><strong class="' +
        degree(a) +
        '">' +
        a.issues.length +
        ' active · ' +
        (a.level === 2 ? 'Stop requested' : a.level === 1 ? 'Speed limited' : 'Monitoring') +
        '</strong><button class="textbtn" data-tab="care">Details ' +
        icon('arrow') +
        '</button></div><div id="estimate"></div><button id="fix" data-fix="all">' +
        icon('wrench') +
        'Restore ' +
        a.p.id +
        '</button>'
      : '';
  }
  if (first) {
    const est = forecast(a, first);
    $('estimate').innerHTML =
      first.name +
      ' · ' +
      (!first.rate
        ? a.level === 2
          ? 'Dual loss'
          : 'Degraded'
        : first.level === 2
          ? 'Limit reached'
          : est?.eta
            ? '~' + est.eta.toFixed(1) + ' s to limit'
            : 'Estimating…');
  }
  const newKey = a.p.id + a.log[0].time + a.log[0].msg + a.log.length;
  if (logKey !== newKey) {
    logKey = newKey;
    $('log').innerHTML = a.log
      .slice(0, 40)
      .map(
        (e) =>
          '<div class="event ' +
          e.kind +
          '"><b></b><span>' +
          e.msg +
          '</span><time>' +
          clock(e.time) +
          '</time></div>',
      )
      .join('');
    $('log').scrollTop = 0;
  }
}
function drawFleet() {
  $('time').textContent = clock(fleet.time);
  $('total').textContent = fleet.assets.reduce((s, b) => s + b.delivered, 0).toFixed(1) + ' t';
  all('.asset').forEach((el, i) => {
    const b = fleet.assets[i];
    el.className = 'asset ' + (i === index ? 'current ' : '') + degree(b);
    el.querySelector('.unitState').innerHTML = '<b class="led"></b>' + state(b);
    el.querySelector('.capacity').innerHTML =
      'Payload <strong>' + b.values.payload.toFixed(1) + ' / ' + b.p.cap + ' t</strong>';
    el.querySelector('.bar b').style.width = b.values.util + '%';
  });
  map($('mini'), fleet, index);
}
function drawTwin() {
  $('sub').textContent =
    mode === 'truck'
      ? a.p.name + '  ·  ' + a.p.cap + ' t capacity'
      : 'Target · ' + locations[a.run.truck.target] + '  /  ' + status(a);
  $('state').textContent = state(a);
  $('state').className = 'pill ' + degree(a);
  $('rock').innerHTML = icon('rock') + (fleet.rock ? 'Clear rock' : 'Block main lane');
  for (const el of all('[data-metric]')) {
    const id = el.dataset.metric,
      health = id === 'health';
    el.querySelector('div').innerHTML = health ? a.health + ' <small>%</small>' : value(id);
    const canvas = el.querySelector('canvas');
    if (health) {
      canvas.hidden = true;
      el.querySelector('div').className = degree(a);
    } else
      chart(
        canvas,
        a,
        id,
        true,
        null,
        id === 'fuel' ? '#50e0b4' : id === 'payload' ? '#ffbc36' : '#57caff',
      );
  }
  const c = channel(pinned);
  $('trace-icon').innerHTML = icon(wheels[pinned] ? 'tire' : 'chart');
  $('metric').textContent = c.name;
  $('source').textContent = a.p.id + '  /  ' + c.group + '  ·  5 Hz';
  $('reading').innerHTML = value(pinned);
  $('reading').className = a.issues.some((f) => f.key === pinned) ? degree(a) : '';
  chart($('chart'), a, pinned);
  tooltip();
}
function makeRows() {
  const q = $('search').value.toLowerCase().trim(),
    group = $('group').value;
  const rows = a.channels.filter(
    (c) =>
      (!group || c.group === group) && (c.name + ' ' + c.unit + ' ' + c.group).toLowerCase().includes(q),
  );
  $('dataSub').textContent =
    a.p.id + ' · ' + rows.length + ' of ' + a.channels.length + ' channels · 5 samples per second';
  $('signals').innerHTML =
    rows
      .map(
        (c) =>
          '<tr data-channel="' +
          c.id +
          '"><td><button>' +
          c.name +
          '</button></td><td>' +
          c.group +
          '</td><td></td><td><canvas></canvas></td></tr>',
      )
      .join('') || '<tr><td colspan="4">No matching channels</td></tr>';
  $('table').scrollTop = 0;
  drawRows();
}
function drawRows() {
  const box = $('table').getBoundingClientRect();
  for (const row of all('[data-channel]')) {
    const id = row.dataset.channel;
    const f = a.issues.find(
      (f) => f.key === id || f.key + 'T' === id || (id === 'radarD' && f.type === 'radar'),
    );
    row.className = f ? classes(f) : '';
    row.cells[2].innerHTML = value(id);
    const r = row.getBoundingClientRect();
    if (r.bottom >= box.top && r.top <= box.bottom) chart(row.querySelector('canvas'), a, id, true);
  }
}
const stat = (title, val) => '<div><span>' + title + '</span><strong>' + val + '</strong></div>';
function drawCare() {
  const f = a.issues.find((f) => f.key === pinned) || a.issues[0];
  const id = f?.key || 'coolant',
    estimate = f ? forecast(a, f) : null;
  $('careStatus').textContent = f
    ? a.level === 2
      ? 'Hold'
      : a.level
        ? 'Degraded'
        : 'Watch'
    : 'Healthy';
  $('careStatus').className = 'pill ' + degree(a);
  $('careSub').textContent = a.p.id + ' · ' + a.p.name + ' · ' + state(a);
  $('summary').innerHTML =
    stat('Health index', a.health + '%') +
    stat('Active faults', a.issues.length) +
    stat('Hold time', a.down.toFixed(1) + ' s') +
    stat('Delivered', a.delivered.toFixed(1) + ' t');
  const key = a.p.id + id + a.issues.map((i) => i.key + i.level).join();
  if (key !== serviceKey) {
    serviceKey = key;
    $('prediction').innerHTML =
      '<div class="row"><h2>' +
      icon('activity') +
      channel(id).name +
      '</h2><strong id="eta"></strong></div><div class="summ" id="compare"></div><canvas id="pred"></canvas><div id="explain"></div>';
    $('count').textContent = a.issues.length + ' open';
    $('history').hidden = !a.completed.length;
    $('history').innerHTML =
      '<h2>Recent repairs</h2>' +
      a.completed
        .slice(0, 5)
        .map(
          (i) =>
            '<article class="ok"><div><strong>' +
            i.name +
            '</strong><p>Restored after ' +
            (i.end - i.start).toFixed(1) +
            ' s' +
            (i.expected && i.crossed
              ? ' · First forecast error ' + Math.abs(i.expected - i.crossed).toFixed(1) + ' s'
              : '') +
            '</p></div><time>' +
            clock(i.end) +
            '</time></article>',
        )
        .join('');
    $('service').innerHTML =
      a.issues
        .map(
          (i) =>
            '<article class="' +
            classes(i) +
            '"><div><button data-probe="' +
            i.key +
            '">' +
            i.name +
            ' ' +
            icon('next') +
            '</button><p>' +
            i.service +
            '</p></div><button class="repair" data-fix="' +
            i.key +
            '">Repair</button></article>',
        )
        .join('') ||
      '<p>' + icon('ok') + ' No active faults. Inject a fault to inspect its impact here.</p>';
  }
  $('eta').textContent = !f
    ? 'Baseline'
    : !f.rate
      ? 'Signal fault'
      : f.level === 2
        ? 'Limit reached'
        : estimate?.eta
          ? '~' + estimate.eta.toFixed(1) + ' s to limit'
          : 'Fitting trend…';
  $('eta').className = classes(f);
  $('compare').innerHTML =
    stat('Before', f ? value(id, f.before) : '—') +
    stat('Current', value(id)) +
    stat('Stop limit', f?.rate ? value(id, { [id]: f.threshold }) : '—') +
    stat('Speed cap', (a.limit * 0.36).toFixed(1) + ' km/h');
  chart($('pred'), a, id, false, estimate);
  $('explain').textContent = !f
    ? 'Trend estimates appear after two seconds of readings from a progressive fault.'
    : !f.rate
      ? 'An abrupt sensor failure has no gradual trend. ' + f.desc
      : f.level === 2
        ? 'The reading crossed the simulated stop limit. Repair the fault to restore this component.'
        : 'The dashed line projects the last 8 s of available fault readings using linear regression. Times are simulated.';
}
function drawAll() {
  drawFleet();
  drawFaults();
  if (tab === 'data') drawRows();
  else if (tab === 'care') drawCare();
  else {
    if (dirty) drawScene();
    drawTwin();
  }
}
document.addEventListener('click', (e) => {
  const el = e.target.closest('button,tr[data-channel]');
  if (!el) return;
  const d = el.dataset;
  if (d.truck !== undefined) select(Number(d.truck));
  if (d.tab) switchTab(d.tab);
  if (d.mode) view(d.mode);
  if (d.rate) {
    intensity = Number(d.rate);
    all('[data-rate]').forEach((b) => b.classList.toggle('active', b === el));
  }
  if (d.channel || el.closest('tr[data-channel]')) pin(el.closest('tr').dataset.channel);
  if (d.metric) d.metric === 'health' ? switchTab('care') : pin(d.metric);
  if (d.probe) {
    pinned = d.probe;
    drawCare();
  }
  if (d.fix) {
    repair(a, d.fix === 'all' ? null : d.fix);
    dirty = true;
    drawAll();
    notify(a.p.id + ' · Simulated repair complete');
  }
});
$('fault').onchange = $('wheel').onchange = updateForm;
$('inject').onclick = () => {
  const f = inject(a, $('fault').value, intensity, $('wheel').value);
  if (!f) return;
  pinned = f.key;
  dirty = true;
  hovered = '';
  drawAll();
  notify(a.p.id + ' · ' + f.name + (paused ? ' · Resume to see changes' : ''));
};
$('rock').onclick = () => {
  rock(fleet);
  dirty = true;
  drawAll();
};
$('search').oninput = $('group').onchange = makeRows;
$('table').onscroll = drawRows;
$('pause').onclick = () => {
  paused = !paused;
  $('pause').innerHTML = icon(paused ? 'play' : 'pause');
  $('pause').setAttribute('aria-label', paused ? 'Resume simulation' : 'Pause simulation');
  $('stream').classList.toggle('paused', paused);
  $('live').textContent = paused ? 'PAUSED' : 'SIM LIVE';
  drawAll();
};
$('rate').onclick = () => {
  rate = rate === 4 ? 1 : rate * 2;
  $('rate').textContent = rate + '×';
};
$('restart').onclick = () => $('confirm').showModal();
$('yes').onclick = () => location.reload();
$('export').onclick = () => {
  const url = URL.createObjectURL(new Blob([csv(fleet)], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'Digital-Twin-' + Math.floor(fleet.time) + 's.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  notify('Fleet CSV · Up to 5 minutes of readings');
};
$('out').onclick = () => scene.scale(1.14);
$('in').onclick = () => scene.scale(0.87);
$('reset').onclick = () => scene.reset();
$('flip').onclick = () => scene.rotate();
$('pinswitch').onclick = () => {
  markers = !markers;
  hovered = '';
  $('pinswitch').classList.toggle('off', !markers);
  dirty = true;
};
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $('stage').requestFullscreen();
  } catch {
    notify('Full screen is unavailable in this browser');
  }
};
function resize() {
  dirty = true;
  if (scene) drawAll();
}
window.onresize = resize;
let last = 0,
  buffer = 0,
  paint = 0,
  render = 0;
function tick(t) {
  const elapsed = last ? Math.min(0.4, (t - last) / 1000) : 0;
  last = t;
  if (!paused) {
    buffer += elapsed * rate * 60;
    while (buffer >= 1) {
      advance(fleet);
      buffer--;
    }
  }
  if (tab === 'twin' && (dirty || (!paused && t - render > (scene.soft ? 100 : 33)))) {
    drawScene();
    render = t;
  }
  if (t - paint >= 190) {
    drawAll();
    paint = t;
  }
  requestAnimationFrame(tick);
}
try {
  setup();
  new ResizeObserver(resize).observe($('stage'));
  requestAnimationFrame(tick);
} catch (err) {
  $('boot').textContent = 'Could not initialise the fleet. ' + err.message;
  throw err;
}
