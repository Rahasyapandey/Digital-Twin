import { resumeStation } from '../control/stations.js';
import { bayEdges, destinations, retarget } from '../planning/destination.js';
import { createSimulation, STEP_SECONDS as dt } from '../simulation/workflow.js';
import { profiles, channels, phase, locations } from './catalog.js';
import { measure } from './signals.js';
import { dispatch, bayOwner } from './traffic.js';

export function newFleet(roadAt) {
  const fleet = {
    time: 0,
    ticks: 0,
    rock: false,
    roadAt,
    assets: profiles.map((p, i) => {
      const run = createSimulation('clear', roadAt);
      run.truck.limit = p.max;
      for (let j = 0; j < [7, 32, 55][i] * 60; j++) run.step();
      const a = {
        p,
        index: i,
        run,
        log: [],
        history: [],
        channels: channels(p),
        fuel: 78 - i * 13,
        distance: 0,
        delivered: 0,
        trips: 0,
        now: 0,
        request: false,
        mission: null,
        draft: '',
        pending: null,
        arrival: null,
      };
      a.values = measure(a, 0);
      return a;
    }),
  };
  for (const a of fleet.assets) Object.defineProperty(a, 'fleet', { value: fleet });
  for (let i = 0; i < 1200; i++) advance(fleet);
  return fleet;
}

function event(a, msg, kind = 'info') {
  a.log.unshift({ time: a.now, msg, kind });
  a.log.length = Math.min(a.log.length, 150);
}
function reached(a, target) {
  if (a.arrival) return;
  a.arrival = { target, time: a.now };
  event(a, 'Arrived · ' + locations[target] + ' · release required', 'ok');
}
function begin(a, target) {
  const late = retarget(a.run.truck, target);
  a.mission = target;
  a.pending = null;
  event(a, 'Route set · ' + locations[target] + (late ? ' on next pass' : ''), 'ok');
}
export function destinationIssue(a, target) {
  if (!Object.hasOwn(destinations, target)) return 'Unknown destination';
  if (a.mission || a.pending || a.request)
    return 'Release ' + a.p.id + ' before assigning a new destination';
  const t = a.run.truck;
  if (t.leaving || t.mergeWait || t.route[0]?.bay)
    return 'Wait for ' + a.p.id + ' to rejoin the road';
  if (target === 'south' && a.fleet.rock) return 'Clear the main lane to reach South bay';
  if (bayEdges[target]) {
    const owner = bayOwner(a.fleet, bayEdges[target]);
    if (owner) return locations[target] + ' reserved by ' + owner.p.id;
  }
  return '';
}

export function assignDestination(a, target) {
  const issue = destinationIssue(a, target);
  if (issue) throw new Error(issue);
  const t = a.run.truck;
  a.draft = '';
  if (!t.route.length) {
    if (target === t.target) {
      a.mission = target;
      t.direct = true;
      if (t.state === 'complete') t.state = 'held';
      reached(a, target);
      return 'Staying until release';
    }
    a.pending = target;
    event(a, 'After service · ' + locations[target]);
    return 'Queued after current stop';
  }
  begin(a, target);
  return 'Assigned until release';
}

// Cancel the operator goal, leaving any active loading or tipping intact.
// Never jump sideways to the haul road when already inside a parking bay.
export function releaseDestination(a) {
  if (!a.mission && !a.pending && !a.request) return false;
  const t = a.run.truck;
  const goal = a.mission || a.pending;
  const active = !!a.mission;
  a.mission = a.pending = a.arrival = null;
  a.request = false;
  const edge = t.route[0];
  if (edge?.bay) {
    if (t.parked) t.mergeWait = true;
    else if (t.s <= edge.entry) t.route[0] = edge.base;
    else t.leaving = true;
  }
  if (active && edge) retarget(t, t.cargo ? 'dump' : 'load');
  t.direct = false;
  if (!edge) resumeStation(t, (msg) => event(a, msg));
  event(a, 'Released · ' + (locations[goal] || 'Next free bay') + ' · auto haul', 'ok');
  return true;
}
export function requestStop(a) {
  const t = a.run.truck;
  if (a.mission || a.pending) return false;
  if (a.request) return releaseDestination(a);
  if (t.leaving || t.mergeWait || t.route[0]?.bay) return false;
  a.request = true;
  a.draft = '';
  event(a, 'Stop requested · next free bay');
  return true;
}

// A new road closure cannot appear beneath a truck or beyond its last turn.
export function rock(fleet) {
  if (
    !fleet.rock &&
    fleet.assets.some((a) => {
      const t = a.run.truck,
        e = t.route[0];
      return (
        a.pending === 'south' ||
        a.mission === 'south' ||
        e?.name === 'main' ||
        (e?.to === 'A' && !t.diverted && t.s > 75)
      );
    })
  )
    return false;
  fleet.rock = !fleet.rock;
  for (const a of fleet.assets) {
    a.run.scene.rock = fleet.rock ? [531, 574] : null;
    a.run.truck.nextScan = 0;
    event(a, fleet.rock ? 'Main lane obstructed' : 'Main lane cleared', fleet.rock ? 'warn' : 'ok');
  }
  return true;
}
export function status(a) {
  const t = a.run.truck;
  if (t.mergeWait) return 'Yielding';
  if (t.parked) return a.mission ? 'Holding' : 'Parked';
  if (t.control?.target === 0 && t.control?.reason.startsWith('Spacing'))
    return t.v ? 'Slowing' : 'Yielding';
  if (a.request && t.state === 'drive') return 'Bay requested';
  return phase[t.state] || 'In transit';
}
export function advance(fleet) {
  fleet.time = ++fleet.ticks * dt;
  for (const a of fleet.assets) {
    a.now = fleet.time;
    if (a.run.truck.state === 'complete') {
      a.trips++;
      event(a, 'Cycle ' + a.trips + ' complete', 'ok');
      const prev = a.run.truck;
      a.run = createSimulation('clear', fleet.roadAt);
      a.run.truck.pose = prev.pose;
      a.run.truck.odo = prev.odo;
      if (fleet.rock) a.run.scene.rock = [531, 574];
    }
    if (a.pending && a.run.truck.route.length) begin(a, a.pending);
  }
  dispatch(fleet);
  for (const a of fleet.assets) {
    const t = a.run.truck,
      old = t.state;
    t.limit = a.p.max;
    a.run.step();
    if (a.mission === t.target && (!t.route.length || t.parked)) reached(a, t.target);
    a.distance += (t.v * dt) / 10;
    const c = t.control;
    if (old !== t.state) {
      if (t.state === 'lower') {
        a.delivered += a.p.cap * a.p.fill;
        event(a, 'Unloaded ' + (a.p.cap * a.p.fill).toFixed(1) + ' t', 'ok');
      }
      if (t.state === 'held') event(a, 'Holding · press Release to resume', 'ok');
      if (t.state === 'loading') event(a, 'Excavator loading');
      if (old === 'loading' && t.state === 'drive')
        event(a, 'Loaded · heading to ' + locations[a.pending || t.target], 'ok');
      if (t.state === 'replan') event(a, 'Bypass selected', 'warn');
      if (t.state === 'parked') event(a, t.route[0].bay + ' bay · lane clear', 'ok');
      if (t.state === 'merge') event(a, 'Gap clear · rejoining', 'ok');
    }
    // Keep the live dashboard on the exact controller tick, even when stepping.
    // The chart and CSV history remain at five samples per simulated second.
    a.frame = c;
    a.values = measure(a, a.now);
    if (a.lastAction !== c.action) {
      event(
        a,
        c.action + ' · ' + c.reason,
        c.action === 'Stop' || c.action === 'Brake' ? 'warn' : 'info',
      );
      a.lastAction = c.action;
    }
    if (fleet.ticks % 12 !== 0) continue;
    a.fuel = Math.max(0, a.fuel - ((a.values.flow * 0.2) / 3600 / 800) * 100);
    a.values.fuel = a.fuel;
    a.history.push({
      time: a.now,
      values: a.values,
      state: status(a),
      action: c.action,
      turn: c.turn,
      reason: c.reason,
      target: t.target,
      assignment: a.pending || a.mission || '',
      leader: t.leader,
      delivered: a.delivered,
    });
    if (a.history.length > 1500) a.history.shift();
  }
}
export function csv(fleet) {
  const keys = [...new Set(fleet.assets.flatMap((a) => a.channels.map((c) => c.id)))];
  const digits = new Map(fleet.assets[0].channels.map((c) => [c.id, Math.max(c.digits, 3)]));
  return [
    [
      'time_s',
      'truck_id',
      'state',
      'target',
      'assignment',
      'command',
      'turn',
      'reason',
      'leader',
      'delivered_t',
      ...keys,
    ].join(','),
    ...fleet.assets.flatMap((a) =>
      a.history.map((h) =>
        [
          h.time.toFixed(2),
          a.p.id,
          h.state,
          h.target,
          h.assignment,
          h.action,
          h.turn,
          h.reason,
          h.leader,
          h.delivered.toFixed(2),
          ...keys.map((k) => h.values[k]?.toFixed(digits.get(k) ?? 3) ?? ''),
        ].join(','),
      ),
    ),
  ].join('\n');
}
