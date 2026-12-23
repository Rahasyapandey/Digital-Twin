import { bayOwner } from './engine/traffic.js';
import { bayEdges, routeMetres } from './planning/destination.js';
import { drawLoop } from './ui/control-loop.js';
import { createRoadMask } from './world/road-mask.js';
import {
  newFleet,
  advance,
  assignDestination,
  releaseDestination,
  destinationIssue,
  requestStop,
  status,
  rock,
  csv,
} from './engine/fleet.js';
import { wheels, locations, clock, format } from './engine/catalog.js';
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
  index = 0,
  tab = 'twin',
  mode = 'truck',
  pinned = 'steer',
  hovered = '',
  hoverPos,
  markers = true;
let scene,
  anchors = [],
  toastTimer,
  serviceKey = '',
  logKey = '';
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
  return (
    format(c, values[id]) + (Number.isFinite(values[id]) ? ' <small>' + c.unit + '</small>' : '')
  );
};
const degree = (asset) =>
  asset.run.truck.parked || asset.run.truck.state === 'held' || asset.run.truck.block
    ? 'warn'
    : 'ok';
const state = status;
const option = (id, label) => '<option value="' + id + '">' + label + '</option>';
const stations = {
  LOAD: 'load',
  CRUSHER: 'dump',
  START: 'start',
  NORTH: 'north',
  EAST: 'east',
  SOUTH: 'south',
  WEST: 'west',
};
function drawDispatch() {
  const select = $('destination');
  const goal = a.pending || a.mission;
  const locked = !!goal || a.request;
  const t = a.run.truck;
  const merging = t.leaving || t.mergeWait;
  const selected = goal || (a.request ? t.route[0]?.bay?.toLowerCase() : a.draft) || '';
  const placeholder = a.request ? 'Next free bay' : merging ? 'Rejoining…' : 'Choose stop';
  if (select.options[0].textContent !== placeholder) select.options[0].textContent = placeholder;
  for (const opt of select.options) {
    const edge = bayEdges[opt.value];
    if (!edge) continue;
    const owner = bayOwner(fleet, edge);
    const busy = owner && owner !== a;
    const closed = edge.name === 'main' && fleet.rock;
    const label = locations[opt.value] + (busy ? ' · ' + owner.p.id : closed ? ' · Closed' : '');
    if (opt.textContent !== label) opt.textContent = label;
    opt.disabled = !!busy || closed;
  }
  if (select.value !== selected) select.value = selected;
  select.disabled = locked || !!merging;
  $('sendTruck').hidden = locked;
  $('releaseTruck').hidden = !locked;
  $('releaseTruck').title = 'Release ' + a.p.id + ' to automatic hauling';
  const issue = selected && destinationIssue(a, selected);
  $('sendTruck').disabled = !selected || !!issue;
  $('sendTruck').title = issue || 'Send ' + a.p.id + ' and hold until release';
}
function chooseDestination(destination) {
  a.draft = destination;
  drawDispatch();
  if (!destination) return;
  const where = locations[destination];
  notify(
    bayEdges[destination]
      ? 'Send ' + a.p.id + ' to ' + where + ' and hold until release.'
      : where + ' is a shared stop. Other trucks may wait until release.',
  );
}
function sendTruck() {
  const goal = $('destination').value;
  if (!goal) return;
  const issue = destinationIssue(a, goal);
  if (issue) return notify(issue);
  const result = assignDestination(a, goal);
  dirty = true;
  notify(
    a.p.id + ' → ' + locations[goal] + ' · ' + result + (paused ? ' · Simulation paused' : ''),
  );
  drawAll();
}
$('releaseTruck').onclick = () => {
  if (!releaseDestination(a)) return;
  dirty = true;
  notify(a.p.id + ' released · Auto haul' + (paused ? ' · Simulation paused' : ''));
  drawAll();
};
$('sendTruck').onclick = sendTruck;
$('destination').onchange = (e) => chooseDestination(e.target.value);
const metricList = ['speed', 'steer', 'payload', 'fuel'];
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
        { speed: 'Speed', payload: 'Payload', fuel: 'Fuel level', steer: 'Steering' }[id] +
        '</span><div></div><canvas></canvas></button>',
    )
    .join('');
  $('group').innerHTML =
    option('', 'All groups') +
    [...new Set(a.channels.map((c) => c.group))].map((g) => option(g, g)).join('');
  $('num').textContent = fleet.assets.reduce((n, b) => n + b.channels.length, 0);
  select(0);
  view('mine');
  $('boot').remove();
}
function select(i) {
  index = i;
  a = fleet.assets[i];

  dirty = true;
  $('unit').textContent = $('target').textContent = a.p.id;
  $('sub').textContent = a.p.name + '  ·  ' + a.p.cap + ' t capacity';
  if (!channel(pinned)) pinned = 'steer';
  serviceKey = logKey = '';
  hovered = '';
  scene.set(index, mode);
  if (tab === 'data') makeRows();
  drawAll();
}
function switchTab(id) {
  tab = id;
  document.querySelector('main').classList.toggle('dashboard', id === 'twin');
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
  if (Object.hasOwn(stations, id)) {
    const issue = destinationIssue(a, stations[id]);
    if (issue) return notify(issue);
    chooseDestination(stations[id]);
    return;
  }
  if (id.startsWith('truck')) {
    select(Number(id[5]));
    return;
  }
  if (!channel(id)) return;
  pinned = id;
  hovered = '';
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
    'ok',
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
        p.visible &&
        p.x > 0 &&
        p.x < $('stage').clientWidth &&
        p.y > 0 &&
        p.y < $('stage').clientHeight,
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
      const truck = id.startsWith('truck');
      el.className =
        (pt.label ? (truck ? 'flag' : 'station') : 'spot') +
        ' ' +
        (id === pinned || id === 'truck' + index ? 'chosen ' : '') +
        (truck ? degree(fleet.assets[Number(id[5])]) : id === 'rock' ? 'bad' : '');
      if (Object.hasOwn(stations, id)) {
        el.classList.add('selectGoal');
        el.classList.toggle(
          'activeGoal',
          stations[id] === (a.pending || a.mission || a.run.truck.target),
        );
        if (bayEdges[stations[id]]) {
          el.classList.add('bayPin');
          const dx = pt.stand.x - x,
            dy = pt.stand.y - y;
          el.style.setProperty('--line-angle', Math.atan2(dy, dx) + 'rad');
          el.style.setProperty('--line-length', Math.hypot(dx, dy) + 'px');
          el.style.setProperty('--line-start', Math.abs(dx) > Math.abs(dy) ? '34px' : '10px');
          const owner = bayOwner(fleet, bayEdges[stations[id]]);
          el.classList.toggle('reserved', !!owner && owner !== a);
        }
        el.title =
          destinationIssue(a, stations[id]) ||
          'Choose ' + locations[stations[id]] + ' for ' + a.p.id;
      }
      el.style.left = x + 'px';
      el.style.top = y + 'px';
      used.add(el);
    }
  for (const el of [...$('pins').children]) if (!used.has(el)) el.remove();
  tooltip();
  dirty = false;
}
function drawController() {
  const t = a.run.truck;
  drawLoop(a, fleet, paused);
  drawDispatch();
  const btn = $('parkTruck');
  const locked = !!(a.pending || a.mission || a.request);
  btn.disabled = !locked && !!(t.leaving || t.mergeWait);
  const label = locked
    ? 'Release ' + a.p.id
    : t.leaving
      ? 'Rejoining road'
      : t.mergeWait
        ? 'Waiting to merge'
        : 'Stop ' + a.p.id + ' at next bay';
  btn.classList.toggle('release', locked);
  if (btn.textContent !== label) btn.innerHTML = icon(locked ? 'play' : 'park') + label;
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
    const mission = b.pending || b.mission;
    el.querySelector('.unitType').textContent = mission
      ? (b.pending ? 'Queued → ' : b.arrival ? 'At ' : 'Going to ') + locations[mission]
      : b.p.name;
    el.title = b.p.name + ' · ' + locations[mission || b.run.truck.target];
    el.querySelector('.capacity').innerHTML =
      'Payload <strong>' + b.values.payload.toFixed(1) + ' / ' + b.p.cap + ' t</strong>';
    el.querySelector('.bar b').style.width = b.values.util + '%';
  });
  map($('mini'), fleet, index);
}
function routeLabel(asset) {
  const { pending, mission, arrival, request } = asset;
  const t = asset.run.truck;
  if (pending) return 'After service · ' + locations[pending];
  if (arrival) return locations[mission] + ' · Awaiting release';
  if (t.mergeWait) return 'Waiting to rejoin · ' + locations[t.target];
  if (request && !t.route[0]?.bay) return 'Stop · Next free bay';
  if (t.parked) return t.route[0].bay + ' bay · Awaiting release';
  const dest = request ? t.route[0].bay + ' bay' : locations[t.target];
  const distance = t.route.length ? ' · ' + routeMetres(t).toFixed(1) + ' m' : '';
  return (mission || request ? 'Assigned · ' : 'Auto · ') + dest + distance;
}
function drawTwin() {
  $('sub').textContent =
    mode === 'truck' ? a.p.name + '  ·  ' + a.p.cap + ' t capacity' : routeLabel(a);
  $('state').textContent = state(a);
  $('state').className = 'pill ' + degree(a);
  $('rock').innerHTML = icon('rock') + (fleet.rock ? 'Clear rock' : 'Block main lane');
  for (const el of all('#metrics [data-metric]')) {
    const id = el.dataset.metric;
    el.querySelector('div').innerHTML = value(id);
    const canvas = el.querySelector('canvas');
    chart(
      canvas,
      a,
      id,
      true,
      id === 'fuel' ? '#50e0b4' : id === 'payload' ? '#ffbc36' : '#57caff',
    );
  }
  tooltip();
}
function drawChart() {
  const c = channel(pinned);
  $('trace-icon').innerHTML = icon(wheels[pinned] ? 'tire' : 'chart');
  $('metric').textContent = c.name;
  $('source').textContent = a.p.id + '  /  ' + c.group + '  ·  5 Hz';
  $('reading').innerHTML = value(pinned);
  if (pinned === 'steer' || pinned === 'speed') {
    $('source').innerHTML =
      a.p.id +
      ' &nbsp; <span class="info">Actual</span> / <span class="warn">Command</span> · 5 Hz';
  }
  chart($('chart'), a, pinned);
}
function makeRows() {
  const q = $('search').value.toLowerCase().trim(),
    group = $('group').value;
  const rows = a.channels.filter(
    (c) =>
      (!group || c.group === group) &&
      (c.name + ' ' + c.unit + ' ' + c.group).toLowerCase().includes(q),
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
    row.cells[2].innerHTML = value(id);
    const r = row.getBoundingClientRect();
    if (r.bottom >= box.top && r.top <= box.bottom) chart(row.querySelector('canvas'), a, id, true);
  }
}
const stat = (title, val) => '<div><span>' + title + '</span><strong>' + val + '</strong></div>';
function drawCare() {
  const list = ['coolant', 'brake', 'vib', 'hyd', 'fl', 'fr', 'ml', 'mr', 'rl', 'rr'].filter((k) =>
    channel(k),
  );
  const id = list.includes(pinned) ? pinned : 'coolant';
  $('careStatus').textContent = 'Simulated';
  $('careStatus').className = 'pill ok';
  $('careSub').textContent = a.p.id + ' · ' + a.p.name + ' · ' + state(a);
  $('summary').innerHTML =
    stat('Trips', a.trips) +
    stat('Delivered', a.delivered.toFixed(1) + ' t') +
    stat('Travel', value('distance')) +
    stat('Fuel', value('fuel'));
  if (serviceKey !== id + a.p.id) {
    serviceKey = id + a.p.id;
    $('prediction').innerHTML =
      '<h2>' +
      icon('chart') +
      channel(id).name +
      '</h2><div class="summ" id="compare"></div><canvas id="pred"></canvas><div id="explain">The 5-second estimate extends the last 8 seconds of simulated readings using a linear fit.</div>';
    $('service').innerHTML = list
      .map(
        (k) =>
          '<article><button data-probe="' +
          k +
          '">' +
          channel(k).name +
          icon('next') +
          '</button><strong id="condition-' +
          k +
          '"></strong></article>',
      )
      .join('');
  }
  for (const k of list) $('condition-' + k).innerHTML = value(k);
  const fit = forecast(a, id);
  $('compare').innerHTML =
    stat('Current', value(id)) +
    stat('Minimum · 8 s', value(id, { [id]: fit.min })) +
    stat('Maximum · 8 s', value(id, { [id]: fit.max })) +
    stat('Estimate · +5 s', value(id, { [id]: fit.next }));
  chart($('pred'), a, id);
}
function drawAll() {
  drawFleet();
  drawController();
  drawChart();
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
  if (d.channel || el.closest('tr[data-channel]')) pin(el.closest('tr').dataset.channel);
  if (d.metric) pin(d.metric);
  if (d.probe) {
    pinned = d.probe;
    drawCare();
  }
});
$('parkTruck').onclick = () => {
  if (a.mission || a.pending || a.request) return $('releaseTruck').click();
  requestStop(a);
  drawAll();
  if (paused) notify('Resume the simulation to run the command');
};
$('math').onclick = () => {
  const reveal = $('equations').hidden;
  $('equations').hidden = !reveal;
  $('math').setAttribute('aria-expanded', String(reveal));
  $('math').querySelector('span').textContent = reveal ? 'Hide maths' : 'Show maths';
  drawController();
  if (reveal) $('equations').scrollIntoView({ block: 'nearest' });
};
$('rock').onclick = () => {
  if (!rock(fleet))
    notify(
      bayOwner(fleet, bayEdges.south)
        ? 'South bay is reserved. Keep its approach clear.'
        : 'Truck on the main approach. Wait for the lane to clear.',
    );
  dirty = true;
  drawAll();
};
$('search').oninput = $('group').onchange = makeRows;
$('table').onscroll = drawRows;
function pause(value) {
  paused = value;
  dirty = true;
  buffer = 0;
  $('pause').innerHTML = icon(paused ? 'play' : 'pause');
  $('pause').setAttribute('aria-label', paused ? 'Resume simulation' : 'Pause simulation');
  $('stream').classList.toggle('paused', paused);
  $('live').textContent = paused ? 'PAUSED' : 'SIM LIVE';
  drawAll();
}
$('pause').onclick = () => pause(!paused);
$('step').onclick = () => {
  $('catch').value = '';
  if (!paused) pause(true);
  advance(fleet);
  dirty = true;
  drawAll();
};
$('catch').onchange = () => {
  if ($('catch').value && paused) pause(false);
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
      if ($('catch').value === a.frame.action) {
        $('catch').value = '';
        pause(true);
        break;
      }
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
