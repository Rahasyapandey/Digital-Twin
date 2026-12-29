import { icon } from './icons.js';
import { activeBranch, describeFrame, n, deg, speed, heading, D } from './trace-values.js';
import { drawField, drawMechanism } from './trace-draw.js';
import { pickComponent } from './hardware.js';
const $ = (id) => document.getElementById(id);
function put(id, t) {
  if ($(id).textContent !== t) $(id).textContent = t;
}
const forcingLabel = (x) =>
  ['Route', 'Curve', 'Arrival', 'Traffic'].includes(x) ? x + ' limit' : x;
const stageNames = ['Sensor input', 'Processing', 'Decision', 'Actuation', 'Feedback'];
const stages = ['signal', 'locate', 'control', 'wrench', 'activity'];
function group(name, options) {
  return (
    '<div class="tfSwitch">' +
    options
      .map(
        ([val, label, ic]) =>
          '<button data-' + name + '="' + val + '">' + (ic ? icon(ic) : '') + label + '</button>',
      )
      .join('') +
    '</div>'
  );
}
export function flowMarkup() {
  return `<div id="tfBar">
 ${group('board', [
   ['trace', 'Decision flow', 'control'],
   ['machine', '3D hardware', 'box'],
 ])}
 <div id="tfControls"><span id="tfStatus"></span>${group('track', [
   ['auto', 'Auto'],
   ['steer', 'Steering'],
   ['drive', 'Speed & brake'],
   ['lift', 'Hoist'],
 ])}</div>
 <div id="tfHwMsg" hidden>Choose a component to inspect its frame data.</div>
 </div>
 <section id="tfFlow">
  <div id="tfSteps" aria-label="Select a stage to pause and trace one frame">
   ${stageNames.map((name, i) => `<button data-stage="${i}"><i>${icon(stages[i])}</i><div><span>0${i + 1} · ${name}</span><strong id="tfS${i}"></strong></div>${i < 4 ? icon('next') : ''}</button>`).join('')}
  </div>
  <div class="tfBody">
   <section class="panel tfField">
    <div class="tfHeader"><h2>${icon('focus')} Sensor view</h2>${group('range', [
      ['path', 'Route'],
      ['scan', 'Scan'],
    ])}</div>
    <canvas id="tfMap" aria-label="Recorded sensor beams and route, truck facing up"></canvas>
    <div class="tfLegend"><span>LiDAR</span><span>Radar</span><span id="tfRed">Candidate</span><small id="tfAge"></small></div>
    <div id="tfInputs" class="tfFacts"></div>
   </section>
   <section class="panel tfWhy">
    <div class="tfHeader"><span id="tfStageName"></span><button id="tfCode">View code ${icon('out')}</button></div>
    <h3 id="tfTitle"></h3><p id="tfReason"></p>
    <div id="tfCalc"></div>
    <div class="tfStageNav"><button id="tfPrevious" class="csBtn" aria-label="Previous step">${icon('next')}</button><span id="tfPosition"></span><button class="csBtn" id="tfNext"></button></div>
   </section>
   <section class="panel tfPlant">
    <div class="tfHeader"><h2 id="tfMachine"></h2><button id="tfOpen">Inspect 3D ${icon('box')}</button></div>
    <canvas id="tfRig" aria-label="Actuator diagram based on the recorded frame"></canvas>
    <div id="tfMeters"></div><div id="tfOutputs" class="tfFacts"></div>
   </section>
  </div>
  <section class="panel tfLoop">
   <div class="tfHeader"><h2>${icon('restart')} Closed-loop feedback</h2><small id="tfSequence">Previous output → Current input → New output</small><span id="tfVerdict"></span><button class="csBtn" id="tfVerify">Check next input ${icon('arrow')}</button></div>
   <div id="tfCompare"></div>
  </section>
 </section>`;
}
let board = 'trace',
  choice = 'auto',
  stage = 2,
  range = 'auto',
  frame,
  calc,
  branch;
const choose = (key, val) =>
  document
    .querySelectorAll('[data-' + key + ']')
    .forEach((el) => el.setAttribute('aria-pressed', String(el.dataset[key] === String(val))));
function setBoard(value) {
  board = value;
  $('tfFlow').hidden = $('tfControls').hidden = board === 'machine';
  $('tfHardware').hidden = $('tfHwMsg').hidden = board === 'trace';
  choose('board', board);
}
export function resetFlow(trigger) {
  stage = 2;
  range = 'auto';
  choice = ['Left', 'Right', 'Straight'].includes(trigger)
    ? 'steer'
    : ['Brake', 'Stop', 'Accelerate', 'Slow', 'No route'].includes(trigger)
      ? 'drive'
      : 'auto';
}
export function bindFlow({ pauseFrame, refresh, viewCode, next }) {
  setBoard(board);
  $('control').addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    if (d.board) {
      setBoard(d.board);
      refresh();
      return;
    }
    if (d.track) {
      choice = d.track;
      stage = 2;
      range = 'auto';
      refresh();
      return;
    }
    if (d.range) {
      range = d.range;
      refresh();
      return;
    }
    if (d.stage !== undefined) {
      stage = +d.stage;
      pauseFrame();
      return;
    }
    if (button.id === 'tfNext') {
      if (stage === 4) {
        stage = 0;
        next();
      } else {
        stage++;
        pauseFrame();
      }
    }
    if (button.id === 'tfPrevious') {
      stage = Math.max(0, stage - 1);
      pauseFrame();
    }
    if (button.id === 'tfVerify') {
      stage = 4;
      next();
    }
    if (button.id === 'tfCode') {
      pauseFrame();
      viewCode(calc.proof);
    }
    if (button.id === 'tfOpen') {
      pauseFrame();
      setBoard('machine');
      refresh();
      pickComponent(
        branch === 'steer'
          ? 'steer'
          : branch === 'lift'
            ? 'lift'
            : frame.control.brake
              ? 'brake'
              : 'drive',
      );
    }
  });
  const repaint = () => {
    if (frame && board === 'trace') paint(frame);
  };
  const size = new ResizeObserver(repaint);
  size.observe($('tfMap'));
  size.observe($('tfRig'));
}
function paint(f) {
  const scan = range === 'scan' || (range === 'auto' && branch === 'drive' && !f.control.holding);
  choose('range', scan ? 'scan' : 'path');
  drawField($('tfMap'), f, scan);
  drawMechanism($('tfRig'), f, branch);
}
function pairs(rows) {
  return rows.map(([k, v]) => '<div><span>' + k + '</span><b>' + v + '</b></div>').join('');
}
function rows(id, html) {
  if ($(id)._html !== html) {
    $(id)._html = html;
    $(id).innerHTML = html;
  }
}
function meter(label, value, level, color, split = false) {
  const width = Math.min(1, Math.abs(level)) * (split ? 50 : 100),
    left = split ? (level >= 0 ? 50 : 50 - width) : 0;
  return (
    '<div class="tfGauge"><span>' +
    label +
    '</span><div class="' +
    (split ? 'tfSplit' : '') +
    '"><i style="left:' +
    left +
    '%;width:' +
    width +
    '%;background:' +
    color +
    '"></i></div><b style="color:' +
    color +
    '">' +
    value +
    '</b></div>'
  );
}
function compare(prev, f, mode) {
  const c = f.control,
    o = c.obs,
    p = f.after,
    b = f.mechanism.hoist;
  const feedback = f.checks.feedback;
  put(
    'tfVerdict',
    feedback === null
      ? 'First frame · awaiting next input'
      : !prev
        ? 'Previous frame outside history · recorded check ' + (feedback ? 'passed' : 'failed')
        : feedback
          ? 'Frame ' + (f.tick - 1) + ' output matches frame ' + f.tick + ' input'
          : 'Feedback mismatch · inspect frame',
  );
  $('tfVerdict').className = feedback === false ? 'failed' : feedback === null ? 'initial' : '';
  const fmt = (x) => deg(x * D, 4),
    v = (x) => speed(x, 4),
    a = (x) => n(x, 5) + '°',
    lift = (x) => n(x * 1000, 3) + ' mm';
  const last = prev?.after;
  const list =
    mode === 'lift'
      ? [
          ['Ram stroke', prev && lift(prev.mechanism.hoist.stroke), lift(b.before), lift(b.stroke)],
          ['Bed angle', last && a(last.bed * 48), a(f.bedBefore * 48), a(p.bed * 48)],
          [
            'Payload',
            last && n(last.cargo * f.mechanism.capacity, 3) + ' t',
            n(f.cargoBefore * f.mechanism.capacity, 3) + ' t',
            n(p.cargo * f.mechanism.capacity, 3) + ' t',
          ],
        ]
      : [
          ['Wheel angle', last && fmt(last.steer), fmt(o.steer), fmt(p.steer)],
          ['Heading', last && a(heading(last)), a(o.heading), a(heading(p))],
          ['Speed', last && v(last.speed), v(o.speed), v(p.speed)],
        ];
  rows(
    'tfCompare',
    list
      .map(
        ([label, old, input, out]) =>
          '<div><span>' +
          label +
          '</span><div><b>' +
          (old || '—') +
          '</b><small>→</small><b>' +
          input +
          '</b><small>→</small><strong>' +
          out +
          '</strong></div></div>',
      )
      .join(''),
  );
}
export function drawFlow(f, prev, paused, review) {
  frame = f;
  if (board === 'machine') return false;
  branch = activeBranch(f, choice);
  const c = f.control,
    o = c.obs,
    s = o.evidence,
    p = f.after,
    h = f.mechanism,
    b = h.hoist,
    v = c.actuation,
    motor = v.servo;
  const steer = branch === 'steer',
    lift = branch === 'lift';
  const percent = (x) => n(x, 1) + '%',
    mm = (x) => n(x * 1000, 2) + ' mm',
    headingText = (x) => n(x, 2) + '°';
  const action = c.brake ? (o.speed ? 'Brake' : 'Hold') : c.throttle ? 'Drive' : 'Coast';
  calc = describeFrame(f, stage, branch);
  choose('stage', stage);
  choose('track', choice);
  put(
    'tfStatus',
    f.truck + ' · ' + (review ? 'Replay' : paused ? 'Paused' : 'Live') + ' · Simulated at 60 Hz',
  );
  const summaries = steer
    ? [
        'IMU · ' + n(o.heading, 5) + '°',
        deg(c.error, 3) + ' error',
        c.turn + ' · ' + deg(c.steer * D),
        deg(p.steer * D, 3) + ' wheel',
        'IMU · ' + n(heading(p), 5) + '°',
      ]
    : lift
      ? [
          mm(b.before),
          mm(b.target) + ' target',
          b.valve > 0 ? 'Extend' : b.valve < 0 ? 'Return' : 'Closed',
          n(b.rpm, 0) + ' rpm',
          headingText(p.bed * 48) + ' bed',
        ]
      : [
          speed(o.speed),
          forcingLabel(c.limiting),
          action + ' · ' + percent(c.brake || c.throttle),
          v.brake ? n(v.brakeBar, 1) + ' bar' : n(v.motorNm, 1) + ' N·m',
          speed(p.speed, 3),
        ];
  summaries.forEach((str, i) => put('tfS' + i, str));
  put('tfStageName', stageNames[stage] + ' · #' + f.tick);
  put('tfTitle', calc.title);
  put('tfReason', calc.why);
  rows('tfCalc', pairs(calc.rows));
  put('tfPosition', 'Step ' + (stage + 1) + ' of 5');
  $('tfPrevious').disabled = !stage;
  rows('tfNext', (stage === 4 ? 'Next frame' : 'Next step') + ' ' + icon('arrow'));
  put('tfAge', n(f.scanAge * 1000, 1) + ' ms old');
  rows(
    'tfInputs',
    pairs([
      ['IMU heading', headingText(o.heading)],
      ['Wheel encoder', speed(o.speed)],
      ['LiDAR centre', n(s.central.front) + ' m'],
      ['Radar centre', n(s.central.radar) + ' m'],
    ]),
  );
  put('tfMachine', steer ? 'Steering servo' : lift ? 'Hydraulic lift' : 'Drive & brakes');
  const gold = 'var(--gold)',
    cyan = 'var(--cyan)';
  rows(
    'tfMeters',
    steer
      ? meter('Request', deg(c.steer * D, 3), c.steer / 0.86, gold, true) +
          meter('Applied', deg(p.steer * D, 3), p.steer / 0.86, cyan, true)
      : lift
        ? meter('Valve', percent(b.valve), b.valve / 100, gold, true) +
          meter('Angle', headingText(p.bed * 48), p.bed, cyan)
        : meter('Throttle', percent(c.throttle), c.throttle / 100, 'var(--mint)') +
          meter('Brake', percent(c.brake), c.brake / 100, 'var(--red)'),
  );
  rows(
    'tfOutputs',
    pairs(
      steer
        ? [
            ['Wheel movement', deg(v.change * D, 4)],
            ['Remaining error', deg((c.steer - p.steer) * D, 4)],
            ['Travel', mm(f.travel)],
            ['Yaw change', deg((c.deltaYaw || 0) * D, 5)],
          ]
        : lift
          ? [
              ['Oil flow', n(b.flow, 1) + ' L/min'],
              ['Ram travel', mm(b.stroke - b.before)],
              ['Bed request', headingText(b.reference * 48)],
              ['Payload', n(p.cargo * h.capacity) + ' t'],
            ]
          : [
              ['Speed target', speed(c.target)],
              ['Measured', speed(p.speed, 3)],
              ['Net acceleration', n(p.acc / 10, 3, true) + ' m/s²'],
              ['Wheel speed', n(h.wheel.rpm) + ' rpm'],
            ],
    ),
  );
  compare(prev, f, branch);
  paint(f);
  return true;
}
