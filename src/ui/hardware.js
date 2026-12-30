import { mechanicalView } from '../view/mechanic.js';
import { modules, labels, readings, describe } from './components.js';
import { clamp } from '../shared/math.js';
import { verifyHardware, designs, pulses, pistonArea } from '../control/mechanisms.js';
import { wheels, wheelIds, phase } from '../engine/catalog.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const set = (id, s) => {
  const el = $(id);
  if (el.textContent !== String(s)) el.textContent = s;
};
const entries = Object.entries(modules);
const n = (x, i = 1) => x.toFixed(i);
const buttons = (from, to) =>
  entries
    .slice(from, to)
    .map(
      ([key, [name, ico]]) =>
        '<button data-hw="' +
        key +
        '">' +
        icon(ico) +
        '<span>' +
        name +
        '</span><b id="read-' +
        key +
        '"></b></button>',
    )
    .join('');
export function hardwareMarkup() {
  return `<div class="mhLayout" id="machine">
<section class="panel mhList">
 <div class="mhSeg"><button data-list="0">Actuators</button><button data-list="1">Sensors</button></div>
 <div id="actList">${buttons(0, 7)}${buttons(8, 9)}</div>
 <div id="sensList" hidden>${buttons(7, 8)}${buttons(9)}</div>
 <button id="mhChecks" title="Review hardware calculations"></button>
</section>
<section class="panel mhHero">
 <div class="mhHead"><div><h2 id="mhName"></h2><span id="mhModel"></span></div>
 <div class="mhSeg"><button data-cut="0">Exterior</button><button data-cut="1">Cutaway</button></div></div>
 <div id="mhStage">
 <canvas id="mhCanvas" aria-label="Selected 3D truck. Drag to orbit. Select the truck parts or use the component list."></canvas>
 <svg class="mhWires" aria-hidden="true"></svg>
 ${Array.from({ length: 6 }, () => '<button class="mhPin"></button>').join('')}
 </div>
 <div class="mhBar"><span id="mhState"></span>
 <div class="mhTools">${[
   ['pins', 'focus', 'Toggle component labels'],
   ['side', 'truck', 'Side view'],
   ['rear', 'flip', 'Rear view'],
   ['out', 'minus', 'Zoom out'],
   ['in', 'plus', 'Zoom in'],
   ['reset', 'restart', 'Reset 3D view'],
 ]
   .map(
     ([a, b, c]) =>
       '<button title="' +
       c +
       '" aria-label="' +
       c +
       '" data-cam="' +
       a +
       '">' +
       icon(b) +
       '</button>',
   )
   .join('')}</div></div>
 <div class="mhMetrics">${['Speed', 'Wheel angle', 'Brake', 'Payload'].map((name, i) => '<div><span>' + name + '</span><strong id="mhMet' + i + '"></strong></div>').join('')}</div>
</section>
<section class="panel mhDetail">
 <div class="mhTitle"><span id="mhRef"></span><span id="mhPhase"></span></div>
 <h2 id="mhTitle"></h2>
 <div class="mhSteps">${[0, 1, 2, 3].map((i) => '<div class="mhStep"><i>' + (i + 1) + '</i><div><span id="mhStep' + i + '"></span><b id="mhVal' + i + '"></b></div><p id="mhText' + i + '"></p></div>').join('')}</div>
 <button class="csBtn" id="mhRun">Simulate this part →</button><button class="mhSource" id="mhSource">${icon('control')} View code and frame data ${icon('arrow')}</button>
</section>
</div>
<div class="mhBottom">
 <section class="panel mhGraph"><div class="csHead"><h2>${icon('activity')}<span id="mhGraphTitle"></span></h2><div id="mhLegend"></div></div>
 <canvas id="mhPlot" aria-label="Recorded component history up to this frame"></canvas>
 <div class="mhGraphFooter"><span id="mhPeriod"></span><span id="mhUnits"></span><span id="mhEnd"></span></div></section>
 <section class="panel mhAxles"><div class="csHead"><h2>${icon('tire')}Wheel feedback</h2><span id="axleLabel"></span></div>
 <div class="mhScroll"><div class="mhRow mhHdr"><span>Wheel</span><span>rpm</span><span>Steer</span><span>Drive N·m</span><span>Brake N·m</span><span>Tyre psi</span></div>
 <div id="wheelRows"></div></div></section>
</div>`;
}
let drawing,
  current,
  cut = false,
  pins = true,
  key = 'steer',
  wheel = 'fl',
  camera,
  axles = 0;
const sensor = (k) => k === 'wheel' || entries.findIndex(([id]) => id === k) > 8;
export const currentPart = () => key;
export function pickComponent(id, w) {
  if (!modules[id]) return;
  key = id;
  if (w) wheel = w;
  if (current) drawHardware(...current);
}
export function bindHardware(showCode) {
  $('machine').addEventListener('click', (e) => {
    const el = e.target.closest('button');
    if (!el) return;
    const d = el.dataset;
    if (d.hw || d.pick) return pickComponent(d.hw || d.pick);
    if (d.list) return pickComponent(+d.list ? 'wheel' : 'steer');
    if (el.id === 'mhChecks') return showCode('actuator');
    if (el.id === 'mhSource') return showCode(modules[key][2]);
    if (d.cut) cut = !!+d.cut;
    if (d.cam === 'pins') pins = !pins;
    else if (d.cam) camera = d.cam;
    if (current) drawHardware(...current);
  });
  $('wheelRows').onclick = (e) => {
    const row = e.target.closest('[data-wheel]');
    if (row) pickComponent('wheel', row.dataset.wheel);
  };
}
const curves = {
  steer: [
    'Steering angle',
    '°',
    'Request',
    'Applied',
    (f) => [(f.control.steer * 180) / Math.PI, (f.after.steer * 180) / Math.PI],
  ],
  drive: [
    'Travel speed',
    'km/h',
    'Target',
    'Measured',
    (f) => [f.control.target * 0.36, f.after.speed * 0.36],
  ],
  brake: ['Pedal commands', '%', 'Brake', 'Throttle', (f) => [f.control.brake, f.control.throttle]],
  pump: ['Pump speed', 'rpm', '', 'Rotor', (f) => [null, f.mechanism.hoist.rpm]],
  valve: ['Valve position', '%', '', 'Opening', (f) => [null, f.mechanism.hoist.valve]],
  lift: [
    'Lift cylinders',
    'mm',
    'Target',
    'Travel',
    (f) => [f.mechanism.hoist.target * 1000, f.mechanism.hoist.stroke * 1000],
  ],
  bed: [
    'Bed angle',
    '°',
    'Target',
    'Hinge',
    (f) => [f.mechanism.hoist.reference * 48, f.after.bed * 48],
  ],
  wheel: ['Wheel rotation', 'rpm', '', 'Wheel', (f) => [null, f.mechanism.wheel.rpm]],
  engine: ['Engine speed', 'rpm', '', 'Estimate', (f) => [null, f.readings.rpm]],
  gps: ['Local position', 'm', 'East', 'South', (f) => [f.after.x / 10, f.after.y / 10]],
  imu: ['Heading', '°', 'Bearing', 'IMU', (f) => [f.control.bearing, f.control.obs.heading]],
  lidar: ['LiDAR range', 'm', 'Front', 'Rear', (f) => [f.readings.lidar, f.readings.rear]],
  radar: ['Forward range', 'm', 'LiDAR', 'Radar', (f) => [f.readings.lidar, f.readings.radarD]],
  perception: [
    'Perception',
    'rays',
    '',
    'Candidates',
    (f) => [null, f.control.obs.evidence.candidates],
  ],
  payload: ['Material in bed', 't', '', 'Payload', (f) => [null, f.readings.payload]],
};
function plot(a, f) {
  const [title, units, cmd, actual, read] = curves[key] || curves.drive;
  set('mhGraphTitle', title);
  set('mhUnits', units + ' · 60 Hz');
  set('mhEnd', 'Frame ' + f.tick);
  const canvas = $('mhPlot'),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const ratio = Math.min(2, devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const g = canvas.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  const end = f.tick - a.frames[0].tick;
  const values = a.frames.slice(Math.max(0, end - 239), end + 1).map(read);
  if (!values.length) return;
  const all = values.flat().filter(Number.isFinite);
  const low = Math.min(0, ...all),
    high = Math.max(1, ...all);
  const X = (i) => w - 9 - ((values.length - 1 - i) * (w - 59)) / 239;
  const Y = (v) => h - 12 - ((v - low) / (high - low)) * (h - 26);
  if ($('mhLegend').dataset.k !== key) {
    $('mhLegend').innerHTML =
      (cmd ? '<span>' + cmd + '</span>' : '') + '<span>' + actual + '</span>';
    $('mhLegend').dataset.k = key;
  }
  set('mhPeriod', 'Last ' + n((values.length - 1) / 60, 2) + ' s');
  g.textAlign = 'right';
  g.font = '10px Inter, sans-serif';
  g.fillStyle = '#98afbe';
  for (let i = 0; i < 3; i++) {
    const v = low + ((high - low) * i) / 2,
      y = Y(v);
    g.fillText(n(v, Math.abs(v) >= 100 ? 0 : 1), 39, y + 3);
    g.fillStyle = '#273846';
    g.fillRect(48, y, w - 55, 1);
    g.fillStyle = '#98afbe';
  }
  for (let j = 0; j < 2; j++) {
    if (!j && !cmd) continue;
    g.strokeStyle = g.fillStyle = j ? '#58def3' : '#ffc14c';
    g.lineWidth = j ? 2 : 1.6;
    g.setLineDash(j ? [] : [5, 4]);
    g.beginPath();
    values.forEach((v, i) => g.lineTo(X(i), Y(v[j])));
    g.stroke();
    g.beginPath();
    g.arc(X(values.length - 1), Y(values.at(-1)[j]), 3.2, 0, Math.PI * 2);
    g.fill();
  }
  g.setLineDash([]);
}
function drawWheels(a, f) {
  const wheelKeys = wheelIds(a.p),
    v = f.control.actuation;
  if (axles !== a.p.axles) {
    axles = a.p.axles;
    set('axleLabel', axles + ' axles · select a wheel');
    $('wheelRows').innerHTML = wheelKeys
      .map(
        (id) =>
          '<button class="mhRow" data-wheel="' +
          id +
          '"><span>' +
          wheels[id] +
          '</span>' +
          '<span></span>'.repeat(5) +
          '</button>',
      )
      .join('');
  }
  [...$('wheelRows').children].forEach((row, i) => {
    const id = wheelKeys[i];
    row.setAttribute('aria-pressed', String(wheel === id && key === 'wheel'));
    const cells = [
      n(f.mechanism.wheel.rpm),
      id[0] === 'f' ? n((f.after.steer * 180) / Math.PI, 2) + '°' : 'Fixed',
      id[0] === 'r' ? n(v.motorNm * 18, 0) : '—',
      n(v.brakeNm, 0),
      n(f.readings[id]),
    ];
    cells.forEach((s, j) => {
      if (row.children[j + 1].textContent !== s) row.children[j + 1].textContent = s;
    });
  });
}
export function drawHardware(a, f, paused, review) {
  current = [a, f, paused, review];
  if (!wheelIds(a.p).includes(wheel)) wheel = 'fl';
  const isSensor = sensor(key),
    values = readings(f);
  $('actList').hidden = isSensor;
  $('sensList').hidden = !isSensor;
  for (const el of document.querySelectorAll(
    '#machine [data-list],#machine [data-cut],#machine [data-hw]',
  )) {
    const d = el.dataset;
    const yes = d.list ? !!+d.list === isSensor : d.cut ? !!+d.cut === cut : d.hw === key;
    if (el.getAttribute('aria-pressed') !== String(yes))
      el.setAttribute('aria-pressed', String(yes));
  }
  for (const [id, val] of Object.entries(values)) set('read-' + id, val);
  set('mhName', f.truck + '  ·  ' + a.p.name);
  set('mhModel', a.p.cap + ' t capacity  ·  ' + a.p.axles + ' axles  ·  Simulated');
  set('mhState', (phase[f.state] || f.state) + '  /  ' + f.control.action);
  $('mhState').title = f.control.reason;
  set('mhRef', (review ? 'Replay' : paused ? 'Paused' : 'Live') + '  ·  #' + f.tick);
  set('mhTitle', key === 'wheel' ? wheels[wheel] + ' encoder' : modules[key][0]);
  const [state, ...steps] = describe(f, key, wheel);
  set('mhPhase', state);
  steps.forEach(([label, val, words], i) => {
    set('mhStep' + i, label);
    set('mhVal' + i, val);
    set('mhText' + i, words);
  });
  const checks = Object.entries(verifyHardware(f)),
    failed = checks.filter(([, v]) => !v);
  set('mhChecks', failed.length ? 'Check ' + failed[0][0] : '✓  6 hardware checks passed');
  $('mhChecks').classList.toggle('alert', !!failed.length);
  $('mhChecks').title = checks
    .map(([k, v]) => labels[k === 'steering' ? 'steer' : k] + ' · ' + (v ? 'Passed' : 'Review'))
    .join('\n');
  [values.chassis, values.steer, values.brake, values.payload].forEach((v, i) =>
    set('mhMet' + i, v),
  );
  if (!drawing) drawing = mechanicalView($('mhCanvas'), pickComponent);
  drawing({ a, f, paused, key, wheel, cut, pins, camera, labels });
  camera = null;
  drawWheels(a, f);
  plot(a, f);
}

// Reconstruct a representative value for each group from the sampled inputs.
// The group verdict also includes the remaining interlocks in verifyHardware.
export function hardwareProof(f) {
  const h = f.mechanism,
    c = f.control,
    b = h.hoist,
    v = c.actuation,
    p = f.after,
    d = designs[h.kind];
  const x = c.obs.steer + clamp(((c.steer - c.obs.steer) * c.dt) / 0.1, -2.4 * c.dt, 2.4 * c.dt);
  const torque = c.brake || f.bedBefore ? 0 : (v.mass * d.radius * 1.9 * c.throttle) / 3600;
  const flow = b.permit
    ? clamp(((b.target - b.before) * 2 * pistonArea * 60000) / c.dt, -4320, 4320)
    : 0;
  const rows = [
    [
      'steer',
      'Steering',
      'Starting angle + rate-limited step',
      (x * 180) / Math.PI,
      (p.steer * 180) / Math.PI,
      '°',
      3,
    ],
    ['drive', 'Each motor', 'Requested force × radius ÷ 36', torque, v.motorNm, 'N·m', 2],
    [
      'brake',
      'Brake pressure',
      'Brake demand × 1.2 bar per %',
      c.brake * 1.2,
      v.brakeBar,
      'bar',
      2,
    ],
    [
      'wheel',
      'Encoder',
      'Full pulses from distance and wheel radius',
      Math.floor((p.odo / (20 * Math.PI * d.radius)) * pulses),
      h.wheel.count,
      'pulses',
      0,
    ],
    [
      'pump',
      'Valve flow',
      'Stroke error × piston area ÷ step time, limited by valve',
      flow,
      b.flow,
      'L/min',
      2,
    ],
    [
      'lift',
      'Each cylinder',
      'Previous stroke + oil volume ÷ combined area',
      (b.before + (b.flow * c.dt) / (60000 * 2 * pistonArea)) * 1000,
      b.stroke * 1000,
      'mm',
      3,
    ],
  ];
  const results = verifyHardware(f);
  return (
    '<table><caption>Hardware checks · Frame ' +
    f.tick +
    ' · 16.67 ms</caption><thead><tr><th>Component</th><th>Calculation</th><th>Expected</th><th>Recorded</th><th>Group</th></tr></thead><tbody>' +
    rows
      .map(([id, title, desc, expect, actual, u, k]) => {
        const ok = results[id === 'steer' ? 'steering' : id];
        const display = (x) => n(Math.abs(x) < 1e-7 ? 0 : x, k) + ' ' + u;
        return (
          '<tr><th>' +
          title +
          '</th><td>' +
          desc +
          '</td><td>' +
          display(expect) +
          '</td><td>' +
          display(actual) +
          '</td><td class="' +
          (ok ? 'pass' : 'alert') +
          '">' +
          (ok ? 'Pass' : 'Review') +
          '</td></tr>'
        );
      })
      .join('') +
    '</tbody></table>'
  );
}
