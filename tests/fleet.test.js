import test from 'node:test';
import assert from 'node:assert/strict';
import { newFleet, advance, status, inject, repair, csv, rock } from '../src/engine/fleet.js';
import { forecast } from '../src/engine/forecast.js';
import { createSimulation } from '../src/simulation/workflow.js';
// A wall-free fixture isolates timing and target transitions from the browser road mask.
const clear = () => true;
function run(fleet, seconds) {
  for (let j = 0; j < Math.round(60 * seconds); j++) advance(fleet);
}
test('Truck variants have the expected independent finite data channels', () => {
  const f = newFleet(clear);
  assert.deepEqual(
    f.assets.map((a) => a.channels.length),
    [43, 47, 43],
  );
  for (const a of f.assets) {
    assert.equal(a.history.length, 100);
    for (const h of a.history)
      for (const c of a.channels) assert.ok(Number.isFinite(h.values[c.id]), a.p.id + ' ' + c.id);
  }
  assert.throws(() => inject(f.assets[0], 'tire', 1, 'ml'));
  assert.ok(inject(f.assets[1], 'tire', 1, 'ml'));
});
test('Each truck delivers coal and returns to its starting bay', () => {
  const f = newFleet(clear);
  run(f, 90);
  for (const a of f.assets) {
    assert.ok(a.delivered > 0);
    assert.ok(a.trips > 0);
    assert.ok(a.log.some((e) => e.msg.startsWith('Unloaded')));
  }
});
test('A leak is local to a tyre. Forecast is based on readings, then warnings precede a hold', () => {
  const f = newFleet(clear),
    [a, b] = f.assets;
  const leak = inject(a, 'tire', 1, 'fl');
  assert.equal(forecast(a, leak), null);
  assert.equal(inject(a, 'tire', 1, 'fl'), undefined);
  run(f, 4);
  const first = forecast(a, leak);
  assert.ok(first.slope < -1.7 && first.slope > -2.3);
  assert.ok(first.eta > 10 && first.eta < 15);
  assert.equal(a.level, 0);
  run(f, 6);
  assert.equal(a.level, 1);
  assert.ok(a.values.fl < 87 && a.values.fr > 100 && a.values.flT > a.values.frT);
  assert.equal(b.issues.length, 0);
  assert.ok(a.values.speed < 9);
  run(f, 11);
  assert.equal(status(a), 'On hold');
  assert.equal(a.values.speed, 0);
  assert.ok(Math.abs(leak.crossed - leak.expected) < 1);
  assert.equal(forecast(a, leak).eta, 0);
  run(f, 40);
  assert.ok(f.assets.some((t) => t.waiting));
  repair(a);
  run(f, 3);
  assert.ok(a.values.speed > 0);
  assert.equal(a.completed.length, 1);
  assert.ok(a.health === 100 && a.values.fl > 100);
});
test('Heat, hydraulics, brake and bearing faults trip and recover independently', () => {
  for (const [type, key, sign] of [
    ['heat', 'coolant', 1],
    ['pump', 'hyd', -1],
    ['brakes', 'brake', 1],
    ['bearing', 'vib', 1],
  ]) {
    const f = newFleet(clear),
      a = f.assets[0],
      item = inject(a, type, 2);
    run(f, 3);
    assert.ok(forecast(a, item).slope * sign > 0);
    run(f, 9);
    assert.equal(item.level, 2);
    assert.equal(a.values.speed, 0);
    repair(a, key);
    run(f, 0.2);
    assert.equal(a.level, 0);
    assert.equal(a.issues.length, 0);
  }
});
test('Front radar loss plus reduced LiDAR range requests a hold. A partial repair permits limited movement', () => {
  const f = newFleet(clear),
    a = f.assets[0];
  const item = inject(a, 'radar');
  run(f, 1);
  assert.equal(a.level, 1);
  assert.equal(a.values.radar, null);
  assert.equal(a.values.radarD, null);
  assert.equal(forecast(a, item), null);
  assert.ok(!a.run.truck.scans.some((s) => s.key === 'radar'));
  inject(a, 'dust');
  run(f, 3);
  assert.equal(a.values.visibility, 8.2);
  assert.ok(a.values.lidar <= 8.2);
  assert.equal(a.level, 2);
  assert.equal(a.values.speed, 0);
  repair(a, 'radar');
  run(f, 2);
  assert.equal(a.level, 1);
  assert.ok(a.values.radar > 30);
  assert.ok(a.values.speed > 0);
  repair(a);
  run(f, 0.4);
  assert.equal(a.level, 0);
  assert.equal(a.values.visibility, 28.2);
});
test('CSV records 5 Hz fault labels, speed caps and blanks for offline sensors', () => {
  const f = newFleet(clear);
  inject(f.assets[1], 'radar');
  run(f, 1);
  const lines = csv(f)
    .split('\n')
    .map((row) => row.split(','));
  const labels = lines[0];
  assert.equal(lines.length, 316);
  assert.ok(lines.every((r) => r.length === labels.length));
  const row = lines.filter((r) => r[1] === 'HT-02').at(-1);
  assert.equal(row[labels.indexOf('radar')], '');
  assert.equal(row[labels.indexOf('fault_types')], 'radar');
  assert.equal(row[labels.indexOf('fault_level')], '1');
});
test('A rock ahead of the junction causes a bypass', () => {
  const sim = createSimulation('clear', clear);
  sim.toggleObstacle();
  for (let j = 0; j < 900; j++) sim.step();
  assert.equal(sim.truck.diverted, true);
  const f = newFleet(clear);
  rock(f);
  assert.ok(f.assets.every((a) => a.run.scene.rock));
  rock(f);
  assert.ok(f.assets.every((a) => !a.run.scene.rock));
});
