import test from 'node:test';
import assert from 'node:assert/strict';
import { startLab } from '../src/engine/lab.js';
import { advance } from '../src/engine/fleet.js';
import { profiles } from '../src/engine/catalog.js';
import { command, observe, move } from '../src/control/guidance.js';
import { frameCsv, validateFrame } from '../src/engine/frames.js';
import { describeFrame, activeBranch } from '../src/ui/trace-values.js';
import { angle } from '../src/shared/math.js';
const last = (f) => f.assets[0].frames.at(-1);
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-7, x + ' should match ' + y);
const open = () => true;
test('Same road and speed, opposite measured headings produce opposite turns through the actuator', () => {
  const f = startLab(open, profiles[0], 'open');
  const fixture = f.assets[0].run.truck;
  const outcomes = [];
  for (const initialYaw of [-0.14, 0.14]) {
    const truck = { ...fixture, pose: { ...fixture.pose, a: initialYaw }, steer: 0, v: 30 };
    const input = observe(truck),
      cmd = command(truck, input, 1 / 60, 500);
    move(truck, cmd, 1 / 60);
    outcomes.push(cmd.turn);
    near(cmd.actuation.servo.shaftAfter / 16, truck.steer);
    near(angle(truck.pose.a - initialYaw), (cmd.actuation.distance * Math.tan(truck.steer)) / 38);
    assert.equal(Math.sign(truck.steer), -Math.sign(initialYaw));
  }
  assert.deepEqual(outcomes, ['Right', 'Left']);
});
test('Follow a real bend. The servo output becomes the next sensor input and replay remains immutable', () => {
  const f = startLab(open, profiles[1], 'bend'),
    turns = new Set();
  let first = last(f),
    firstText = frameCsv([first]);
  for (let i = 0; i < 440; i++) {
    const r = last(f),
      c = r.control,
      o = c.obs;
    assert.ok(r.ok);
    turns.add(c.turn);
    near(
      c.error,
      (Math.atan2(
        Math.sin(((c.bearing - o.heading) * Math.PI) / 180),
        Math.cos(((c.bearing - o.heading) * Math.PI) / 180),
      ) *
        180) /
        Math.PI,
    );
    near(c.lookahead, Math.hypot(c.goal.x - o.x, c.goal.y - o.y));
    near(c.preview, 32 + o.speed * 0.14);
    near(Math.atan2(76 * Math.sin((c.error * Math.PI) / 180), c.lookahead), c.rawSteer);
    near((c.actuation.servo.shaftRate / 16) * c.dt, r.after.steer - o.steer);
    near(r.after.steer * 16 * 0.023, c.actuation.servo.rack);
    advance(f);
    const next = last(f);
    near(next.control.obs.chassis.motorAngle, c.actuation.servo.shaftAfter);
    near(next.control.obs.speed, r.after.speed);
    near(next.control.obs.yaw, r.after.a);
    assert.equal(next.checks.feedback, true);
  }
  assert.deepEqual([...turns], ['Left', 'Straight', 'Right']);
  assert.equal(frameCsv([first]), firstText);
});
test('Display uses the scan that triggered braking, including its measured endpoints', () => {
  const f = startLab(open, profiles[0], 'rock');
  for (let i = 0; i < 340 && last(f).control.action !== 'Brake'; i++) advance(f);
  const r = last(f),
    s = r.control.obs.evidence,
    e = s.example,
    d = s.beams.find((x) => x.key === e.key);
  assert.equal(activeBranch(r, 'auto'), 'drive');
  assert.equal(r.control.action, 'Brake');
  near(d.points[e.index * 3], e.x);
  near(d.points[e.index * 3 + 1], e.y);
  assert.equal(d.points[e.index * 3 + 2], 2);
  assert.ok(s.inPath && s.range < 206);
  assert.equal(r.control.actuation.motorNm, 0);
  const before = d.points.slice();
  advance(f);
  assert.equal(last(f).control.obs.evidence, s);
  for (let j = 0; j < 3; j++) advance(f);
  assert.notEqual(last(f).control.obs.evidence, s);
  assert.deepEqual(d.points, before);
});
test('Checks reject a changed goal, encoder, heading, shaft position, rack or yaw', () => {
  const r = last(startLab(open, profiles[2], 'bend'));
  for (const [stage, alter] of [
    ['control', (c) => c.goal.x++],
    ['input', (c) => c.obs.chassis.wheelRate++],
    ['input', (c) => c.obs.heading++],
    ['actuator', (c) => c.actuation.servo.shaftAfter++],
    ['actuator', (c) => c.actuation.servo.rack++],
    ['motion', (c) => c.deltaYaw++],
  ]) {
    const bad = structuredClone(r);
    alter(bad.control);
    assert.equal(validateFrame(bad)[stage], false);
  }
});
test('All 5 stages are populated for each branch and independent of rendering', () => {
  for (const scene of ['bend', 'rock', 'load', 'tip', 'none']) {
    const f = startLab(open, profiles[4], scene);
    for (let i = 0; i < 320; i++) {
      const r = last(f);
      if (i % 37 === 0)
        for (const branch of ['steer', 'drive', 'lift'])
          for (let k = 0; k < 5; k++) {
            const a = describeFrame(r, k, branch);
            assert.ok(a.rows.length >= 4);
            assert.doesNotMatch(JSON.stringify(a), /NaN|undefined|Infinity|null/);
          }
      advance(f);
    }
  }
});
