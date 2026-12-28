import test from 'node:test';
import assert from 'node:assert/strict';
import { newFleet, advance, requestStop, csv, rock } from '../src/engine/fleet.js';
import { separation, dispatch } from '../src/engine/traffic.js';
import { createSimulation } from '../src/simulation/workflow.js';
import { edges, spurs } from '../src/world/route-map.js';
import { command, observe, move } from '../src/control/guidance.js';
import { forecast } from '../src/engine/forecast.js';
import { readFileSync } from 'node:fs';

const clear = () => true;
function run(f, s) {
  for (let i = 0; i < 60 * s; i++) advance(f);
}
test('All original channels plus controller values are sampled at 5 Hz for each profile', () => {
  const f = newFleet(clear);
  assert.deepEqual(
    f.assets.map((a) => a.channels.length),
    [59, 63, 59, 59, 63, 59, 59],
  );
  run(f, 2);
  for (const a of f.assets) {
    assert.equal(a.history.length, 11);
    for (const h of a.history)
      for (const c of a.channels)
        if (c.id !== 'gap' || h.values.gap !== null)
          assert.ok(Number.isFinite(h.values[c.id]), c.id);
    assert.ok(Number.isFinite(forecast(a, 'coolant').next));
  }
});
test('An IMU heading perturbation reverses steering, then the actuator changes heading', () => {
  const t = createSimulation('clear', clear).truck;
  t.v = 32;
  const dt = 1 / 60;
  t.pose.a = 0.12;
  const left = command(t, observe(t), dt, 727);
  assert.equal(left.turn, 'Left');
  move(t, left, dt);
  assert.ok(t.pose.a < 0.12 && t.steer < 0 && t.steer > left.steer);
  t.pose.a = -0.12;
  assert.equal(command(t, observe(t), dt, 727).turn, 'Right');
  t.gap = 95;
  const stop = command(t, observe(t), dt, 727);
  assert.equal(stop.target, 0);
  assert.ok(stop.brake > 0 && stop.throttle === 0);
});
test('HT-01 stays parked while six following trucks unload, then resumes its trip', () => {
  const f = newFleet(clear),
    [first, ...others] = f.assets;
  requestStop(first);
  run(f, 40);
  const { x, y } = first.run.truck.pose;
  assert.equal(first.run.truck.parked, true);
  const trips = others.map((a) => a.trips),
    tonnes = others.map((a) => a.delivered);
  for (let i = 0; i < 31000 && others.some((a) => !a.trips); i++) {
    advance(f);
    for (const a of others) {
      const p = a.run.truck.pose;
      assert.ok(Math.hypot(p.x - x, p.y - y) > 54);
    }
  }
  assert.equal(first.values.speed, 0);
  assert.equal(first.frame.action, 'Stop');
  assert.equal(first.run.truck.pose.x, x);
  assert.equal(first.run.truck.pose.y, y);
  others.forEach((a, i) => assert.ok(a.trips > trips[i] && a.delivered > tonnes[i]));
  requestStop(first);
  for (let i = 0; i < 27500 && !first.trips; i++) advance(f);
  assert.ok(first.trips > 0 && first.delivered > 0 && !first.run.truck.parked);
});
test('Different branches do not count as a leader, with a gap check at the merge', () => {
  const car = (edge, s, index) => ({ index, run: { truck: { route: [edge], s } } });
  const a = car(edges[1], 200, 0),
    b = car(edges[2], 235, 1);
  assert.equal(separation(a, b), Infinity);
  assert.equal(separation(b, a), Infinity);
  a.run.truck.s = edges[1].len - 110;
  b.run.truck.s = edges[2].len - 30;
  assert.equal(separation(a, b), 80);
  assert.equal(separation(b, a), Infinity);
});
test('A parked truck yields when another truck is passing its bay', () => {
  const bay = spurs[0];
  const t = { route: [bay], s: bay.stop, parked: true };
  const next = { route: [edges[1]], s: 184 };
  const fleet = {
    assets: [t, next].map((truck, index) => ({ index, p: { id: String(index) }, run: { truck } })),
  };
  dispatch(fleet);
  assert.ok(t.mergeWait && t.parked);
  assert.equal(next.gap, Infinity);
  next.s = 390;
  dispatch(fleet);
  assert.ok(t.leaving && !t.parked);
});
test('Obstacle stop, bypass, loading and return are driven by live scans', () => {
  const f = newFleet(clear, true);
  assert.ok(rock(f));
  run(f, 90);
  for (const a of f.assets) {
    const h = a.history;
    assert.ok(
      h.some((r) => r.values.blocked === 1 && r.action === 'Brake' && r.values.speedRef === 0),
    );
    assert.ok(h.some((r) => r.values.blocked === 1 && r.action === 'Stop' && r.values.speed === 0));
    assert.ok(h.some((r) => r.state === 'Bypass'));
    assert.ok(h.some((r) => r.action === 'Left') && h.some((r) => r.action === 'Right'));
    run(f, 275);
    assert.ok(a.delivered > 0 && a.trips > 0);
    assert.ok(h.every((r) => Math.abs(r.values.track) < 0.7));
  }
  assert.ok(rock(f));
});
test('No rock can be placed under a vehicle already on the main road', () => {
  const f = newFleet(clear);
  for (let i = 0; i < 6000 && !f.assets.some((a) => a.run.truck.route[0]?.name === 'main'); i++)
    advance(f);
  assert.equal(rock(f), false);
  assert.equal(f.rock, false);
});
test('CSV matches the dictionary and contains controller decisions and feedback', () => {
  const f = newFleet(clear);
  const rows = csv(f)
    .split('\n')
    .map((row) => row.split(','));
  const fields = readFileSync('docs/telemetry-dictionary.csv', 'utf8')
    .trim()
    .split('\n')
    .slice(1)
    .map((row) => row.split(',')[0]);
  assert.deepEqual(rows[0], fields);
  assert.ok(rows.every((r) => r.length === fields.length));
  assert.equal(rows.length, 8);
  for (const key of [
    'turn',
    'reason',
    'command',
    'steerRef',
    'steer',
    'speedRef',
    'speed',
    'lidar',
    'radarD',
  ])
    assert.ok(fields.includes(key));
});

test('The next control tick uses the previous measured response, even between CSV samples', () => {
  const f = newFleet(clear),
    a = f.assets[0];
  run(f, 3);
  const previous = a.values;
  const rows = a.history.length;
  advance(f);
  assert.equal(a.history.length, rows);
  assert.ok(Math.abs(a.values.imu - previous.heading) < 1e-9);
  assert.ok(Math.abs(a.values.encoder - previous.speed) < 1e-9);
  assert.ok(Math.abs((a.frame.obs.steer * 180) / Math.PI - previous.steer) < 1e-9);
  assert.equal(a.frame.obs.evidence.central.radar, a.values.radarD);
  assert.equal(a.frame.obs.evidence.central.front, a.values.lidar);
  assert.equal(a.frame.target, Math.min(...Object.values(a.frame.limits)));
  assert.equal(a.frame.dt, 1 / 60);
});

test('Brake input and speed override refer to the same scan and the log records the first tick', () => {
  const f = newFleet(clear),
    a = f.assets[2];
  assert.ok(rock(f));
  for (let i = 0; i < 40 * 60 && a.frame.action !== 'Brake'; i++) advance(f);
  const c = a.frame;
  assert.equal(c.action, 'Brake');
  assert.equal(c.limiting, 'Obstacle');
  assert.equal(a.log[0].time, f.time);
  assert.match(a.log[0].msg, /Brake/);
  assert.ok(c.obs.evidence.inPath && c.obs.range < c.obs.evidence.stopRange);
  assert.ok(c.obs.evidence.candidates > 0);
  assert.equal(a.values.speedRef, 0);
  assert.ok(a.values.speed < a.values.encoder && a.values.speed > 0);
  assert.equal(a.values.brakeCmd, 100);
});
