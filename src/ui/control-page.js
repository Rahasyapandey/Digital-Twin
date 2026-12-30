import { flowMarkup, drawFlow } from './flow.js';
import { hardwareMarkup, drawHardware, hardwareProof } from './hardware.js';
import { sites } from '../world/obstacles.js';
import { sourceFor, signalsFor } from './frame-source.js';
import { icon } from './icons.js';
import { branches } from '../planning/junction.js';
import { profiles, locations } from '../engine/catalog.js';
import { drawRoute } from './route-view.js';
import { frameCsv } from '../engine/frames.js';

const $ = (id) => document.getElementById(id);
const put = (id, value) => {
  const el = $(id);
  if (el.textContent !== String(value)) el.textContent = value;
};
const num = (n, d = 2) => (Number.isFinite(n) ? Number(n.toFixed(d)).toFixed(d) : '—');
const m = (n, d = 2) => (Number.isFinite(n) ? num(n / 10, d) + ' m' : '—');
const deg = (n) => num(n) + '°';
const angle = (r) => deg((r * 180) / Math.PI);
const speed = (v) => (Number.isFinite(v) ? num(v * 0.36) + ' km/h' : 'No limit');
const pct = (x) => num(x, 1) + '%';

const details = [
  ['input', 'Sensors', 'sensors/range.js · control/guidance.js'],
  ['perception', 'Perception', 'perception/detection.js · perception/perceive.js'],
  ['route', 'Route', 'planning/shortest-path.js · planning/detours.js'],
  ['control', 'Controller', 'control/guidance.js'],
  ['actuator', 'Actuators', 'control/actuators.js · control/mechanisms.js'],
  ['motion', 'Movement', 'control/guidance.js · sensors/motion.js'],
  ['feedback', 'Feedback', 'simulation/workflow.js · engine/frames.js'],
];

export function installPage() {
  $('control').innerHTML = `
<div class="deskTop">
    <h1>Control system</h1>
    <select id="csTruck" aria-label="Truck to inspect">${profiles.map((p, i) => '<option value="' + i + '">' + p.id + '</option>').join('')}</select>
    <span id="labBadge" hidden>Test truck</span>
    <select id="csTest" aria-label="Try a scenario">
     <option value="">Try a scenario…</option>
     <option value="rock">Rock ahead · braking</option><option value="left">Left turn</option><option value="right">Right turn</option><option value="open">Accelerating</option>
     <option value="detour">Blocked road · replan</option><option value="dumpBay">Reverse into dumping bay</option><option value="plant">Coal wash cycle</option>
     <option value="tip">Raise the bed</option><option value="load">Excavator loading</option>
     <option value="bay">Bay detour</option><option value="tour">Four bay detours</option><option value="none">No open route</option>
    </select>
    <button class="csBtn" id="sampleMine" hidden>Play in mine</button><button class="csBtn" id="csExit" hidden>Return to fleet</button>
    <select id="moreTools" aria-label="More controls">
     <option value="">More tools</option><option value="tfHardware">Truck inspection</option><option value="csOptions">Dispatch &amp; playback</option>
     <option value="csNavigation">Route &amp; obstacles</option><option value="frameChecks">Checks &amp; source</option>
    </select>
  </div>
  <div class="csHistory" id="csNote" hidden></div>
  ${flowMarkup()}
  <section class="frameBar panel">
    <button class="csBtn playCtrl" id="csPlay">Pause</button>
    <button class="csBtn" id="csBack" aria-label="Previous frame" title="Review the previous captured frame">${icon('next')}</button>
    <button class="csBtn csAccent" id="csNext" title="Step forward 1/60 of a second">${icon('go')}Next frame</button>
    <button class="csBtn" id="mhSlow" aria-pressed="false" title="Play at one tenth of normal speed">0.1×</button>
    <div class="csTime"><strong id="csFrame"></strong><span id="csTime"></span></div>
    <input type="range" id="csSeek" min="0" max="599" value="599" aria-label="Review captured frames">
    <button class="csBtn" id="csNow" title="Return to the latest controller frame">Latest</button>
  </section>
  <section id="inspectTools" hidden>
  <div class="signalHead toolTop"><h2 id="toolTitle"></h2><button class="csBtn" id="toolClose">Close ×</button></div>
  <div id="csOptions" class="panel" hidden>
    <div id="csSlot"></div>
    <select aria-label="Speed cap" id="csCap"><option value="">Truck limit</option><option value="4">Cap · 4 km/h</option><option value="8">Cap · 8 km/h</option><option value="12">Cap · 12 km/h</option></select>
    <button class="csBtn" id="csExport">${icon('download')}Frame CSV</button>
    <select id="csCatch" aria-label="Run until a decision">
      <option value="">Run until…</option>${['Left', 'Right', 'Straight', 'Accelerate', 'Brake', 'Stop', 'Slow', 'Reroute', 'Bay entry', 'Loading', 'Reversing', 'Docked', 'Unloading', 'Hoist rising', 'Half lift', 'Ore flowing', 'Bed raised', 'Hoist lowering', 'Bed down', 'Workshop return', 'No route', 'Arrival', 'Check failed'].map((x) => '<option>' + x + '</option>').join('')}
    </select>
  </div>
  <div id="tfHardware" hidden>${hardwareMarkup()}</div>
  <div class="csGrid" id="csNavigation">
    <section class="panel csMap">
      <div class="csHead"><h2>${icon('map')}Planned path</h2><span id="csGoal"></span></div>
      <canvas id="csMap" aria-label="Mapped spiral ramps, truck, selected road, direction and lookahead point"></canvas>
      <div id="csPath"></div>
    </section>

    <section class="panel csRoutes">
      <div class="csHead"><h2>${icon('navigate')}Navigation</h2><span>Automatic</span></div>
      <div class="routeNow"><strong id="csRoad"></strong><span id="csSituation"></span></div>
      <p id="csChoice"></p>
      <div class="roadBottom"><span id="csStones"></span><button class="csBtn" id="csRock"></button></div>
    </section>
  </div>
  <section class="panel csChecks" id="frameChecks">
    <div class="csChecksHead"><h2>${icon('activity')}Frame checks</h2><span id="csCount"></span><span class="csMinor">Select a check to see the calculation</span></div>
    <div class="csTabs">${details.map(([id, name]) => `<button data-proof="${id}">${name}</button>`).join('')}</div>
    <div id="csProof"></div><div id="mhProof" hidden></div>
    <details id="csSource">
      <summary>View source code and frame data</summary>
      <p>Internal units are decimetres, seconds and radians. Heading, bearing and error are in degrees. Pedals are percentages. GPS and central ranges use degrees and metres respectively.</p>
      <div class="csSourceGrid"><div><h3>Controller source</h3><pre id="csCode"></pre></div><div><h3>Captured signals</h3><pre id="csPacket"></pre></div></div>
    </details>
  </section>
  </section>`;
}

function proofText(key, f, prev) {
  const c = f.control,
    o = c.obs,
    s = o.evidence,
    r = s.example,
    p = f.after,
    d = c.actuation;
  const shift = angle(p.steer - o.steer);
  const codes = {
    input: [
      `The virtual GPS fix gives x = ${m(o.x)} east and y = ${m(o.y)} south. The IMU supplies ${deg(o.heading)} and the encoder reads ${speed(o.speed)}. We check finite readings, coordinate conversion and scan age.`,
      `Scan age ${num(f.scanAge * 1000, 2)} ms / 50 ms · ${s.compared} forward rays · ${s.quality} signal`,
    ],
    perception: [
      `${r.key === 'front' ? 'LiDAR' : 'Radar'} ray #${r.index + 1} returned ${m(r.distance)}. The mapped wall or range limit is ${m(r.expected)}. A hit over 0.50 m early and within 1.70 m of the centreline is a candidate. A route overlap and a candidate closer than 20.60 m trigger braking. Lost scans also stop the truck.`,
      `${s.candidates} candidates · nearest ${s.range === null ? 'none' : m(s.range)} · path overlap ${s.inPath ? 'yes' : 'no'} · ${o.obstacle ? 'stop requested' : 'clear'}`,
    ],
    route: [
      `The mine map is loaded before the run. Dijkstra compares the lengths of available roads. The controller checks the South road with live scans. Reported closures on the outer loop can divert a truck through a free bay before the turn. A reserved or obstructed bay cannot be used. Each pass follows the mapped exit.`,
      `Rim junction · direct ${num(branches[0].len / 10)} m · rim bypass ${num(branches[1].len / 10)} m · ${f.pass ? f.pass + ' bay detour' : f.unavailable ? 'Waiting for clearance' : f.path.length + ' current segments'}`,
    ],
    control: c.dock
      ? [
          c.reason +
            ' · The apron controller checks reservation, alignment, rear clearance and stopping distance.',
          'Gear ' + c.gear + ' · Target ' + speed(c.target) + ' · Rear ' + m(c.dock.rear),
        ]
      : [
          c.holding
            ? 'At rest, the controller requests neutral steering and applies the holding brake.'
            : `Pure pursuit uses a point ahead on the route. Bearing ${deg(c.bearing)} minus heading ${deg(o.heading)}, wrapped to ±180°, gives ${deg(c.error)}. Steering = atan(2 × 3.80 × sin(error) / ${num(c.lookahead / 10, 3)}), capped at ±49.27°. Values under 2.01° in magnitude are called straight.`,
          Object.entries(c.limits)
            .map(([key, x]) => key + ' ' + speed(x))
            .join(' · ') +
            ' → ' +
            speed(c.target) +
            ' (' +
            c.limiting +
            ')',
        ],
    actuator: [
      `The steering motor closes the angle gap over a 0.10 s time constant, limited to 2.4 rad/s. In one step the wheels turn by ${shift}. Brake takes priority over drive. Full drive adds 1.90 m/s² and full braking requests 3.10 m/s². Speed cannot go below zero.`,
      `${pct(d.throttle)} drive − ${pct(d.brake)} brake → ${num(d.drive / 10, 3)} − ${num(d.braking / 10, 3)} m/s² · measured ${num(p.acc / 10, 3)} m/s²`,
    ],
    motion: [
      `Each 16.67 ms step uses the applied wheel angle and speed. The bicycle model turns by distance × tan(wheel angle) / 3.80 m. Position is integrated along the midpoint heading. ${f.stopLatch ? 'The stop boundary then latches zero speed.' : ''} The road supplies a reference point, never a replacement position.`,
      `(${num(o.x / 10, 4)}, ${num(o.y / 10, 4)}) → (${num(p.x / 10, 4)}, ${num(p.y / 10, 4)}) m · moved ${num(f.travel * 1000, 2)} mm · wheel ${angle(p.steer)}`,
    ],
    feedback: [
      `This check compares the last frame’s measured position, heading, speed and wheel angle with the inputs used now. The new readings become the next controller inputs. These are internal simulation checks. Physical hardware is not connected.`,
      prev
        ? `Frame ${prev.tick} output ${speed(prev.after.speed)}, ${deg(((prev.after.a * 180) / Math.PI + 450) % 360)} → frame ${f.tick} input ${speed(o.speed)}, ${deg(o.heading)}`
        : f.checks.feedback === null
          ? 'First frame · no preceding measurement yet'
          : 'Previous measurement is outside the retained window. The check was recorded at capture.',
    ],
  };
  return codes[key];
}

export function reachedTrigger(f, trigger) {
  if (!trigger) return false;
  if (['Left', 'Right', 'Straight'].includes(trigger))
    return !f.control.holding && f.control.target > 0 && f.control.turn === trigger;
  if (trigger === 'Accelerate') return f.control.actuation.motorNm > 0;
  if (trigger === 'Hoist rising') return f.mechanism.hoist.flow > 0;
  if (trigger === 'Half lift')
    return f.bedBefore < 0.5 - 1e-8 && f.after.bed >= 0.5 - 1e-8 && f.mechanism.hoist.flow > 0;
  if (trigger === 'Ore flowing') return f.cargoBefore > f.after.cargo;
  if (trigger === 'Bed raised') return f.after.bed === 1 && f.mechanism.hoist.valve === 0;
  if (trigger === 'Hoist lowering') return f.mechanism.hoist.flow < 0;
  if (trigger === 'Bed down') return f.bedBefore > 0 && f.after.bed === 0;
  if (trigger === 'Bay entry') return f.path[0]?.pass && f.progress >= f.path[0].entry;
  if (trigger === 'Reversing') return f.control.gear === 'R' && f.after.speed > 0;
  if (trigger === 'Docked') return f.state === 'docked';
  if (trigger === 'Loading') return f.state === 'loading';
  if (trigger === 'Unloading') return f.state === 'tip';
  if (trigger === 'Workshop return') return f.state === 'complete' || f.state === 'offDuty';
  if (trigger === 'Reroute') return f.rerouted;
  if (trigger === 'No route') return f.control.obs.noRoute;
  if (trigger === 'Arrival')
    return f.parked || ['held', 'ready', 'tip', 'complete'].includes(f.state);
  if (trigger === 'Check failed') return !f.ok;
  return f.control.action === trigger;
}

function routePanel(f) {
  const c = f.control,
    edge = f.path[0];
  const blocked = f.unavailable || c.obs.noRoute;
  const bay = edge?.bay && !f.leaving;
  const goal = bay ? edge.bay + ' bay' : locations[f.target];
  const rimBypass =
    (f.rerouted && !f.pass) ||
    edge?.name === 'bypass' ||
    (edge?.to === 'A' && f.path[1]?.name === 'bypass');
  const road = f.staged
    ? 'Workshop queue'
    : f.pass
      ? f.pass + ' bay detour'
      : bay
        ? goal
        : !edge
          ? goal
          : rimBypass
            ? 'Rim bypass'
            : edge.from === 'load'
              ? 'Loaded climb'
              : ['dump', 'plant', 'merge', 'yard'].includes(edge.from)
                ? f.target === 'start'
                  ? 'Return to workshop'
                  : 'Return to excavation'
                : edge.to === 'load'
                  ? 'Spiral descent'
                  : 'South haul road';
  const info = c.dock
    ? c.reason + ' · Gear ' + c.gear + ' · Rear clearance ' + num(c.dock.rear / 10, 2) + ' m.'
    : f.depotHold
      ? 'The operator has held this truck in its workshop slot. Release it to resume dispatch.'
      : f.staged && f.dispatchHeld
        ? 'The workshop gate is held. Trucks already on the road continue their trips.'
        : f.staged
          ? 'Waiting for a dispatch slot and clear road ahead. Earliest release at ' +
            num(f.slot, 1) +
            ' s. Departures are at least ' +
            f.headway +
            ' s apart.'
          : f.yieldTo
            ? 'Station access is reserved by ' +
              f.yieldTo +
              '. Hold the approach until the previous truck clears the exit.'
            : blocked
              ? (f.hold || 'All forward routes are unavailable') + '. Brake and wait for clearance.'
              : f.pass
                ? 'The truck takes the bay road around the obstruction, then rejoins the haul road without parking or changing its destination.'
                : c.holding
                  ? 'The wheels are stationary. ' +
                    (f.assignment
                      ? 'Release the assignment to resume hauling.'
                      : 'Automatic hauling resumes after service.')
                  : f.rerouted
                    ? 'The truck stopped for 1.8 s. The next frame follows the open bypass.'
                    : c.obs.obstacle
                      ? 'A sensor return overlaps the planned path. The truck brakes and checks for an open route.'
                      : bay
                        ? 'This bay is reserved for parking. The truck stops at the stand and waits for Release.'
                        : rimBypass
                          ? 'The direct road is unavailable. Follow the rim bypass and merge before the loader.'
                          : edge?.to === 'A'
                            ? 'The shorter road is selected while the front sensors check the path ahead.'
                            : f.leaving
                              ? 'The exit is clear. The truck follows the ramp back to the road.'
                              : 'Follow the mapped road. Steering and speed update from the latest sensor readings.';
  put('csRoad', blocked ? 'No open route' : road);
  put('csSituation', c.action + ' · ' + c.reason);
  put('csChoice', info);
  put(
    'csStones',
    f.rocks.length
      ? f.rocks.length + ' rock' + (f.rocks.length === 1 ? '' : 's') + ' on map'
      : 'All roads clear',
  );
  $('csStones').title = f.rocks.map((k) => sites[k].label).join(' · ');
  put('csPath', blocked ? 'Waiting for clearance' : !edge || bay ? road : road + ' → ' + goal);
  put(
    'csGoal',
    goal + (f.rerouted ? ' · replanned' : blocked ? ' · waiting' : ' · ' + m(c.remaining, 1)),
  );
}

export function drawPage(a, fleet, f, prev, paused, review, test, key, pending) {
  const c = f.control,
    o = c.obs,
    s = o.evidence,
    p = f.after;
  $('csTruck').value = String(profiles.indexOf(a.p));
  $('csTruck').disabled = test;
  $('labBadge').hidden = !test;
  $('csExit').hidden = !test;
  $('sampleMine').hidden = !test;
  $('csBack').disabled = !prev;
  $('csNow').disabled = !review;
  $('csSeek').max = a.frames.length - 1;
  $('csSeek').value = String(f.tick - a.frames[0].tick);
  const badge = review ? 'Review' : paused ? 'Paused' : 'Live';
  put('csFrame', badge + ' · #' + f.tick);
  put('csTime', num(f.time, 3) + ' s · Δ 16.67 ms');
  const play = paused ? 'Play' : 'Pause';
  if ($('csPlay').textContent !== play)
    $('csPlay').innerHTML = icon(paused ? 'play' : 'pause') + play;
  put('csRock', fleet.rocks.length ? 'Manage rocks' : 'Place rocks');
  $('csRock').disabled = review;
  $('csRock').classList.toggle('closed', fleet.rocks.length > 0);
  const following = a.frames[f.tick - a.frames[0].tick + 1];
  drawFlow(f, prev, paused, review, following, test);
  if (!$('tfHardware').hidden) drawHardware(a, f, paused, review);
  const note = pending ? 'Input changed. Next frame applies the command.' : '';
  $('csNote').hidden = !note;
  put('csNote', note);
  if (!$('csNavigation').hidden) {
    routePanel(f);
    drawRoute($('csMap'), f);
  }
  $('csCap').value = String((review ? f.speedCap : a.speedCap) ?? '');
  $('csCap').disabled = review;
  if ($('frameChecks').hidden) return;
  const focus =
    key === 'actuator' && f.mechanism.hoist.permit
      ? 'hoist'
      : key === 'control' && c.dock
        ? 'dock'
        : key;
  if (['planMotion', 'vcu', 'dock'].includes(key)) key = 'control';
  const checks = Object.values(f.checks);
  const total = checks.filter((x) => x !== null).length;
  put('csCount', checks.filter(Boolean).length + ' / ' + total + ' passed');
  $('csCount').classList.toggle('review', !f.ok);
  for (const el of document.querySelectorAll('[data-proof]')) {
    const id = el.dataset.proof,
      result = f.checks[id];
    el.dataset.result = result === null ? 'initial' : result ? 'pass' : 'review';
    el.setAttribute('aria-pressed', String(id === key));
    el.title = result === null ? 'First frame' : result ? 'Passed' : 'Review this calculation';
  }
  $('mhProof').hidden = key !== 'actuator';
  if (key === 'actuator') $('mhProof').innerHTML = hardwareProof(f);
  if ($('csSource').open) {
    if ($('csCode').dataset.key !== focus) {
      $('csCode').dataset.key = focus;
      put('csCode', sourceFor(focus));
      $('csCode').scrollTop = 0;
      $('csPacket').scrollTop = 0;
    }
    put('csPacket', signalsFor(f, focus === 'dock' ? 'dock' : key, prev, following));
  }
  const [explanation, values] = proofText(key, f, prev);
  const step = details.find((d) => d[0] === key);
  $('csProof').innerHTML =
    '<div><b>' +
    step[1] +
    ' · ' +
    (f.checks[key] === null ? 'Initial' : f.checks[key] ? 'Passed' : 'Review') +
    '</b><span>' +
    (key === 'control' && c.dock ? 'control/docking.js' : step[2]) +
    '</span></div><p>' +
    explanation +
    '</p><strong>' +
    values +
    '</strong>';
}

export function saveFrames(a) {
  const blob = new Blob([frameCsv(a.frames)], { type: 'text/csv' });
  const url = URL.createObjectURL(blob),
    link = document.createElement('a');
  link.href = url;
  link.download = 'Control-' + a.p.id + '-frame-' + a.frames.at(-1).tick + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
