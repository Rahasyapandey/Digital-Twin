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
  ['actuator', 'Actuators', 'control/actuators.js'],
  ['motion', 'Movement', 'control/guidance.js · sensors/motion.js'],
  ['feedback', 'Feedback', 'simulation/workflow.js · engine/frames.js'],
];

export function installPage() {
  $('control').innerHTML = `
  <div class="csTop">
    <h1>Control system</h1>
    <select id="csTruck" aria-label="Truck to inspect">${profiles.map((p, i) => '<option value="' + i + '">' + p.id + '</option>').join('')}</select>
    <span id="labBadge" hidden>Test truck · fleet paused</span>
    <div id="csSlot"></div>
    <div class="csEnd">
    <select id="csTest" aria-label="Test drive" title="Pause the fleet and start a separate test truck.">
      <option value="">Test drive…</option><option value="open">Clear roads</option>
      <option value="rock">Rock ahead</option><option value="bay">Bay detour</option>
      <option value="tour">Four bay detours</option><option value="none">No open route</option>
    </select>
    <button class="csBtn" id="csExit" hidden>Return to fleet</button>
    <button class="csBtn" id="csExport" title="Export the most recent 600 controller frames for this truck">${icon('download')}Frame CSV</button>
    </div>
  </div>
  <section class="csTransport panel">
    <button class="csBtn playCtrl" id="csPlay">Pause</button>
    <button class="csBtn" id="csBack" aria-label="Previous frame" title="Review the previous captured frame">${icon('next')}</button>
    <button class="csBtn csAccent" id="csNext" title="Step forward 1/60 of a second">${icon('go')}Next frame</button>
    <div class="csTime"><strong id="csFrame"></strong><span id="csTime"></span></div>
    <input type="range" id="csSeek" min="0" max="599" value="599" aria-label="Review captured frames">
    <button class="csBtn" id="csNow" title="Return to the latest controller frame">Latest</button>
    <select id="csCatch" aria-label="Run until a decision">
      <option value="">Run until…</option>${['Left', 'Right', 'Straight', 'Brake', 'Stop', 'Slow', 'Reroute', 'Bay entry', 'Loading', 'Unloading', 'Workshop return', 'No route', 'Arrival', 'Check failed'].map((x) => '<option>' + x + '</option>').join('')}
    </select>
  </section>
  <div class="csHistory" id="csNote" hidden></div>
  <div class="csGrid">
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
    <section class="panel csHardware">
      <div class="csHead"><h2>${icon('truck')}Virtual actuators</h2><select aria-label="Speed cap" id="csCap" title="Maximum requested speed for this truck"><option value="">Truck limit</option><option value="4">Cap · 4 km/h</option><option value="8">Cap · 8 km/h</option><option value="12">Cap · 12 km/h</option></select></div>
      <div class="csHardwareBody">
        <svg class="csAxle" viewBox="0 0 126 168" role="img" aria-label="Top view of truck. Dashed gold front wheels show requested steering and cyan wheels show actual steering.">
          <defs><linearGradient id="cab" x1="0" y1="0" x2=".8" y2="1"><stop stop-color="#6991aa"/><stop offset="1" stop-color="#274255"/></linearGradient></defs>
          <path fill="none" stroke="#496175" stroke-dasharray="4 5" d="M63 0V167"/>
          <path d="M59 10l4-6 4 6" stroke="#b2c7d7" fill="none"/>
          <g stroke="#557287" fill="#142534"><path d="M33 22h60v130H33z"/><path d="M20 41H106M20 130H106" stroke-width="6"/>
          <path d="M38 18h50l7 10v32H31V28Z" fill="url(#cab)"/>
          <path d="M37 23h52l-4 11H41Z" fill="#102131"/><path d="M34 37h58v17H34Z" fill="#1e3649"/>
          <path d="M29 61H97l-4 91H33Z" fill="#243b4d" stroke-width="2"/>
          <path d="M35 67H91l-4 78H39Z" fill="#11202e"/>
          <path d="M39 79H88M39 93H88M39 107H88M39 121H88M39 135H88"/>
          <path d="M26 64h74" stroke="#7192a7" stroke-width="3"/></g>
          ${[19, 107]
            .map(
              (
                x,
                i,
              ) => `<rect x="${x - 8}" y="110" width="16" height="39" rx="4" fill="#0a1219" stroke="#668297" stroke-width="2"/>
            <rect id="wheel${i}" x="${x - 8}" y="22" width="16" height="38" rx="4" fill="#143d49" stroke="#5bd7f7" stroke-width="2"/>
            <rect id="wheelCmd${i}" x="${x - 10}" y="20" width="20" height="42" rx="4" fill="none" stroke="#ffbf37" stroke-dasharray="4 3" stroke-width="1.5"/>
            <rect class="csLamp" x="${i ? 79 : 33}" y="150" width="14" height="4" rx="2" fill="#ff7162"/>`,
            )
            .join('')}
        </svg>
        <div class="csDemand">
          <div class="csPair"><span>Steer request</span><b class="amber" id="hwCmd"></b></div>
          <div class="csPair"><span>Wheel angle</span><b class="aqua" id="hwAngle"></b></div>
          <div class="csPair"><span>Drive</span><b id="hwDrive"></b></div>
          <div class="csBar"><b id="driveBar"></b></div>
          <div class="csPair"><span>Brake</span><b id="hwBrake"></b></div>
          <div class="csBar"><b id="brakeBar"></b></div>
        </div>
      </div>
      <div class="csResult"><span>Speed</span><strong id="hwResponse"></strong></div>
    </section>
  </div>
  <section class="panel csSteps">
    ${[
      [
        'Sensor inputs',
        ['GPS · simulated', 'IMU heading', 'Wheel encoder', 'LiDAR / radar', 'Leader gap'],
      ],
      [
        'Controller',
        ['Lookahead point', 'Bearing − heading', 'Steer request', 'Speed limit', 'Path check'],
      ],
      ['Commands', ['Decision', 'Target speed', 'Steering', 'Throttle / brake', 'Reason']],
      ['Feedback', ['New position', 'New heading', 'New speed', 'Wheel angle', 'Distance moved']],
    ]
      .map(
        ([title, labels], i) =>
          `<div class="csStep"><h2><b>${i + 1}</b>${title}${i === 3 ? icon('restart') : icon('arrow')}</h2>${labels.map((label, j) => `<div class="csPair"><span>${label}</span><b id="csV${i}${j}"></b></div>`).join('')}</div>`,
      )
      .join('')}
  </section>

  <section class="panel hardwareFlow">
    <div class="csHead"><h2>${icon('control')}Hardware signals</h2><span id="signalFrame"></span></div>
    <div id="signalParts" aria-label="Choose a simulated component">${parts.map(([name], i) => '<button data-part="' + i + '" aria-pressed="' + (i === 7) + '">' + name + '</button>').join('')}</div>
    <div class="signalCols">${['Input', 'How it works', 'Output'].map((name, i) => '<div><small>' + name + '</small><strong id="signalValue' + i + '"></strong><p id="signalNote' + i + '"></p></div>').join('')}</div>
  </section>
  <section class="panel csChecks">
    <div class="csChecksHead"><h2>${icon('activity')}Frame checks</h2><span id="csCount"></span><span class="csMinor">Select a check to see the calculation</span></div>
    <div class="csTabs">${details.map(([id, name]) => `<button data-proof="${id}">${name}</button>`).join('')}</div>
    <div id="csProof"></div>
    <details id="csSource">
      <summary>View source code and frame data</summary>
      <p>Internal units are decimetres, seconds and radians. Heading, bearing and error are in degrees. Pedals are percentages. GPS and central ranges use degrees and metres respectively.</p>
      <div class="csSourceGrid"><div><h3>Controller source</h3><pre id="csCode"></pre></div><div><h3>Captured signals</h3><pre id="csPacket"></pre></div></div>
    </details>
  </section>
  <div class="csBottom">Mapped pit ramps · offline simulation · 20 Hz range scans · 60 Hz control · up to 10 s of frame history per truck</div>`;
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
      `${r.key === 'front' ? 'LiDAR' : 'Radar'} ray #${r.index} returned ${m(r.distance)}. The mapped wall or range limit is ${m(r.expected)}. A hit over 0.50 m early and within 1.70 m of the centreline is a candidate. A route overlap and a candidate closer than 20.60 m trigger braking. Lost scans also stop the truck.`,
      `${s.candidates} candidates · nearest ${s.range === null ? 'none' : m(s.range)} · path overlap ${s.inPath ? 'yes' : 'no'} · ${o.obstacle ? 'stop requested' : 'clear'}`,
    ],
    route: [
      `The mine map is loaded before the run. Dijkstra compares the lengths of available roads. The controller checks the South road with live scans. Reported closures on the outer loop can divert a truck through a free bay before the turn. A reserved or obstructed bay cannot be used. Each pass follows the mapped exit.`,
      `Rim junction · direct ${num(branches[0].len / 10)} m · rim bypass ${num(branches[1].len / 10)} m · ${f.pass ? f.pass + ' bay detour' : f.unavailable ? 'Waiting for clearance' : f.path.length + ' current segments'}`,
    ],
    control: [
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
  if (trigger === 'Bay entry') return f.path[0]?.pass && f.progress >= f.path[0].entry;
  if (trigger === 'Loading') return f.state === 'loading';
  if (trigger === 'Unloading') return f.state === 'tip';
  if (trigger === 'Workshop return') return f.state === 'complete';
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
              : edge.from === 'dump'
                ? 'Return to workshop'
                : edge.to === 'load'
                  ? 'Spiral descent'
                  : 'South haul road';
  const info = f.depotHold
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
  $('csTruck').value = String(a.index);
  $('csTruck').disabled = test;
  $('labBadge').hidden = !test;
  $('csExit').hidden = !test;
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
  drawSignals(f);
  const note = review
    ? 'Reviewing a recorded frame. Latest returns to the paused truck. Play resumes from the latest frame.'
    : pending
      ? 'Input changed. Next frame applies it to the simulation.'
      : test
        ? 'Test drive. Use Play, Next frame or Run until. Returning restores your original fleet.'
        : '';
  $('csNote').hidden = !note;
  put('csNote', note);
  routePanel(f);
  drawRoute($('csMap'), f);
  $('csCap').value = String((review ? f.speedCap : a.speedCap) ?? '');
  $('csCap').disabled = review;
  put('hwCmd', angle(c.steer));
  put('hwAngle', angle(p.steer));
  put('hwDrive', pct(c.actuation.throttle));
  put('hwBrake', pct(c.actuation.brake));
  $('driveBar').style.width = c.actuation.throttle + '%';
  $('brakeBar').style.width = c.actuation.brake + '%';
  for (const [i, x] of [19, 107].entries()) {
    $('wheel' + i).setAttribute(
      'transform',
      'rotate(' + (p.steer * 180) / Math.PI + ' ' + x + ' 41)',
    );
    $('wheelCmd' + i).setAttribute(
      'transform',
      'rotate(' + (c.steer * 180) / Math.PI + ' ' + x + ' 41)',
    );
  }
  document.querySelectorAll('.csLamp').forEach((l) => (l.style.opacity = c.brake > 0 ? 1 : 0.13));
  put('hwResponse', num(o.speed * 0.36) + ' → ' + speed(p.speed));
  const cells = [
    [
      num(o.gps.lat, 6) + ', ' + num(o.gps.lon, 6),
      deg(o.heading),
      speed(o.speed),
      num(s.central.front) + ' / ' + num(s.central.radar) + ' m',
      Number.isFinite(o.gap) ? m(o.gap) : 'No leader',
    ],
    [
      c.holding ? 'Hold' : num(c.goal.x / 10, 2) + ', ' + num(c.goal.y / 10, 2) + ' m',
      deg(c.error),
      angle(c.steer),
      c.limiting + ' · ' + speed(c.target),
      o.noRoute ? 'No route' : o.obstacle ? 'Blocked' : s.inPath ? 'Beyond limit' : 'Clear',
    ],
    [
      c.action + (c.action === c.turn ? '' : ' · ' + c.turn),
      speed(c.target),
      angle(c.steer),
      pct(c.throttle) + ' / ' + pct(c.brake),
      c.reason,
    ],
    [
      num(p.x / 10, 3) + ', ' + num(p.y / 10, 3) + ' m',
      deg(((p.a * 180) / Math.PI + 450) % 360),
      speed(p.speed),
      angle(p.steer),
      num(f.travel * 1000, 2) + ' mm',
    ],
  ];
  cells.forEach((row, i) => row.forEach((v, j) => put('csV' + i + j, v)));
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
  if ($('csSource').open) {
    if ($('csCode').dataset.key !== key) {
      $('csCode').dataset.key = key;
      put('csCode', sourceFor(key));
      $('csCode').scrollTop = 0;
      $('csPacket').scrollTop = 0;
    }
    put('csPacket', signalsFor(f, key, prev));
  }
  const [explanation, values] = proofText(key, f, prev);
  const step = details.find((d) => d[0] === key);
  $('csProof').innerHTML =
    '<div><b>' +
    step[1] +
    ' · ' +
    (f.checks[key] === null ? 'Initial' : f.checks[key] ? 'Passed' : 'Review') +
    '</b><span>' +
    step[2] +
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

// Every value below is derived from the same captured controller frame.
// The explanation stays attached to the selected component during replay.
const coords = (q) => num(q.x / 10, 3) + ', ' + num(q.y / 10, 3) + ' m';
const parts = [
  [
    'GPS',
    ({ o }) => [
      coords(o),
      'The virtual mine supplies a local east and south position.',
      'Coordinate conversion',
      'A fixed geographic origin converts the simulated location to a GPS fix. The software converts it back to map coordinates.',
      num(o.gps.lat, 7) + '°, ' + num(o.gps.lon, 7) + '°',
      'Guidance uses this fix to locate the truck relative to its waypoint. No satellite link is involved.',
    ],
  ],
  [
    'IMU',
    ({ o, c, p }) => [
      deg(o.heading) + ' heading',
      'The simulated IMU reads the direction the truck faces at the start of this frame.',
      deg(c.bearing) + ' target bearing',
      'Subtract the heading from the waypoint bearing and wrap the difference to ±180°. With the brake held at a station the error is zero.',
      deg(c.error) + ' heading error',
      'The steering controller uses this error. Filtered yaw rate after motion is ' +
        angle(p.yawRate) +
        '/s.',
    ],
  ],
  [
    'Wheel encoder',
    ({ c, o, p }) => [
      speed(o.speed),
      'The encoder model reads wheel speed from the previous vehicle response. It assumes rolling without slip.',
      speed(c.target) + ' target',
      'The controller subtracts measured speed from target speed to request acceleration or braking.',
      num((c.target - o.speed) * 0.36, 3) + ' km/h error',
      'The next encoder sample uses the updated speed of ' + speed(p.speed) + '.',
    ],
  ],
  [
    'LiDAR',
    ({ s }) => [
      '97 front · 49 rear rays',
      'The simulated scanner casts rays to the nearest wall, rock or range limit at 20 Hz.',
      num(s.central.front) + ' m front',
      'The centre reading is the minimum of five central rays. Forward detection compares each hit with its mapped wall distance.',
      num(s.central.rear) + ' m rear',
      'Rear readings are displayed for monitoring. Only the forward scans enter the obstacle check.',
    ],
  ],
  [
    'Radar',
    ({ s }) => [
      '29 forward rays',
      'The virtual radar looks up to 30 m ahead over a 42° field of view.',
      num(s.central.radar) + ' m central range',
      'Each return is checked against the wall map. The controller uses forward radar and LiDAR candidates together.',
      s.candidates + ' combined candidates',
      'Only unexpected hits near the centreline qualify. Perception then checks whether they intersect the selected path.',
    ],
  ],
  [
    'Perception',
    ({ s, o }) => [
      s.compared + ' forward rays',
      s.candidates +
        ' ray returns passed the early-hit test. The nearest candidate is ' +
        (s.range === null ? 'absent' : m(s.range)) +
        '.',
      s.inPath ? 'On the path' : 'No overlap',
      'Check for overlap with the next 24.5 m. A return on the path within 20.6 m requests a stop. A lost scan also stops the truck.',
      o.obstacle ? 'Brake request' : 'Path check clear',
      'The controller combines this result with road availability, speed limits and fleet spacing.',
    ],
  ],
  [
    'Controller',
    ({ o, c }) => [
      speed(o.speed) + ' · ' + deg(o.heading),
      c.holding
        ? 'The truck is holding at the stop.'
        : 'The next reference point is ' +
          coords(c.goal) +
          '. The heading error is ' +
          deg(c.error) +
          '.',
      c.limiting + ' · ' + speed(c.target),
      'Pure pursuit computes steering. The lowest applicable speed limit sets the target. A blocked path overrides it with zero.',
      c.action + ' · ' + angle(c.steer),
      pct(c.throttle) + ' throttle and ' + pct(c.brake) + ' brake go to the simulated actuators.',
    ],
  ],
  [
    'Steering motor',
    ({ o, c, p, v }) => [
      angle(c.steer) + ' requested',
      'The motor compares the command with the previous wheel angle of ' + angle(o.steer) + '.',
      angle(v.change) + ' this frame',
      'The motor follows the request with a 0.10 s response time and a 2.4 rad/s turning limit.',
      angle(p.steer) + ' applied',
      'This wheel angle turns the truck as it moves and becomes the next steering feedback value.',
    ],
  ],
  [
    'Drive motor',
    ({ v, o, p }) => [
      pct(v.throttle) + ' throttle',
      'The speed controller sends a percentage demand. Starting speed is ' + speed(o.speed) + '.',
      num(v.drive / 10, 3) + ' m/s² drive',
      'Full throttle adds 1.90 m/s². Any braking request disables drive for this step.',
      speed(p.speed),
      'The model integrates drive minus braking for one frame. The encoder reads this speed next.',
    ],
  ],
  [
    'Brake',
    ({ v, o, p }) => [
      pct(v.brake) + ' brake',
      'The controller requests deceleration or a holding brake. Starting speed is ' +
        speed(o.speed) +
        '.',
      num(v.braking / 10, 3) + ' m/s² demand',
      'The brake scales from zero to 3.10 m/s² and overrides the drive motor. Speed is clamped at zero.',
      speed(p.speed),
      'The measured acceleration is ' +
        num(p.acc / 10, 3) +
        ' m/s². Holding a stationary truck produces zero movement.',
    ],
  ],
  [
    'Chassis',
    ({ f, o, p }) => [
      angle(p.steer) + ' · ' + speed(p.speed),
      'The motion model receives the applied wheel angle and the integrated speed.',
      num(f.travel * 1000, 2) + ' mm travelled',
      'A 3.80 m wheelbase bicycle model advances the pose from ' +
        coords(o) +
        ' using the midpoint heading.',
      coords(p),
      'The new pose supplies the next GPS and IMU inputs. The frame check compares it with the motion equation.',
    ],
  ],
  [
    'Dump bed',
    ({ f, p }) => [
      pct(100 * f.cargoBefore) + ' loaded',
      'The station sequence uses payload, arrival and elapsed service time. Its current state is ' +
        f.state +
        '.',
      deg(48 * f.bedBefore) + ' → ' + deg(48 * p.bed),
      'At the crusher the simulated hoist raises the bed, releases the load and lowers the bed. This is a timed service model.',
      pct(p.cargo * 100) + ' loaded',
      'The next frame uses the updated bed position and payload. The truck finishes service before departing.',
    ],
  ],
];
function drawSignals(f) {
  const selected = Number(document.querySelector('[data-part][aria-pressed=true]').dataset.part);
  const [name, describe] = parts[selected],
    c = f.control;
  const values = describe({ f, c, o: c.obs, s: c.obs.evidence, p: f.after, v: c.actuation });
  put('signalFrame', name + ' · ' + f.truck + ' · #' + f.tick + ' · simulated');
  for (let i = 0; i < 3; i++) {
    put('signalValue' + i, values[i * 2]);
    put('signalNote' + i, values[i * 2 + 1]);
  }
}
