import test from 'node:test';
import assert from 'node:assert/strict';
import { signalPath } from '../src/ui/signal.js';
import { profiles } from '../src/engine/catalog.js';
import { startLab } from '../src/engine/lab.js';
import { advance } from '../src/engine/fleet.js';
function captureExample(scenario, tick, profile = profiles[0]) {
  const f = startLab(() => true, profile, scenario);
  while (f.ticks <= tick) advance(f);
  return f.assets[0].frames.slice(-2);
}
function verifyPath(f, next) {
  const trace = signalPath(f, next);
  assert.equal(trace.rows.length, 7);
  assert.equal(trace.match, true);
  for (const [index, row] of trace.rows.entries()) {
    assert.equal(row.output.id, f.truck + ' · #' + f.tick);
    assert.equal(row.input.id, row.output.id);
    if (index) {
      const prev = trace.rows[index - 1];
      assert.equal(row.input, prev.output);
      assert.equal(prev.recipient, row.name);
    }
    assert.doesNotMatch(
      [row.input.value, row.output.value, row.math, row.why].join(' '),
      /undefined|NaN|Infinity|\bnull\b/,
    );
  }
  return trace;
}
test('One selected ray, one truck, seven handoffs, and one brake response measured by the next encoder', () => {
  const [f, next] = captureExample('rock', 253);
  const c = f.control,
    before = JSON.stringify(c);
  const { rows, sample } = verifyPath(f, next);
  assert.match(sample, /20.43 m/);
  assert.equal(rows[0].input.raw.scan, f.tick);
  assert.equal(rows[0].input.raw.reading, c.obs.evidence.example.distance);
  assert.match(rows[1].output.value, /Blocked/);
  assert.equal(rows[2].output.raw, c.localPath);
  assert.equal(c.localPath.stop, true);
  assert.equal(rows[3].output.raw, c.motionPlan);
  assert.equal(c.motionPlan.target, 0);
  assert.equal(rows[4].output.raw[1], 100);
  assert.equal(rows[5].output.raw[1], 120);
  assert.equal(rows[6].output.raw.observed, next.control.obs.speed);
  assert.ok(next.control.obs.speed < c.obs.speed);
  assert.equal(JSON.stringify(c), before);
});
test('Feedback waits for the correct truck and tick, and flags mismatches', () => {
  const [f, next] = captureExample('open', 23);
  for (const missing of [
    undefined,
    { ...next, truck: 'HT-07' },
    { ...next, tick: next.tick + 1 },
  ]) {
    const result = signalPath(f, missing);
    assert.equal(result.match, null);
    assert.equal(result.rows[6].output.raw.observed, null);
  }
  assert.equal(
    signalPath(f, {
      ...next,
      control: { ...next.control, obs: { ...next.control.obs, speed: 17 } },
    }).match,
    false,
  );
});
test('Left and right handoffs show requested versus applied steering and retain the sensor scan time', () => {
  for (const [tick, sign] of [
    [1, -1],
    [341, 1],
  ]) {
    const [f, next] = captureExample('bend', tick);
    const result = verifyPath(f, next);
    assert.equal(result.mode, 'steering');
    assert.equal(Math.sign(f.control.error), sign);
    assert.equal(Math.sign(result.rows[3].output.raw.steer), sign);
    assert.equal(result.rows[5].output.raw[3], f.after.steer);
    assert.notEqual(f.after.steer, f.control.steer);
    assert.equal(result.rows[6].output.raw.observed, next.control.obs.steer);
    if (tick === 341) assert.equal(f.scanTick, 340);
  }
});
test('Each truck reads its own traction motor and speed after acceleration', () => {
  for (const profile of profiles) {
    const [f, next] = captureExample('open', 1, profile);
    const trace = verifyPath(f, next);
    assert.equal(f.truck, profile.id);
    assert.equal(trace.rows[5].view, 'drive');
    assert.ok(trace.rows[5].output.raw[0] > 0);
    assert.equal(trace.rows[5].output.raw[0], f.control.actuation.motorNm);
    assert.ok(next.control.obs.speed > f.control.obs.speed);
  }
});
test('One reverse and unloading run passes the approach, gear, brake and hydraulic sensor readings', () => {
  const f = startLab(() => true, profiles[0], 'dumpBay');
  let backed = false,
    lifted = false;
  while (f.ticks < 820) {
    const frame = f.assets[0].frames.at(-1);
    advance(f);
    const next = f.assets[0].frames.at(-1);
    const trace = verifyPath(frame, next);
    if (frame.control.gear === 'R' && frame.control.throttle > 0) {
      backed = true;
      assert.equal(trace.mode, 'dock');
      assert.equal(trace.rows[4].output.raw[3], 'R');
      assert.equal(trace.rows[5].view, 'drive');
    }
    if (frame.mechanism.hoist.flow > 0) {
      lifted = true;
      assert.equal(trace.mode, 'hoist');
      assert.equal(trace.rows[4].output.raw[0], frame.mechanism.hoist.rpm);
      // The next sample reconstructs stroke from bed angle via inverse linkage.
      assert.ok(Math.abs(trace.rows[5].output.raw[1] - next.mechanism.hoist.before) < 1e-10);
      assert.equal(frame.after.speed, 0);
    }
  }
  assert.ok(backed && lifted);
});
