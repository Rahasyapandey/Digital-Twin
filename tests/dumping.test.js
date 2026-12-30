import test from 'node:test';
import assert from 'node:assert/strict';
import { startLab } from '../src/engine/lab.js';
import { advance } from '../src/engine/fleet.js';
import { profiles } from '../src/engine/catalog.js';
import { enterDumpBay } from '../src/control/docking.js';
import { shiftCsv } from '../src/engine/operator.js';
import { validateFrame } from '../src/engine/frames.js';
const last = (f) => f.assets[0].frames.at(-1);
test('Shifting, reversing, unloading and mass accounting on all truck profiles', () => {
  for (const profile of profiles) {
    const f = startLab(() => true, profile, 'dumpBay'),
      a = f.assets[0];
    let reverse = false,
      dock = false,
      neutral = false,
      tip = false;
    for (let i = 0; i < 910; i++) {
      const r = last(f);
      assert.ok(r.ok, JSON.stringify(r.checks));
      if (r.control.gear === 'N' && !reverse) {
        neutral = true;
        assert.equal(r.after.speed, 0);
      }
      if (r.control.gear === 'R' && r.after.speed > 0) {
        assert.ok(neutral);
        reverse = true;
        assert.ok(r.after.y < r.control.obs.y);
        assert.equal(r.after.bed, 0);
        assert.equal(r.mechanism.hoist.permit, false);
        if (i === 300) {
          const wrong = structuredClone(r);
          wrong.control.gear = 'D';
          assert.equal(validateFrame(wrong).control, false);
        }
      }
      if (r.state === 'docked') {
        assert.ok(reverse);
        assert.equal(r.after.speed, 0);
        dock = true;
      }
      if (r.state === 'tip') {
        assert.ok(dock);
        tip = true;
      }
      advance(f);
    }
    assert.ok(tip && a.shift.deliveries === 1);
    assert.ok(Math.abs(a.shift.reverse - 5) < 0.02);
    assert.ok(Math.abs(f.dumped - profile.cap * profile.fill) < 1e-6);
    assert.ok(Math.abs(f.dumped - a.shift.received) < 1e-6);
    assert.ok(f.notices.some((e) => e.gear === 'R'));
    assert.ok(shiftCsv(f).includes(profile.id));
  }
});
test('Rear obstruction holds the truck. Clearing the obstruction allows docking and lifting', () => {
  const f = startLab(() => true, profiles[0], 'dumpBay'),
    t = f.assets[0].run.truck;
  for (let i = 0; i < 255; i++) advance(f);
  t.nextScan = 0;
  f.assets[0].run.scene.rocks = [[2370, 1185]];
  for (let i = 0; i < 110; i++) advance(f);
  assert.equal(t.v, 0);
  assert.equal(t.state, 'dumpHold');
  assert.equal(t.bed, 0);
  assert.equal(t.control.actuation.motorNm, 0);
  f.assets[0].run.scene.rocks = [];
  t.nextScan = 0;
  for (let i = 0; i < 340; i++) advance(f);
  assert.equal(t.state, 'tip');
  assert.ok(t.bed > 0);
});
test('The dumpBay denies unloading with a misaligned chassis', () => {
  const f = startLab(() => true, profiles[0], 'dumpBay'),
    t = f.assets[0].run.truck;
  t.pose.x += 12;
  enterDumpBay(t);
  for (let i = 0; i < 120; i++) advance(f);
  assert.equal(t.v, 0);
  assert.equal(t.state, 'dumpHold');
  assert.equal(t.bed, 0);
  assert.ok(f.notices.some((e) => e.type === 'warn'));
});
import { chain, rigs } from '../src/ui/rig-signals.js';
import { describeFrame } from '../src/ui/trace-values.js';
test('The bench and handoff cards preserve steering, motor and flow values at recorded ticks', () => {
  for (const mode of ['dumpBay', 'bend', 'rock', 'load']) {
    const f = startLab(() => true, profiles[2], mode);
    let lastTurns = 0;
    for (let i = 0; i < (mode === 'dumpBay' ? 845 : 400); i++) {
      const r = last(f);
      assert.ok(Math.abs(r.engineTurns - lastTurns - (r.readings.rpm * r.control.dt) / 60) < 1e-7);
      lastTurns = r.engineTurns;
      if (i % 7 === 0) {
        const data = JSON.stringify(r.after);
        for (const key of Object.keys(rigs)) {
          const stages = chain(key, r);
          assert.equal(stages.length, 5);
          for (const row of stages) {
            assert.equal(row.length, 6);
            assert.ok(
              row.every((x) => typeof x === 'string' && x.length > 0),
              JSON.stringify(row),
            );
            assert.doesNotMatch(row.join(' '), /undefined|NaN|Infinity|—/);
          }
        }
        if (r.control.dock)
          for (let j = 0; j < 5; j++)
            assert.equal(['dock', 'actuator'].includes(describeFrame(r, j, 'drive').proof), true);
        assert.equal(JSON.stringify(r.after), data);
      }
      if (r.cargoBefore > r.after.cargo) assert.ok(r.after.bed >= 0.7 && r.mechanism.hoist.permit);
      advance(f);
    }
  }
});
test('The operator can replay half lift and reconcile the final totals from a standalone dumping cycle', () => {
  const f = startLab(() => true, profiles[0], 'dumpBay');
  for (let i = 1; i < 820; i++) advance(f);
  const e = f.notices.find((x) => x.message.startsWith('Half lift'));
  assert.equal(e.tick, 572);
  assert.ok(Math.abs(e.bed - 24) < 1e-6);
  assert.ok(Math.abs(e.flow - e.rpm * 1.8) < 1e-6);
  assert.ok(Math.abs(e.stroke - 1.141578) < 0.00001);
  assert.equal(f.assets[0].trips, 1);
  assert.ok(f.assets[0].shift.deliveries === 1);
  assert.ok(f.notices.some((e) => e.message.startsWith('Ore flowing')));
  assert.ok(f.assets[0].shift.reviews === 0);
});
