import { initShift, endShift, returnToYard, wash } from './shift-cycle.js';
import { unloadTarget, emptyTarget } from '../control/stations.js';
import { setupOperator, recordStep } from './operator.js';
import { headway, schedule, stage, stations, audit } from './schedule.js';
import { edges, sample, slotPitch } from '../world/route-map.js';
import { sites, bayBlocked } from '../world/obstacles.js';
import { setDetour } from '../planning/detours.js';
import { capture } from './frames.js';
import { resumeStation } from '../control/stations.js';
import { bayEdges, destinations, retarget } from '../planning/destination.js';
import { createSimulation, STEP_SECONDS as dt } from '../simulation/workflow.js';
import { profiles, channels, phase, locations } from './catalog.js';
import { measure } from './signals.js';
import { dispatch, bayOwner } from './traffic.js';

export function newFleet(roadAt, testRun = false, profile = profiles[0]) {
  const fleet = {
    time: 0,
    ticks: 0,
    testRun,
    headway,
    dispatchHeld: false,
    line: [],
    releases: 0,
    lastRelease: -Infinity,
    zones: Object.fromEntries(stations.map((k) => [k, { owner: null, waiting: [] }])),
    minimum: Infinity,
    nearest: Infinity,
    contacts: 0,
    overlap: false,
    rock: false,
    rocks: [],
    points: [],
    bypassClosed: false,
    roadAt,
    assets: (testRun ? [profile] : profiles).map((p, i) => {
      const run = createSimulation('clear', roadAt);
      run.truck.limit = p.max;

      const a = {
        p,
        index: i,
        run,
        log: [],
        history: [],
        frames: [],
        channels: channels(p),
        fuel: 92 - i * 4,
        distance: 0,
        delivered: 0,
        trips: 0,
        now: 0,
        request: false,

        speedCap: null,
        mission: null,
        draft: '',
        pending: null,
        arrival: null,
      };

      return a;
    }),
  };
  setupOperator(fleet);
  initShift(fleet);
  for (const a of fleet.assets) Object.defineProperty(a, 'fleet', { value: fleet });
  if (!testRun) {
    for (const a of fleet.assets) {
      stage(a, fleet, true);
      event(a, 'Workshop · staged in slot ' + (a.index + 1));
    }
    advance(fleet);
  } else {
    const t = fleet.assets[0].run.truck;
    t.s = (profiles.length - 1) * slotPitch;
    t.pose = sample(edges[0], t.s);
    t.nextScan = 0;
  }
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
  if (a.fleet.closing) return 'The shift is ending. Release existing orders to return home.';
  if (!Object.hasOwn(destinations, target)) return 'Unknown destination';
  if (a.mission || a.pending || a.request)
    return 'Release ' + a.p.id + ' before assigning a new destination';
  const t = a.run.truck;
  if (t.leaving || t.mergeWait || t.route[0]?.base || t.route.some((e) => e.pass))
    return 'Wait for ' + a.p.id + ' to rejoin the road';
  if (target === 'south' && a.fleet.rock) return 'Clear the main lane to reach South bay';
  if (bayEdges[target]) {
    if (bayBlocked(a.fleet, bayEdges[target])) return locations[target] + ' is blocked by a rock';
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
  if (t.staged && target === 'start') {
    t.depotHold = true;
    t.target = 'start';
    a.mission = 'start';
    reached(a, 'start');
    return 'Holding this workshop slot until release';
  }
  if (!t.route.length) {
    if (target === t.target) {
      a.mission = target;
      t.direct = true;
      if (t.state === 'complete') t.state = 'held';
      if (!t.dock) reached(a, target);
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
  if (edge?.returnEdge?.bay) t.route[0] = { ...edge, returnEdge: edge.base };
  if (active && edge && !t.depotHold) retarget(t, t.cargo ? unloadTarget(t) : emptyTarget(t));
  if (t.depotHold) t.target = 'load';
  t.depotHold = false;
  t.direct = false;
  if (!edge && t.state === 'held' && t.target === 'start' && !t.cargo)
    t.state = t.closing ? 'offDuty' : 'complete';
  else if (!edge) resumeStation(t, (msg) => event(a, msg));
  event(a, 'Released · ' + (locations[goal] || 'Next free bay') + ' · auto haul', 'ok');
  return true;
}
export function requestStop(a) {
  if (a.fleet.closing && !a.request) return false;
  const t = a.run.truck;
  if (a.mission || a.pending) return false;
  if (a.request) return releaseDestination(a);
  if (t.leaving || t.mergeWait || t.route[0]?.base || t.route.some((e) => e.pass)) return false;
  a.request = true;
  a.draft = '';
  event(a, 'Stop requested · next free bay');
  return true;
}

// Scenario edits are atomic and never place a rock under a moving truck.
export function toggleSite(fleet, id) {
  const site = sites[id];
  if (!Object.hasOwn(sites, id)) return 'Unknown road section';
  const remove = fleet.rocks.includes(id);
  if (!remove) {
    const owner = site.edge.bay && bayOwner(fleet, site.edge);
    if (owner) return site.label + ' is reserved by ' + owner.p.id + '.';
    for (const a of fleet.assets) {
      const t = a.run.truck,
        e = t.route[0];
      if (
        id === 'main' &&
        (a.pending === 'south' ||
          a.mission === 'south' ||
          e?.name === 'main' ||
          (e?.to === 'A' && !t.diverted && t.s > e.len - 75 && !t.mainSeen))
      )
        return 'Keep the South approach clear for ' + a.p.id + '.';
      if (
        id === 'bypass' &&
        (e?.name === 'bypass' ||
          (e?.to === 'A' && t.route[1]?.name === 'bypass' && t.s > e.len - 75 && t.v > 0))
      )
        return 'Wait for ' + a.p.id + ' to leave the rim bypass.';
      if (
        site.alternate &&
        e &&
        (e.base || e) === site.edge &&
        !e.pass &&
        e.bay !== site.alternate &&
        t.s + (t.v * t.v) / 60 > bayEdges[site.alternate.toLowerCase()].entry &&
        (t.s > bayEdges[site.alternate.toLowerCase()].entry ||
          bayOwner(fleet, bayEdges[site.alternate.toLowerCase()]) ||
          bayBlocked(fleet, bayEdges[site.alternate.toLowerCase()])) &&
        t.s < site.s
      )
        return (
          a.p.id + ' has passed the ' + site.alternate + ' turn. Wait for it to clear the road.'
        );
      const distance = Math.hypot(t.pose.x - site.x, t.pose.y - site.y);
      if (distance < 62 + (t.v * t.v) / 60) return a.p.id + ' is too close. Wait for it to pass.';
    }
  }
  fleet.rocks = remove ? fleet.rocks.filter((key) => key !== id) : [...fleet.rocks, id];
  fleet.rock = fleet.rocks.includes('main');
  fleet.bypassClosed = fleet.rocks.includes('bypass');
  fleet.points = fleet.rocks.map((k) => [sites[k].x, sites[k].y]);
  for (const a of fleet.assets) {
    updateScene(a, fleet);
    const t = a.run.truck;
    if (!fleet.rock) t.mainSeen = false;
    t.nextScan = 0;
    event(a, site.label + (remove ? ' cleared' : ' obstructed'), remove ? 'ok' : 'warn');
  }
  return '';
}
function updateScene(a, fleet) {
  a.run.scene.rocks = fleet.points;
  a.run.scene.rock = fleet.points[0] || null;
}
export function rock(fleet) {
  return !toggleSite(fleet, 'main');
}
export function setSpeedCap(a, value) {
  if (value !== null && ![4, 8, 12].includes(value)) throw new Error('Unknown speed limit');
  a.speedCap = value;
  event(a, value === null ? 'Truck speed limit restored' : 'Speed cap · ' + value + ' km/h');
}
export function status(a) {
  const t = a.run.truck;
  if (t.state === 'offDuty') return 'Off shift';
  if (t.depotHold) return 'Holding';
  if (t.staged) return 'Workshop';
  if (t.yieldTo && !t.v) return 'Queued';
  if (t.noRoute) return 'No route';
  if (t.route[0]?.pass && t.state === 'drive' && t.control?.target > 0) return 'Detour';
  if (t.mergeWait) return 'Yielding';
  if (t.parked) return a.mission ? 'Holding' : 'Parked';
  if (t.control?.target === 0 && t.control?.reason.startsWith('Spacing'))
    return t.v ? 'Slowing' : 'Yielding';
  if (a.request && t.state === 'drive') return 'Bay requested';
  return phase[t.state] || 'In transit';
}
export function advance(fleet) {
  if (fleet.completedAt !== null) return;
  fleet.time = ++fleet.ticks * dt;
  if (!fleet.testRun && fleet.time >= fleet.duration) endShift(fleet);

  for (const a of fleet.assets) {
    a.now = fleet.time;
    if (a.run.truck.state === 'complete' && fleet.closing) a.run.truck.state = 'offDuty';
    if (a.run.truck.state === 'complete') {
      if (!a.trips) event(a, 'Returned to workshop');
      const prev = a.run.truck;
      a.run = createSimulation('clear', fleet.roadAt);
      a.run.truck.outlet = a.outlet;
      a.run.truck.pose = prev.pose;
      a.run.truck.steer = prev.steer;
      a.run.truck.odo = prev.odo;
      a.run.truck.roll = prev.roll;
      a.run.truck.pumpTurns = prev.pumpTurns;
      updateScene(a, fleet);
      if (!fleet.testRun) stage(a, fleet);
    }
    if (a.pending && a.run.truck.route.length) begin(a, a.pending);
    returnToYard(fleet, a);
  }
  dispatch(fleet);
  schedule(fleet, event);
  for (const a of fleet.assets) {
    const t = a.run.truck,
      old = t.state;

    t.bypassClosed = fleet.bypassClosed;
    t.limit = Math.min(a.p.max, a.speedCap === null ? Infinity : a.speedCap / 0.36);
    setDetour(fleet, a);
    t.kind = a.p.kind;
    t.bayGranted = fleet.zones[t.target === 'plant' ? 'plant' : 'dump'].owner === a;
    t.ratedKg = a.p.cap * a.p.fill * 1000;
    a.run.step();
    if (t.detourChanged)
      event(a, 'Passing via ' + t.route.find((e) => e.pass)?.pass + ' bay', 'warn');
    if (a.mission === t.target && !t.dock && (!t.route.length || t.parked)) reached(a, t.target);
    if (old === 'lower' && t.state !== 'lower' && !t.cargo && !t.bed) {
      a.trips++;
      event(a, 'Haul ' + a.trips + ' complete · bed down', 'ok');
    }
    const frame = capture(a, fleet);
    a.distance += frame.travel;
    const c = t.control;
    if (old !== t.state) {
      const place = t.target === 'plant' ? 'Wash plant' : 'Dumping bay';
      if (t.state === 'offDuty') event(a, 'End of shift · parked at workshop', 'ok');
      if (t.state === 'dumpBay') event(a, place + ' · apron reserved');
      if (t.state === 'select') event(a, 'Stopped · shift to reverse');
      if (t.state === 'reverse') event(a, 'Reversing to ' + place.toLowerCase(), 'warn');
      if (t.state === 'dumpHold') event(a, 'Interlock · ' + c.reason, 'warn');
      if (t.state === 'docked') event(a, 'Dock confirmed · lift enabled', 'ok');
      if (t.state === 'lower') {
        a.delivered += a.p.cap * a.p.fill;
        event(a, 'Unloaded ' + (a.p.cap * a.p.fill).toFixed(1) + ' t', 'ok');
      }
      if (t.state === 'held') event(a, 'Holding · press Release to resume', 'ok');
      if (t.state === 'loading') event(a, 'Excavator loading');
      if (old === 'loading' && t.state === 'drive')
        event(a, 'Loaded · heading to ' + locations[a.pending || t.target], 'ok');
      if (t.state === 'replan' && t.diverted) event(a, 'Bypass selected', 'warn');
      if (t.state === 'parked') event(a, t.route[0].bay + ' bay · lane clear', 'ok');
      if (t.state === 'merge') event(a, 'Gap clear · rejoining', 'ok');
    }
    // Keep the live dashboard on the exact controller tick, even when stepping.
    // The chart and CSV history remain at five samples per simulated second.
    a.frame = c;
    a.values = measure(a, a.now);
    frame.readings = a.values;
    a.engineTurns = (a.engineTurns || 0) + (a.values.rpm * dt) / 60;
    frame.engineTurns = a.engineTurns;
    recordStep(fleet, a, frame, old);
    if (a.lastAction !== c.action) {
      event(
        a,
        c.action + ' · ' + c.reason,
        c.action === 'Stop' || c.action === 'Brake' ? 'warn' : 'info',
      );
      a.lastAction = c.action;
    }
    if (fleet.ticks % 12 !== 0 && fleet.ticks !== 1) continue;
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
      trips: a.trips,
      staged: !!t.staged,
      zone: t.zone,
      yieldTo: t.yieldTo,
      delivered: a.delivered,
    });
    if (a.history.length > 1500) a.history.shift();
  }
  audit(fleet);
  wash(fleet, dt);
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
      'completed_cycles',
      'workshop_queue',
      'service_zone',
      'yielding_to',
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
          h.trips,
          h.staged,
          h.zone,
          h.yieldTo,
          h.delivered.toFixed(2),
          ...keys.map((k) => h.values[k]?.toFixed(digits.get(k) ?? 3) ?? ''),
        ].join(','),
      ),
    ),
  ].join('\n');
}
