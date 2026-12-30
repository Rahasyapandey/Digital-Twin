import { cutaway } from '../view/cutaway.js';
import { signalPath } from './signal.js';
import { icon } from './icons.js';
import { cutawayReadings } from './cutaway-readings.js';
const $ = (id) => document.getElementById(id);
const put = (id, value) => {
  if ($(id).textContent !== value) $(id).textContent = value;
};
const names = [
  'Sensor input',
  'Perception',
  'Path planner',
  'Motion planner',
  'Control unit',
  'Actuator',
  'Feedback',
];
const icons = ['signal', 'focus', 'map', 'navigate', 'control', 'wrench', 'activity'];
let display,
  renderer,
  frame,
  trace,
  repaint,
  layer = 'glass',
  detail = -1,
  job,
  origin,
  epoch = 0,
  stage = -1;
export function flowMarkup() {
  return `<section class="labSurface">
 <div class="glassSpace">
 <canvas id="signalModel" aria-label="3D truck. Drag to rotate and scroll to zoom."></canvas>
 <canvas id="signalGlass"></canvas>
 <div class="layers">${[
   ['glass', 'X-ray'],
   ['parts', 'Internal'],
   ['solid', 'Solid'],
 ]
   .map(
     ([key, name]) =>
       '<button data-layer="' +
       key +
       '" aria-pressed="' +
       (key === layer) +
       '">' +
       name +
       '</button>',
   )
   .join('')}</div>
 ${[0, 4, 5, 6].map((i, k) => `<button class="hudTag tag${k}" data-anchor="${i}" data-module="${i}"><span>${icon(icons[i])}<b id="tagName${k}"></b></span><strong id="tagOut${k}"></strong></button>`).join('')}
 <div class="glassZoom"><button title="Zoom in" id="viewPlus">${icon('plus')}</button><button title="Reset 3D view" id="viewReset">${icon('rotate')}</button><button title="Zoom out" id="viewMinus">${icon('minus')}</button></div>
 <div id="transfer"><b id="pulsePart"></b><span id="pulseText"></span></div>
 <small class="labCaption">Drag to rotate &nbsp; · &nbsp; Slowed signal &nbsp; · &nbsp; Compressed range</small>
 </div>
 <div class="reasonBand"><div class="senseText"><h2 id="whyTitle"></h2><span id="whyText"></span></div>
 <button class="prBtn" id="quickRock">${icon('rock')} Rock ahead</button>
 <button class="prBtn gold" id="watchResponse">Freeze signal</button>
 </div>
 <div id="loopStrip">${names.map((name, i) => `<button data-module="${i}" aria-expanded="false"><span>${icon(icons[i])}</span><b>${name}</b><small id="flowVal${i}"></small></button>`).join('')}<div class="returnWire"><span id="checkText"></span></div></div>
 <div class="equations" hidden id="equations"><div><span id="proofTitle"></span><strong id="equation"></strong><p id="explanation"></p><p id="calculation"></p></div><button id="moduleCode" class="prBtn">View code ${icon('out')}</button><button class="prBtn" id="proofClose" aria-label="Close details">×</button></div>
 </section>`;
}
function stop(clear = false) {
  if (job) clearInterval(job.timer);
  job = null;
  if (clear) origin = null;
}
export function resetFlow() {
  stop(true);
  epoch = performance.now();
  detail = -1;
  if ($('equations')) $('equations').hidden = true;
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
// The moving light explains the data flow. Only solver ticks change the truck.
function transfer() {
  if (!trace) return;
  const i = Math.max(0, stage);
  const incoming = i === 0 ? display.tags[0][0] : display.vals[i - 1];
  const outgoing =
    i === 7
      ? trace.match === null
        ? 'Next reading pending'
        : trace.match
          ? 'Next reading matches'
          : 'Reading mismatch'
      : display.vals[i];
  put('pulsePart', names[i] || 'Next cycle');
  put('pulseText', incoming + ' → ' + outgoing);
  $('transfer').dataset.kind = i < 4 ? 'data' : i < 6 ? 'command' : 'measured';
}
function details() {
  $('equations').hidden = detail < 0;
  document
    .querySelectorAll('#loopStrip button')
    .forEach((b, i) => b.setAttribute('aria-expanded', String(detail === i)));
  if (detail < 0) return;
  const r = trace.rows[detail];
  put('proofTitle', trace.id + '   /   ' + r.name);
  put(
    'equation',
    r.input.label + '   ' + r.input.value + '   →   ' + r.output.label + '   ' + r.output.value,
  );
  put('explanation', r.why);
  put('calculation', r.math);
}
export function bindFlow({ pauseFrame, refresh, viewCode, verify, next, rewind }) {
  repaint = refresh;
  for (const b of document.querySelectorAll('[data-module]'))
    b.onclick = () => {
      const id = Number(b.dataset.module);
      if (detail !== id) {
        stop(true);
        pauseFrame();
        detail = id;
      } else detail = -1;
      details();
      if (detail >= 0) $('equations').scrollIntoView({ block: 'nearest' });
    };
  $('proofClose').onclick = () => {
    detail = -1;
    details();
  };
  $('moduleCode').onclick = () => {
    stop(true);
    pauseFrame();
    viewCode(trace.rows[detail].proof);
  };
  for (const b of document.querySelectorAll('[data-layer]'))
    b.onclick = () => {
      layer = b.dataset.layer;
      for (const k of document.querySelectorAll('[data-layer]'))
        k.setAttribute('aria-pressed', String(k === b));
      renderer.show(frame, trace, layer);
    };
  $('viewMinus').onclick = () => renderer.zoomBy(1.13);
  $('viewPlus').onclick = () => renderer.zoomBy(0.87);
  $('viewReset').onclick = () => renderer.reset();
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
    showTool('');
    document.querySelector('[data-layer="parts"]').click();
    window.scrollTo(0, 0);
  };
  $('quickRock').onclick = () => {
    $('csTest').value = 'rock';
    $('csTest').dispatchEvent(new Event('change'));
  };
  $('watchResponse').onclick = () => {
    if (job) {
      stop();
      refresh();
      return;
    }
    if (origin) {
      const back = origin;
      stop(true);
      rewind(back);
      epoch = performance.now();
      return;
    }
    if ($('csExit').hidden || $('csPlay').textContent === 'Pause') {
      pauseFrame();
      if (trace.match === null) verify();
      else next();
      epoch = performance.now();
      return;
    }
    origin = frame;
    const run = (job = {
      expected: frame,
      limit:
        trace.mode === 'hoist'
          ? 172
          : trace.mode === 'dock'
            ? 320
            : trace.mode === 'load'
              ? 365
              : 120,
    });
    run.timer = setInterval(() => {
      if (job !== run || $('control').hidden || frame !== run.expected) {
        stop(true);
        return;
      }
      if (frame.tick - origin.tick >= run.limit) {
        stop();
        if (trace.match === null) verify();
        else refresh();
        return;
      }
      run.stepping = true;
      next();
      run.stepping = false;
      run.expected = frame;
    }, 1000 / 25);
    refresh();
  };
  const dots = [...document.querySelectorAll('#loopStrip button')],
    labels = [...document.querySelectorAll('[data-anchor]')];
  function loop(t) {
    if (renderer && !$('control').hidden) {
      const phase = (Math.max(0, t - epoch) % 8400) / 1050,
        i = Math.floor(phase);
      if (stage !== i) {
        stage = i;
        transfer();
        dots.forEach((el, k) => el.classList.toggle('lit', k === i));
        labels.forEach((el) => el.classList.toggle('lit', +el.dataset.anchor === i));
        $('loopStrip').classList.toggle('returning', i === 7);
      }
      renderer.animate(t, phase);
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
}
export function drawFlow(f, prev, paused, review, following, test) {
  if (job && !job.stepping && f !== job.expected) stop(true);
  if (
    !paused ||
    !test ||
    (origin &&
      !job &&
      (f.truck !== origin.truck || f.tick < origin.tick || f.tick - origin.tick > 410))
  )
    stop(true);
  frame = f;
  trace = signalPath(f, following);
  const { tags, vals, reason } = cutawayReadings(f, trace);
  const t = trace,
    r = t.rows;
  display = { tags, vals };
  for (const [i, [name, val]] of tags.entries()) {
    put('tagName' + i, name);
    put('tagOut' + i, val);
  }
  put('whyTitle', t.title);
  put('whyText', reason);
  for (const [i, x] of vals.entries()) {
    put('flowVal' + i, x);
    $('flowVal' + i).parentElement.title =
      r[i].name + ' · ' + r[i].output.value + ' — Click for calculation';
  }
  put(
    'checkText',
    t.match === null
      ? '↶  Feedback to next cycle'
      : t.match
        ? '↶  Verified at frame ' + (f.tick + 1)
        : 'Feedback mismatch',
  );
  $('quickRock').hidden = test;
  put(
    'watchResponse',
    job
      ? 'Pause response'
      : origin
        ? 'Back to start'
        : !paused
          ? 'Freeze signal'
          : test
            ? 'Watch response'
            : t.match === null
              ? 'Check feedback'
              : 'Next frame',
  );
  transfer();
  details();
  renderer ??= cutaway($('signalModel'), $('signalGlass'));
  renderer.show(f, t, layer);
}
