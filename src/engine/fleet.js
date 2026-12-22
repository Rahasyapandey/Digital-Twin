import { createSimulation, STEP_SECONDS } from '../simulation/workflow.js';
import { profiles, channels, faults, phase, wheels, clock } from './catalog.js';
import { measure } from './signals.js';
import { forecast } from './forecast.js';
import { edges } from '../world/route-map.js';
const dt = STEP_SECONDS;
export function newFleet(roadAt) {
  const fleet = {
    time: 0,
    ticks: 0,
    rock: false,
    roadAt,
    assets: profiles.map((p, i) => {
      const run = createSimulation('clear', roadAt);
      // Start on different stretches of the same single-lane underground loop.
      for (let j = 0; j < [14, 37, 60][i] * 60; j++) run.step();
      const a = {
        p,
        index: i,
        run,
        issues: [],
        log: [],
        history: [],
        channels: channels(p),
        fuel: 78 - i * 13,
        distance: 0,
        delivered: 0,
        trips: 0,
        now: 0,
        down: 0,
        health: 100,
        level: 0,
        completed: [],
      };
      update(a, 0);
      event(a, 'Monitoring ' + a.channels.length + ' channels');
      return a;
    }),
  };
  for (let i = 0; i < 1200; i++) advance(fleet);
  for (const a of fleet.assets) event(a, 'Fleet link established', 'ok');
  return fleet;
}
function event(a, msg, kind = 'info') {
  a.log.unshift({ time: a.now, msg, kind });
  a.log.length = Math.min(a.log.length, 150);
}
export function inject(a, type, severity = 1, key = 'fl') {
  const spec = faults[type];
  if (!spec || !Number.isFinite(severity) || severity <= 0)
    throw new Error('Invalid fault type or rate');
  if (type === 'tire' && !a.channels.some((c) => c.id === key && c.unit === 'psi'))
    throw new Error('Missing wheel on ' + a.p.id);
  const id = type === 'tire' ? key : spec.key;
  if (a.issues.some((f) => f.key === id)) return;
  const baseline = type === 'tire' ? a.p.psi : { pump: 204, brakes: 91, heat: 82, bearing: 1.85 }[type];
  const unit = type === 'tire' ? -a.p.psi : type === 'pump' ? -1 : 1;
  const f = {
    ...spec,
    type,
    key: id,
    start: a.now,
    baseline,
    threshold: spec.rate ? baseline + unit * spec.stop : null,
    warning: spec.rate ? baseline + unit * spec.warn : null,
    level: 0,
    severity,
    damage: 0,
    before: { ...a.values },
    name: spec.name + (type === 'tire' ? ' · ' + wheels[id] : ''),
  };
  a.issues.push(f);
  event(a, f.name + ' injected', 'warn');
  update(a, 0);
  return f;
}
export function repair(a, key) {
  const found = a.issues.filter((f) => !key || f.key === key);
  if (!found.length) return;
  a.issues = a.issues.filter((f) => !found.includes(f));
  for (const f of found) {
    a.completed.unshift({ ...f, end: a.now });
    if (a.completed.length > 50) a.completed.pop();
    event(a, f.name + ' · serviced', 'ok');
  }
  update(a, 0);
}
export function rock(fleet) {
  fleet.rock = !fleet.rock;
  for (const a of fleet.assets) {
    a.run.scene.rock = fleet.rock ? [531, 574] : null;
    event(a, fleet.rock ? 'Rock placed on main lane' : 'Main lane cleared', fleet.rock ? 'warn' : 'ok');
  }
}
function update(a, delta) {
  const { p, run, issues } = a;
  const radar = issues.some((f) => f.type === 'radar'),
    dust = issues.some((f) => f.type === 'dust');
  run.scene.noRadar = radar;
  run.scene.lensDust = dust;
  for (const f of issues)
    if (f.rate) f.damage = Math.min(f.stop * 1.13, f.damage + delta * f.rate * f.severity);
  a.values = measure(a, a.now);
  let risk = 0;
  for (const f of issues) {
    const degree = f.rate ? (a.values[f.key] - f.baseline) / (f.threshold - f.baseline) : 0.57;
    const next = f.rate
      ? Math.max(f.level, degree >= 1 ? 2 : degree >= f.warn / f.stop ? 1 : 0)
      : radar && dust
        ? 2
        : 1;
    if (next !== f.level) {
      event(
        a,
        f.name + (next === 2 ? ' · stop requested' : ' · reduced speed'),
        next === 2 ? 'bad' : 'warn',
      );
      if (next === 2 && f.rate) {
        f.crossed = a.now;
        if (f.expected)
          event(a, 'First forecast error · ' + Math.abs(f.expected - a.now).toFixed(1) + ' s');
      }
    }
    f.level = next;
    risk += Math.max(0, degree) * 0.6;
  }
  a.level = Math.max(0, ...issues.map((f) => f.level));
  a.health = Math.max(0, Math.round(100 * (1 - Math.min(1, risk))));
  a.limit = a.level === 2 ? 0 : a.level === 1 ? p.max * 0.42 : p.max;
  a.hyd = issues.find((f) => f.type === 'pump')?.level || 0;
}
export function status(a) {
  if (a.level === 2) return a.run.truck.v > 0 ? 'Stopping' : 'On hold';
  if (a.waiting) return 'Queued';
  return phase[a.run.truck.state] || 'In transit';
}
// Measure distance along the loop, mapping the bypass onto the junction interval.
const main = edges.filter((e) => e.name !== 'bypass'),
  length = main.reduce((s, e) => s + e.len, 0);
function position(t) {
  let offset = 0;
  for (const e of main) {
    if (e === t.route[0]) return offset + t.s;
    if (e.name === 'main' && t.route[0]?.name === 'bypass')
      return offset + (t.s * e.len) / t.route[0].len;
    offset += e.len;
    if (!t.route.length && e.to === t.target) return offset % length;
  }
  return 0;
}
export function advance(fleet) {
  fleet.time = ++fleet.ticks * dt;
  const positions = fleet.assets.map((a) => position(a.run.truck));
  for (const a of fleet.assets) {
    a.now = fleet.time;
    if (a.run.truck.state === 'complete') {
      a.trips++;
      event(a, 'Cycle ' + a.trips + ' complete', 'ok');
      a.run = createSimulation('clear', fleet.roadAt);
      if (fleet.rock) a.run.scene.rock = [531, 574];
    }
    const t = a.run.truck;
    if (a.issues.length || fleet.ticks % 12 === 0 || t.t === 0) update(a, dt);
    const gap = Math.min(
      ...positions.map((d, i) =>
        i === a.index ? Infinity : (d - positions[a.index] + length) % length,
      ),
    );
    a.waiting = gap < 104 && t.route.length > 0;
    if (a.waiting && !a.wasWaiting) event(a, 'Queued behind another truck', 'warn');
    if (!a.waiting && a.wasWaiting) event(a, 'Queue cleared', 'ok');
    a.wasWaiting = a.waiting;
    // Reserve space for braking before the next vehicle.
    t.limit = Math.min(a.limit, Math.sqrt(2 * 20 * Math.max(0, gap - 98)));
    const old = t.state;
    a.distance += (t.v * dt) / 10;
    if (a.level === 2 && !t.v) a.down += dt;
    if (t.route.length || a.level !== 2) a.run.step(t.route.length || !a.hyd ? dt : dt * 0.5);
    if (old !== t.state) {
      if (t.state === 'lower') {
        a.delivered += a.p.cap * a.p.fill;
        event(a, 'Unloaded ' + (a.p.cap * a.p.fill).toFixed(1) + ' t', 'ok');
      }
      if (t.state === 'loading') event(a, 'Excavator loading');
      if (old === 'loading' && t.state === 'drive') event(a, 'Loaded · heading to crusher', 'ok');
      if (t.state === 'replan') event(a, 'Bypass selected', 'warn');
    }
    if (fleet.ticks % 12 === 0) {
      a.fuel = Math.max(0, a.fuel - ((a.values.flow * 0.2) / 3600 / 800) * 100);
      a.values = measure(a, a.now);
      a.history.push({
        time: a.now,
        values: a.values,
        state: status(a),
        faults: a.issues.map((f) => f.key).join('|'),
        types: a.issues.map((f) => f.type).join('|'),
        level: a.level,
        health: a.health,
        target: t.target,
        delivered: a.delivered,
        limit: a.limit * 0.36,
      });
      for (const f of a.issues) {
        if (!f.rate || f.expected || a.now - f.start < 3 || f.level === 2) continue;
        const est = forecast(a, f);
        if (est?.eta) {
          f.expected = a.now + est.eta;
          event(a, 'Trend predicts limit at ' + clock(f.expected));
        }
      }
      if (a.history.length > 1500) a.history.shift();
    }
  }
}
export function csv(fleet) {
  const keys = [...new Set(fleet.assets.flatMap((a) => a.channels.map((c) => c.id)))];
  return [
    [
      'time_s',
      'truck_id',
      'state',
      'target',
      'fault_types',
      'fault_channels',
      'fault_level',
      'health_pct',
      'speed_cap_kmh',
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
          h.types,
          h.faults,
          h.level,
          h.health,
          h.limit.toFixed(2),
          h.delivered.toFixed(2),
          ...keys.map((k) => h.values[k]?.toFixed(3) ?? ''),
        ].join(','),
      ),
    ),
  ].join('\n');
}
