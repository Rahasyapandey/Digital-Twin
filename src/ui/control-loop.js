import { routeMetres, destinations } from '../planning/destination.js';
import { locations } from '../engine/catalog.js';
import { icon } from './icons.js';

const el = (id) => document.getElementById(id);
function put(id, text) {
  const node = el(id);
  if (node.textContent !== text) node.textContent = text;
}
const show = (x, d = 1) => Number(x.toFixed(d)).toFixed(d).replace('-', '−');
const deg = (x, d = 1) => show(x, d) + '°';
const kmh = (x, d = 2) => show(x, d) + ' km/h';
const m = (x) => (Number.isFinite(x) ? show(x, 2) + ' m' : '—');
const percentage = (x) => (x > 1e-7 && x < 0.05 ? '<0.1%' : show(x, 1) + '%');

export function drawLoop(a, fleet, paused) {
  const { frame: c, values: v } = a;
  const o = c.obs;
  const scan = o.evidence;
  const action = c.action;
  // A command can change between two control ticks while the fleet is paused.
  const justReleased = !a.mission && c.reason === 'Holding until release';
  const reason = justReleased ? 'Released · next step pending' : c.reason;
  const distance = c.lookahead / 10;
  const delta = v.speedRef - v.encoder;
  const diff = Math.abs(delta) > 1e-6;
  const threshold = scan.stopRange / 10;
  const gap = scan.range === null ? null : scan.range / 10;
  const source = {
    Route: 'Route or truck',
    Curve: 'Curve',
    Arrival: 'Arrival',
    Traffic: 'Traffic',
    Obstacle: 'Obstacle',
    Hold: 'Stationary',
  }[c.limiting];
  const step = c.dt * 1000;
  put(
    'sample',
    (paused ? 'Paused' : 'Live') +
      '  ·  ' +
      fleet.time.toFixed(3) +
      ' s  ·  ' +
      show(step, 2) +
      ' ms / step',
  );
  put('gpsLat', o.gps.lat.toFixed(6) + '°N');
  put('gpsLon', o.gps.lon.toFixed(6) + '°E');
  const t = a.run.truck;
  const goal = a.pending || a.mission || (a.request && t.route[0]?.bay?.toLowerCase()) || t.target;
  const holding = t.state === 'held' || (t.parked && !t.mergeWait);
  put(
    'goalMode',
    a.pending
      ? 'Queued'
      : holding
        ? 'Holding'
        : a.arrival
          ? 'At stop'
          : a.mission || a.request
            ? 'Assigned'
            : 'Auto goal',
  );
  put(
    'activeGoal',
    locations[goal] +
      (a.pending || !t.route.length || holding || t.mergeWait
        ? ''
        : ' · ' + show(routeMetres(t)) + ' m'),
  );
  el('goalInput').title =
    'Destination at ' +
    destinations[goal].lat.toFixed(6) +
    '°N, ' +
    destinations[goal].lon.toFixed(6) +
    '°E. Distance follows the route.';
  put('headingVal', deg(o.heading, 2));
  put('bearingVal', c.holding ? 'Hold' : deg(c.bearing, 2));
  put('speedIn', kmh(v.encoder));
  put('frontVal', m(scan.central.front));
  put('radarVal', m(scan.central.radar));
  put('gapVal', Number.isFinite(o.gap) ? m(o.gap / 10) : 'No leader');
  const wrap = Math.abs(c.bearing - o.heading) > 180;
  const subtraction = deg(c.bearing, 2) + ' − ' + deg(o.heading, 2);
  put(
    'headingEq',
    c.holding
      ? 'Hold position'
      : (wrap ? 'Wrap(' + subtraction + ')' : subtraction) + ' ≈ ' + deg(c.error, 2),
  );
  put(
    'turnRule',
    c.holding
      ? 'No steering correction needed.'
      : (c.turn === 'Straight'
          ? 'Under 2.01° → straight'
          : c.error < 0
            ? 'Negative error → steer left'
            : 'Positive error → steer right') +
          ' · ' +
          show(distance, 2) +
          ' m ahead',
  );
  put(
    'scanRule',
    o.obstacle
      ? scan.quality === 'Lost'
        ? 'Scan unavailable → stop'
        : 'On path · ' + show(gap, 2) + ' m < ' + show(threshold) + ' m → stop'
      : scan.inPath
        ? 'Object outside stop zone'
        : scan.candidates
          ? 'Object off route → path clear'
          : 'No unexpected return → path clear',
  );
  el('scanRule').className = o.obstacle ? 'bad' : 'ok';
  put(
    'limitRule',
    c.holding
      ? reason
      : c.limiting === 'Obstacle'
        ? 'Obstacle overrides speed limits'
        : source + ' sets the lowest limit · ' + kmh(v.speedRef),
  );
  const pedal =
    c.target === 0 && o.speed === 0
      ? 'Hold brake'
      : !diff
        ? 'Maintain speed'
        : delta > 0
          ? 'Throttle'
          : 'Brake';
  let precision = 2;
  while (diff && precision < 6 && show(v.speedRef, precision) === show(v.encoder, precision))
    precision++;
  put(
    'effortRule',
    show(v.speedRef, precision) +
      (diff ? (delta > 0 ? ' > ' : ' < ') : ' = ') +
      show(v.encoder, precision) +
      ' km/h → ' +
      pedal,
  );
  if (el('action').textContent !== action) {
    put('action', action);
    el('direction').innerHTML = icon(action);
    el('maneuver').dataset.action = action;
  }
  put('why', c.action === 'Slow' && c.turn !== 'Straight' ? c.turn + ' · ' + reason : reason);
  put('cmdSteer', deg(v.steerRef, 2));
  put('cmdSpeed', kmh(v.speedRef));
  for (const [id, val] of [
    ['power', c.throttle],
    ['brake', c.brake],
  ]) {
    put(id + 'Val', percentage(val));
    el(id + 'Meter').style.width = val + '%';
  }
  put('realHeading', deg(v.heading, 2));
  put('realSpeed', kmh(v.speed));
  put('realSteer', deg(v.steer, 2));
  put('offsetVal', show(v.track, 2) + ' m');
  if (el('equations').hidden) return;
  put(
    'detectMath',
    'Simulated GPS gives a local position of ' +
      show(o.x / 10, 2) +
      ' m east and ' +
      show(o.y / 10, 2) +
      ' m south of the map origin. ' +
      scan.compared +
      ' forward rays compared with mapped walls. ' +
      scan.candidates +
      ' unexpected returns. ' +
      (gap === null
        ? 'No obstacle candidate.'
        : 'Nearest candidate at ' +
          show(gap, 2) +
          ' m. ' +
          (scan.inPath ? 'It intersects the route.' : 'No candidate intersects the route.')) +
      ' A route obstruction inside ' +
      show(threshold) +
      ' m triggers a stop. The input panel shows the central ranges.',
  );
  put(
    'steerMath',
    c.holding
      ? 'The truck is stationary. The controller requests neutral steering.'
      : 'Pure pursuit uses a ' +
          show(c.axle / 10) +
          ' m wheelbase. ' +
          (wrap ? 'The heading error wraps to the shortest turn. ' : '') +
          'atan(2 × ' +
          show(c.axle / 10) +
          ' × sin(' +
          deg(c.error, 2) +
          ') / ' +
          show(distance, 2) +
          ') ≈ ' +
          deg(v.steerRef, 2) +
          '. Steering is capped at ±49.27°. Commands under about 2.01° in magnitude are labelled Straight.',
  );
  put(
    'speedMath',
    Object.entries(c.limits)
      .map(([key, value]) => key + ' ' + (Number.isFinite(value) ? show(value * 0.36, 2) : '—'))
      .join(' · ') +
      ' km/h. ' +
      (c.holding || o.obstacle
        ? c.reason + ' overrides the limits and sets 0 km/h. '
        : 'The lowest limit wins. ') +
      'Distance to the planned stop is ' +
      show(c.remaining / 10, 2) +
      ' m.',
  );
  put(
    'effortMath',
    (c.target === 0 && o.speed === 0
      ? 'The holding brake keeps the truck at rest. '
      : 'Speed error ' +
        show(delta, 4) +
        ' km/h ÷ 3.6 ÷ ' +
        show(c.dt, 5) +
        ' s, limited to −3.1 through +1.9 m/s², gives ' +
        show(c.effort / 10, 3) +
        ' m/s². ' +
        (c.effort < 0
          ? 'Brake uses the fraction of 3.1 m/s². '
          : c.effort > 0
            ? 'Throttle uses the fraction of 1.9 m/s². '
            : '')) +
      'Steering moves from ' +
      deg((o.steer * 180) / Math.PI, 2) +
      ' to ' +
      deg(v.steer, 2) +
      ' this step.',
  );
}
