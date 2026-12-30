import test from 'node:test';
import assert from 'node:assert/strict';
import { cutawayReadings } from '../src/ui/cutaway-readings.js';
import { signalPath } from '../src/ui/signal.js';
import { startLab } from '../src/engine/lab.js';
import { advance } from '../src/engine/fleet.js';
import { profiles } from '../src/engine/catalog.js';

function snapshot(name, tick) {
  const fleet = startLab(() => true, profiles[0], name);
  while (fleet.ticks <= tick) advance(fleet);
  return fleet.assets[0].frames.slice(-2);
}
test('Cutaway labels trace the actual LiDAR return, pressure and next encoder reading', () => {
  const [f, next] = snapshot('rock', 253);
  const screen = cutawayReadings(f, signalPath(f, next));
  assert.deepEqual(screen.vals, [
    '20.43 m',
    'Blocked',
    'Hold',
    '0.00 km/h',
    'Brake 100.0%',
    '120.0 bar',
    '18.534 km/h',
  ]);
  assert.equal(screen.tags[0][0], 'LiDAR ray 49');
  assert.match(screen.reason, /20.60 m/);
  const changed = {
    ...next,
    control: { ...next.control, obs: { ...next.control.obs, speed: 10 } },
  };
  const bad = signalPath(f, changed);
  assert.equal(bad.match, false);
  assert.equal(cutawayReadings(f, bad).tags[3][1], '3.600 km/h');
});
test('The full truck view changes its callouts with the active mechanism', () => {
  for (const [scenario, tick, device] of [
    ['dumpBay', 572, 'Lift cylinders'],
    ['bend', 341, 'Steering rack'],
    ['open', 8, 'Traction motors'],
    ['load', 100, 'Disc brakes'],
  ]) {
    const [f, next] = snapshot(scenario, tick);
    const trace = signalPath(f, next);
    const { tags, vals, reason } = cutawayReadings(f, trace);
    assert.equal(tags[2][0], device);
    assert.equal(tags[3][1], trace.rows[6].output.value.split(' · ')[0]);
    assert.equal(vals.length, 7);
    assert.ok(reason.length);
    assert.doesNotMatch(JSON.stringify({ tags, vals, reason }), /NaN|undefined|null|Infinity/);
  }
});
