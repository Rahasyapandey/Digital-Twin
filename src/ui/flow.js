import { createRig } from '../view/rigs.js';
import { signalPath, labels } from './signal.js';
import { currentPart } from './hardware.js';
import { icon } from './icons.js';
import { chain, rigs } from './rig-signals.js';
const $ = (id) => document.getElementById(id);
const put = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};
const views = {
  truck: 'Full truck',
  scan: 'Sensor array',
  perception: 'Range returns',
  route: 'Haul route',
  motion: 'Steering target',
  ecu: 'Control unit',
  drive: 'Traction motor',
  steering: 'Steering rack',
  brakes: 'Disc brake',
  encoder: 'Wheel encoder',
  hoist: 'Hydraulic lift',
  dock: 'Dumping bay',
  engine: 'Auxiliary engine',
};
const icons = ['signal', 'focus', 'map', 'navigate', 'control', 'wrench', 'activity'];
const hardware = {
  steer: 'steering',
  drive: 'drive',
  brake: 'brakes',
  pump: 'hoist',
  valve: 'hoist',
  lift: 'hoist',
  bed: 'hoist',
  wheel: 'encoder',
  engine: 'engine',
  gps: 'scan',
  imu: 'motion',
  lidar: 'scan',
  radar: 'scan',
  perception: 'perception',
  controller: 'ecu',
  chassis: 'truck',
  payload: 'truck',
};
const details = {
  encoder: 4,
  drive: 2,
  brakes: 2,
  hoist: 3,
  engine: 1,
  steering: 2,
  dock: 1,
  scan: 1,
};
const stageOf = { truck: 0, perception: 1, route: 2, motion: 3, ecu: 4, encoder: 6 };
let playback = null,
  back = null;
function stopMotion(clear = false) {
  if (playback) clearInterval(playback.timer);
  playback = null;
  if (clear) back = null;
}
let rendering,
  stage = 0,
  pinned = '',
  timer = null,
  trace,
  frame,
  repaint,
  manualIndex;
export function flowMarkup() {
  return `<div class="signalDesk">
 <div class="signalLeft">
 <section class="panel signalScene">
 <div class="sceneTop"><div><small id="sceneKicker"></small><h2 id="partTitle"></h2><span id="sampleTag"></span></div>
 <select id="sceneSelect" aria-label="Choose the 3D model"><option value="">Auto view</option>${Object.entries(
   views,
 )
   .map(([k, v]) => '<option value="' + k + '">' + v + '</option>')
   .join('')}</select></div>
 <div id="modelSpace"><canvas id="signalModel" aria-label="3D hardware view. Drag to orbit or scroll to zoom."></canvas></div>
 <div class="sceneBottom"><span id="spaceLegend"></span><div class="sceneButtons"><button id="watchResponse" hidden></button><div class="orbitTools"><button id="viewMinus" aria-label="Zoom out">${icon('minus')}</button><button id="viewPlus" aria-label="Zoom in">${icon('plus')}</button><button id="viewReset" title="Reset camera" aria-label="Reset camera">${icon('restart')}</button></div></div></div>
 </section>
 <section class="panel signalRead">
 <div class="signalHead"><h2 id="moduleTitle"></h2><button id="moduleCode" title="View source and captured readings">${icon('control')} View code</button></div>
 <div class="handoff"><div><small id="inputLabel"></small><strong id="inputValue"></strong></div><i>${icon('arrow')}</i><div><small id="outputLabel"></small><strong id="outputValue"></strong></div></div>
 <p id="moduleWhy"></p>
 <details id="moduleDetail"><summary>Calculation</summary><p id="moduleMath"></p></details>
 </section></div>
 <aside class="panel signalChain">
 <div class="signalHead"><h2>Signal path</h2><span id="frameRef"></span></div>
 <div id="signalStages">${labels.map((text, i) => '<button data-step="' + i + '"><i>' + icon(icons[i]) + '</i><span><b>' + text + '</b><small id="pass' + i + '"></small></span>' + icon('next') + '</button>').join('')}</div>
 <div id="signalActions">
 <button class="csBtn" id="tracePlay" title="Follow this frame through each module">${icon('play')} Play trace</button>
 <button class="csBtn csAccent" id="traceNext">Next module ${icon('arrow')}</button>
 </div>
 </aside></div>`;
}
function stop() {
  if (timer !== null) clearInterval(timer);
  timer = null;
  if ($('tracePlay')) $('tracePlay').innerHTML = icon('play') + ' Play trace';
}
function automatic() {
  pinned = '';
  manualIndex = undefined;
  $('sceneSelect').value = '';
}
export function resetFlow(trigger) {
  stopMotion(true);
  stop();
  automatic();
  stage = 0;
  if (trigger === 'Reversing' || trigger === 'Docked') stage = 2;
  else if (trigger && /^(Half|Hoist|Bed|Ore|Accelerate|Unloading|Brake)/.test(trigger)) stage = 5;
  else if (['Left', 'Right', 'Straight'].includes(trigger)) stage = 3;
  if ($('moduleDetail')) $('moduleDetail').open = false;
}
export function showTool(id) {
  const panel = $('inspectTools');
  panel.hidden = !id;
  for (const child of ['csNavigation', 'tfHardware', 'frameChecks', 'csOptions'])
    $(child).hidden = id !== child;
  if (!id) return;
  put(
    'toolTitle',
    {
      csNavigation: 'Route & obstacles',
      tfHardware: 'Truck inspection',
      frameChecks: 'Frame checks & source',
      csOptions: 'Dispatch & playback',
    }[id],
  );
  repaint?.();
  panel.scrollIntoView({ block: 'start' });
}
function pinView(key, item) {
  pinned = key;
  manualIndex = item;
  $('sceneSelect').value = key;
}
export function bindFlow({ pauseFrame, refresh, viewCode, verify, next, rewind }) {
  repaint = refresh;
  function select(i) {
    stopMotion();
    stop();
    automatic();
    stage = i;
    pauseFrame();
  }
  // Step the isolated example through actual 60 Hz frames. Never rotate a
  // mechanism with an independent animation clock or advance the user's fleet.
  $('watchResponse').onclick = () => {
    if (playback) {
      stopMotion();
      refresh();
      return;
    }
    if (back) {
      const start = back;
      back = null;
      rewind(start);
      return;
    }
    stop();
    back = frame;
    const job = { expected: frame, key: pinned || trace.rows[stage].view };
    playback = job;
    job.timer = setInterval(() => {
      if ($('control').hidden || playback !== job || frame !== job.expected) {
        stopMotion(true);
        return;
      }
      if (frame.tick - back.tick >= 60) {
        stopMotion();
        refresh();
        return;
      }
      job.stepping = true;
      next();
      job.stepping = false;
      job.expected = frame;
    }, 1000 / 15);
    refresh();
  };
  $('signalStages').onclick = (e) => {
    const b = e.target.closest('[data-step]');
    if (b) select(+b.dataset.step);
  };
  $('tracePlay').onclick = () => {
    if (timer !== null) {
      stop();
      return;
    }
    select(0);
    const token = trace.id;
    $('tracePlay').innerHTML = icon('pause') + ' Stop trace';
    timer = setInterval(() => {
      if (!trace || trace.id !== token || $('control').hidden) {
        stop();
        return;
      }
      stage++;
      refresh();
      if (stage === 6) stop();
    }, 2850);
  };
  $('traceNext').onclick = () => {
    stopMotion();
    if (pinned) {
      stop();
      automatic();
      refresh();
      return;
    }
    if (stage < 6) {
      select(stage + 1);
      return;
    }
    if (trace.match === null) {
      verify();
      return;
    }
    stop();
    stage = 0;
    next();
  };
  $('sceneSelect').onchange = (e) => {
    stopMotion();
    stop();
    pinView(e.target.value);
    refresh();
  };
  $('viewMinus').onclick = () => rendering.scale(1.17);
  $('viewPlus').onclick = () => rendering.scale(0.84);
  $('viewReset').onclick = () => rendering.reset();
  $('moduleCode').onclick = () => {
    stopMotion();
    stop();
    pauseFrame();
    const data = manualInfo();
    viewCode(data?.[5] ?? trace.rows[stageOf[pinned] ?? stage].proof);
  };
  $('moreTools').onchange = (e) => {
    const val = e.target.value;
    e.target.value = '';
    showTool(val);
  };
  $('toolClose').onclick = () => {
    showTool('');
    $('control').scrollIntoView({ block: 'start' });
  };
  $('mhRun').onclick = () => {
    const key = currentPart();
    const entry = { pump: 1, valve: 2, lift: 3, bed: 4, radar: 2, lidar: 1, gps: 0 }[key];
    stopMotion();
    stop();
    pinView(hardware[key] || 'truck', entry);
    showTool('');
    refresh();
    $('control').scrollIntoView({ block: 'start' });
  };
}
function manualInfo() {
  if (!pinned || !Object.hasOwn(rigs, pinned)) return;
  return chain(pinned, frame)[manualIndex ?? details[pinned] ?? 0];
}
function legend(key, f) {
  const c = f.control,
    v = c.actuation,
    w = f.mechanism.wheel,
    p = f.after,
    b = f.mechanism.hoist;
  const a = (x, d = 1) => Number(x).toFixed(d);
  return {
    scan: 'Blue LiDAR · green radar · amber sample · scaled to fit',
    perception: c.obs.evidence.example.hazard
      ? 'Amber sample · red obstacle returns'
      : 'Blue returns · amber sample · red hazards',
    motion: c.holding
      ? 'Stationary · no steering target'
      : 'Blue heading · amber waypoint · ' + a(c.error, 2) + '° error',
    route: 'Gold route · blue stops · red obstruction',
    ecu: 'Outputs from back to front · steer, drive, brake, lift',
    hoist: a(b.rpm) + ' rpm   /   ' + a(b.flow) + ' L/min   /   ' + a(p.bed * 48, 2) + '° bed',
    brakes: a(v.brakeBar) + ' bar   /   ' + a(v.brakeN / 1000) + ' kN braking',
    drive: a(v.motorNm) + ' N·m per motor   /   ' + a(w.shaft * (c.gear === 'R' ? -1 : 1)) + ' rpm',
    steering: a(v.servo.shaftRate, 3) + ' rad/s   /   ' + a(v.servo.rack * 1000, 2) + ' mm rack',
    encoder: w.count.toLocaleString('en-US') + ' pulses   /   ' + a(w.rpm, 2) + ' rpm',
    engine: a(f.readings.rpm) + ' rpm · estimated auxiliary channel',
    dock:
      c.dock || p.docked || b.permit
        ? 'Gear ' + c.gear + '   /   ' + a(p.speed * 0.36 * (c.gear === 'R' ? -1 : 1), 3) + ' km/h'
        : 'Bay empty · select the reversing example',
    truck: 'Drag to rotate   /   Scroll to zoom',
  }[key];
}
export function drawFlow(f, prev, paused, review, following, test) {
  if (
    !paused ||
    !test ||
    (back && (back.truck !== f.truck || f.tick < back.tick || f.tick > back.tick + 60)) ||
    (playback && !playback.stepping && playback.expected !== f)
  )
    stopMotion(true);
  if (!playback && back === f) back = null;
  if (!paused && timer !== null) stop();
  frame = f;
  trace = signalPath(f, following);
  const row = trace.rows[stage],
    key = playback?.key || pinned || row.view;
  const watch = $('watchResponse');
  watch.hidden = !(test && paused && (stage === 5 || pinned || back));
  put(
    'watchResponse',
    playback
      ? 'Pause · ' + (f.tick - back.tick) + '/60'
      : back
        ? 'Back to #' + back.tick
        : 'Run 1 s · ¼×',
  );
  watch.title = 'Step through 60 simulation frames, then return to the original reading';
  $('sampleTag').hidden = !!pinned || stage === 0;
  put('sampleTag', trace.sample);
  rendering ??= createRig($('signalModel'));
  rendering.show(key, f);
  put('sceneKicker', pinned ? 'Manual 3D view' : trace.title);
  put('partTitle', views[key]);
  put('spaceLegend', legend(key, f));
  put('frameRef', trace.id);
  $('signalStages')
    .querySelectorAll('button')
    .forEach((el, i) => {
      el.setAttribute('aria-pressed', String(i === stage && !pinned));
      el.classList.toggle('passed', i < stage && !pinned);
      put('pass' + i, trace.rows[i].output.value);
    });
  const data = manualInfo();
  const alt = stageOf[pinned];
  const shown = typeof alt === 'number' ? trace.rows[alt] : row;
  put('moduleTitle', data ? data[0] : shown.name);
  put(
    'inputLabel',
    data ? 'Input' : 'From ' + (shown.index ? labels[shown.index - 1] : shown.input.label),
  );
  put('inputValue', data ? data[2] : shown.input.value);
  put('outputLabel', 'To ' + (data ? data[4] : shown.recipient));
  put('outputValue', data ? data[1] : shown.output.value);
  put('moduleWhy', data ? data[3] : shown.why);
  $('moduleDetail').hidden = !!data;
  put('moduleMath', shown.math);
  const button = pinned
    ? 'Return to trace'
    : stage < 6
      ? 'Next module'
      : trace.match === null
        ? 'Read next frame'
        : 'Follow next frame';
  if ($('traceNext').dataset.text !== button) {
    $('traceNext').dataset.text = button;
    $('traceNext').innerHTML = button + ' ' + icon('arrow');
  }
}
