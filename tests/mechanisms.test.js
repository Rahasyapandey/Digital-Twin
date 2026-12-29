import test from 'node:test';
import assert from 'node:assert/strict';
import { newFleet, advance } from '../src/engine/fleet.js';
import { startLab } from '../src/engine/lab.js';
import { profiles } from '../src/engine/catalog.js';
import { applyHoist, verifyHardware, lifts } from '../src/control/mechanisms.js';
import { frameCsv, validateFrame } from '../src/engine/frames.js';
import { applyActuators } from '../src/control/actuators.js';
const clear = () => true;
const last = (f) => f.assets[0].frames.at(-1);
test('Raised bed inhibits drive and a moving chassis cannot raise the bed', () => {
  const t = { v: 0, steer: 0, bed: 0.4, target: 'dump', route: [] };
  const v = applyActuators(t, { throttle: 100, steer: 0, brake: 0 }, 1 / 60);
  assert.equal(v.motorNm, 0);
  t.v = 22;
  t.bed = 0;
  applyHoist(t, 0.8, 1 / 60);
  assert.equal(t.hoist.rpm, 0);
  assert.equal(t.bed, 0);
});
test('Pump, spool and both cylinder pins follow the recorded bed for every profile', () => {
  for (const p of profiles) {
    const f = startLab(clear, p, 'tip');
    let raised = false,
      descending = false,
      turns = 0;
    for (let i = 0; i < 305; i++) {
      const r = last(f),
        h = r.mechanism.hoist;
      assert.ok(r.ok, r.tick + ' ' + JSON.stringify(verifyHardware(r)));
      assert.equal(r.truck, p.id);
      turns += (h.rpm * r.control.dt) / 60;
      assert.ok(Math.abs(r.after.pumpTurns - turns) < 1e-7);
      if (h.rpm > 0) {
        assert.equal(r.after.speed, 0);
        assert.ok(h.valve > 0 && h.stroke > h.before);
      }
      if (r.after.bed === 1) {
        raised = true;
        assert.ok(Math.abs(h.stroke - lifts[p.kind].max) < 1e-6);
      }
      if (h.valve < 0) {
        assert.equal(h.rpm, 0);
        descending = true;
        assert.ok(h.stroke < h.before);
      }
      advance(f);
    }
    assert.ok(raised && descending);
    assert.equal(last(f).after.bed, 0);
    assert.ok(last(f).after.speed > 0);
    assert.equal(last(f).after.cargo, 0);
  }
});
test('An independent lab leaves the live fleet unchanged and the selected profile receives both bucket loads', () => {
  const f = newFleet(clear),
    saved = last(f),
    g = startLab(clear, f.assets[4].p, 'load');
  for (let i = 0; i < 450; i++) advance(g);
  assert.equal(last(g).after.cargo, 1);
  assert.equal(last(g).truck, 'HT-05');
  assert.equal(last(f), saved);
  assert.equal(f.ticks, 1);
});
test('Brake pressure, motor torque and encoder counts remain tied to captured frames', () => {
  const f = startLab(clear, profiles[1], 'rock');
  for (let i = 0; i < 380; i++) advance(f);
  const records = f.assets[0].frames;
  const braking = records.find((r) => r.control.action === 'Brake');
  const drive = records.find((r) => r.control.throttle > 0);
  assert.equal(braking.control.actuation.motorNm, 0);
  assert.ok(braking.control.actuation.brakeBar > 0);
  assert.ok(drive.control.actuation.motorNm > 0);
  assert.ok(records.every((r) => r.ok));
  const snap = frameCsv([braking]);
  advance(f);
  assert.equal(frameCsv([braking]), snap);
  for (const change of [
    (r) => (r.control.actuation.motorNm += 1),
    (r) => r.mechanism.wheel.count++,
    (r) => (r.mechanism.hoist.stroke += 0.003),
    (r) => (r.control.actuation.brakeBar += 1),
  ]) {
    const bad = structuredClone(braking);
    change(bad);
    assert.equal(validateFrame(bad).actuator, false);
  }
  assert.ok(snap.includes('pump_rpm') && snap.includes('brake_nm_per_wheel'));
});

import { modules, readings, describe } from '../src/ui/components.js';
import { wheelIds } from '../src/engine/catalog.js';
test('Every component and wheel has a four-step explanation on all seven trucks', () => {
  for (const p of profiles) {
    for (const scenario of ['bend', 'tip', 'load', 'rock']) {
      const f = startLab(clear, p, scenario),
        r = last(f);
      assert.ok(r.ok);
      const vals = readings(r);
      assert.deepEqual(Object.keys(vals), Object.keys(modules));
      for (const key of Object.keys(modules)) {
        const steps = describe(r, key, 'fl');
        assert.equal(steps.length, 5);
        assert.doesNotMatch(JSON.stringify([vals[key], steps]), /undefined|NaN|Infinity|—|null/);
      }
      for (const w of wheelIds(p)) {
        const steps = describe(r, 'wheel', w);
        assert.ok(Number.isFinite(r.readings[w]));
        assert.match(steps[2][1], /pulses/);
      }
      if (scenario === 'bend') {
        assert.equal(r.control.turn, 'Left');
        assert.ok(r.after.steer < 0 && r.control.steer < r.after.steer);
        advance(f);
        assert.equal(last(f).control.obs.steer, r.after.steer);
      }
    }
  }
});
