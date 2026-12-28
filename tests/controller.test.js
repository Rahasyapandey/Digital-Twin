import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newFleet,
  advance,
  rock,
  toggleSite,
  assignDestination,
  releaseDestination,
} from '../src/engine/fleet.js';
import { validateFrame, frameCsv, maxFrames } from '../src/engine/frames.js';
import { branches, chooseBranch } from '../src/planning/junction.js';
import { plan } from '../src/planning/shortest-path.js';
import { applyActuators } from '../src/control/actuators.js';
import { edges } from '../src/world/route-map.js';

function lab(obstacle = false, closed = false) {
  const f = newFleet(() => true, true);
  if (obstacle) assert.ok(rock(f));
  if (closed) {
    assert.equal(toggleSite(f, 'bypass'), '');
    assert.equal(toggleSite(f, 'southBay'), '');
  }
  return f;
}
function run(f, ticks, predicate = () => false) {
  let r;
  for (let i = 0; i < ticks; i++) {
    advance(f);
    for (const a of f.assets) {
      r = a.frames.at(-1);
      assert.ok(r.ok, JSON.stringify([r.tick, r.state, r.checks]));
    }
    if (predicate(r)) return r;
  }
  return r;
}
test('Dijkstra compares measured road lengths with two, one and zero available branches', () => {
  const routeLength = (close) =>
    plan('start', 'load', close)
      .reduce((s, e) => s + e.len / 10, 0)
      .toFixed(2);
  assert.equal(routeLength('none'), '718.59');
  assert.equal(routeLength('main'), '726.32');
  assert.equal(chooseBranch(), branches[0]);
  assert.equal(chooseBranch(true, false), branches[1]);
  assert.equal(chooseBranch(false, true), branches[0]);
  assert.equal(chooseBranch(true, true), null);
  assert.deepEqual(plan('start', 'load', new Set(['main', 'bypass'])), []);
});
test('An automatically selected bypass changes the integrated path and still stops at the assigned loader', () => {
  const f = lab(true),
    a = f.assets[0];
  assignDestination(a, 'load');
  let turn = false;
  const r = run(f, 9600, (frame) => {
    if (frame.after.y < 1520 && frame.path[0]?.name === 'bypass') turn = true;
    return frame.state === 'held';
  });
  assert.ok(turn);
  assert.equal(r.state, 'held');
  assert.ok(Math.abs(r.after.x - 1130) < 2);
  assert.ok(Math.abs(r.after.y - 800) < 2);
  assert.equal(a.mission, 'load');
  releaseDestination(a);
  assert.ok(run(f, 100).after.speed > 0);
});
test('A sensed rock produces braking, a complete stop, a dwell and a new route on the next frame', () => {
  const f = lab(true);
  const brake = run(f, 300, (r) => r.control.action === 'Brake');
  assert.equal(brake.control.action, 'Brake');
  assert.ok(brake.control.obs.evidence.example.hazard);
  assert.ok(
    brake.control.obs.evidence.inPath && brake.control.brake > 0 && brake.control.throttle === 0,
  );
  assert.ok(brake.after.speed < brake.control.obs.speed);
  const stop = run(f, 180, (r) => r.control.action === 'Stop');
  assert.equal(stop.after.speed, 0);
  const reroute = run(f, 150, (r) => r.rerouted);
  assert.ok(reroute.rerouted && reroute.tick - stop.tick >= 106);
  const next = run(f, 1);
  assert.equal(next.path[1], branches[1]);
  assert.ok(next.control.throttle > 0 && next.after.speed > 0);
  assert.equal(next.checks.feedback, true);
});
test('No route holds before A without a false arrival and opening the bypass lets the truck proceed', () => {
  const f = lab(true, true),
    a = f.assets[0];
  assignDestination(a, 'load');
  const stopped = run(f, 580);
  assert.equal(stopped.control.obs.noRoute, true);
  assert.equal(stopped.control.brake, 100);
  assert.equal(stopped.after.speed, 0);
  assert.ok(stopped.after.x < edges[0].pts.at(-1).x);
  assert.equal(a.arrival, null);
  assert.equal(a.run.truck.cargo, 0);
  assert.equal(run(f, 120).after.x, stopped.after.x);
  assert.equal(toggleSite(f, 'bypass'), '');
  assert.equal(run(f, 1).path[1], branches[1]);
  const service = run(f, 9600, (r) => r.state === 'loading');
  assert.equal(service.state, 'loading');
  assert.equal(a.arrival.target, 'load');
  assert.equal(run(f, 440, (r) => r.state === 'held').state, 'held');
});
test('Either the South road or the South bay can reopen independently', () => {
  const f = lab(true, true);
  assert.ok(run(f, 500).unavailable);
  assert.equal(toggleSite(f, 'southBay'), '');
  assert.equal(run(f, 1).path[1].pass, 'South');
  const g = lab(true, true);
  assert.ok(run(g, 500).unavailable);
  assert.ok(rock(g));
  assert.ok(run(g, 30).after.speed > 0);
});
test('Road changes after entry leave the current branch intact', () => {
  const f = lab();
  const before = run(f, 520, (r) => r.path[0] === branches[0]);
  assert.equal(before.path[0], branches[0]);
  assert.equal(toggleSite(f, 'bypass'), '');
  assert.equal(run(f, 5).path[0], branches[0]);
  assert.ok(toggleSite(f, 'main'));
});
test('Pedal values independently affect simulated drive, steering slew and brake priority', () => {
  const t = { v: 10, steer: 0 };
  applyActuators(t, { throttle: 50, brake: 0, steer: -0.8, effort: 0 }, 1 / 60);
  assert.ok(Math.abs(t.v - (10 + 9.5 / 60)) < 1e-10);
  assert.equal(t.steer, -0.04);
  const b = applyActuators(t, { throttle: 100, brake: 100, steer: 0, effort: 19 }, 1 / 60);
  assert.equal(b.drive, 0);
  assert.ok(t.v < 10);
});
test('Validation flags changed readings, steering, pedal, position and feedback', () => {
  const f = lab(),
    frame = run(f, 30),
    prev = f.assets[0].frames.at(-2);
  const wrong = structuredClone(frame);
  wrong.control.obs.gps.lat += 0.02;
  wrong.control.obs.obstacle = true;
  wrong.control.steer = 0.76;
  wrong.control.throttle = 0;
  wrong.after.x += 20;
  const results = validateFrame(wrong, { ...prev, after: { ...prev.after, speed: 50 } });
  for (const key of ['input', 'perception', 'control', 'actuator', 'motion', 'feedback'])
    assert.equal(results[key], false, key);
});
test('Frame history preserves decision inputs, follows the 20 Hz scan cadence and exports all seven checks', () => {
  const f = lab();
  const first = run(f, 1);
  assert.equal(first.checks.feedback, null);
  const x = first.after.x;
  run(f, 3);
  const frames = f.assets[0].frames;
  assert.deepEqual(
    frames.map((r) => Math.round(r.scanAge * 60)),
    [0, 1, 2, 0],
  );
  run(f, 610);
  assert.equal(frames.length, maxFrames);
  assert.equal(first.after.x, x);
  const [header, ...data] = frameCsv(frames).split('\n');
  assert.equal(data.length, maxFrames);
  assert.equal(header.split(',').filter((k) => k.startsWith('check_')).length, 7);
  assert.ok(data.every((line) => line.split(',').length === header.split(',').length));
  assert.ok(data.every((line) => !line.includes('NaN') && !line.includes('Infinity')));
});
import { setSpeedCap } from '../src/engine/fleet.js';
test('Speed cap drives brake demand then measured speed, and clearing it restores drive', () => {
  const f = lab(),
    a = f.assets[0];
  const before = run(f, 120);
  setSpeedCap(a, 4);
  const braking = run(f, 1);
  assert.ok(before.after.speed > braking.after.speed && braking.control.brake > 0);
  assert.equal(braking.control.throttle, 0);
  assert.ok(Math.abs(run(f, 60).after.speed * 0.36 - 4) < 1e-8);
  setSpeedCap(a, null);
  assert.ok(run(f, 1).control.throttle > 0);
});
