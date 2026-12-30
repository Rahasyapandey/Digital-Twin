import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newFleet,
  advance,
  toggleSite,
  assignDestination,
  releaseDestination,
} from '../src/engine/fleet.js';
import { updateSlots, overlaps } from '../src/engine/schedule.js';
import { slotPitch, edges, sample } from '../src/world/route-map.js';
function run(f, n) {
  for (let i = 0; i < n * 60; i++) advance(f);
}
test('Workshop dispatch respects the selected headway, operator hold and exit closure', () => {
  const f = newFleet(() => true);
  const [first, second] = f.assets;
  f.headway = 15;
  updateSlots(f);
  assert.deepEqual(
    f.line.map((x) => x.slot),
    [2, 17, 32, 47, 62, 77, 92],
  );
  assert.equal(toggleSite(f, 'start'), '');
  run(f, 4);
  assert.equal(f.releases, 0);
  f.dispatchHeld = true;
  assert.equal(toggleSite(f, 'start'), '');
  run(f, 1);
  assert.equal(f.releases, 0);
  f.dispatchHeld = false;
  run(f, 2);
  assert.equal(f.releases, 1);
  f.dispatchHeld = true;
  const p = first.distance;
  run(f, 16);
  assert.ok(first.distance > p && f.releases === 1);
  f.dispatchHeld = false;
  run(f, 1);
  assert.equal(f.releases, 2);
  assert.ok(second.departed - first.departed >= 15);
  assert.equal(f.contacts, 0);
});
test('Oriented vehicle envelopes detect overlaps and respect different headings', () => {
  const a = { x: 0, y: 0, a: 0 };
  assert.ok(overlaps(a, { ...a, x: 90 }));
  assert.ok(!overlaps(a, { ...a, x: 93 }));
  assert.ok(!overlaps(a, { ...a, y: 50 }));
  assert.ok(overlaps(a, { ...a, y: 50, a: Math.PI / 2 }));
});
test('A truck owning the excavation platform holds the queue until release', () => {
  const f = newFleet(() => true);
  const [a, b] = f.assets;
  for (const [i, unit] of [a, b].entries()) {
    const t = unit.run.truck;
    f.line.shift();
    t.staged = false;
    t.state = 'drive';
    t.route = [edges[3]];
    t.s = edges[3].len - 50 - 175 * i;
    t.pose = sample(edges[3], t.s);
    t.nextScan = 0;
  }
  f.dispatchHeld = true;
  assignDestination(a, 'load');
  run(f, 17);
  assert.equal(a.run.truck.state, 'held');
  assert.equal(f.zones.load.owner, a);
  assert.equal(b.run.truck.yieldTo, a.p.id);
  assert.equal(b.run.truck.v, 0);
  assert.equal(b.run.truck.cargo, 0);
  assert.equal(f.contacts, 0);
  assert.ok(releaseDestination(a));
  // Wait for the leader to clear the exit, the second truck to pull up,
  // and the excavator to finish its first bucket.
  for (let i = 0; i < 15 * 60 && b.run.truck.cargo === 0; i++) advance(f);
  assert.ok(f.zones.load.owner === b);
  assert.equal(f.contacts, 0);
  assert.ok(b.run.truck.cargo > 0);
});
import { endShift, assignOutlet } from '../src/engine/shift-cycle.js';
import { startLab } from '../src/engine/lab.js';
import { profiles } from '../src/engine/catalog.js';
test('Seven trucks use the short loop for repeated hauls and park only at shift end', () => {
  const f = newFleet(() => true);
  assert.equal(f.assets.length, 7);
  assert.deepEqual(
    f.assets.filter((a) => a.outlet === 'plant').map((a) => a.p.id),
    ['HT-02', 'HT-05'],
  );
  const visited = new Set(),
    departures = [],
    parked = new Set();
  for (const a of f.assets) {
    const t = a.run.truck;
    assert.equal(t.s, (6 - a.index) * slotPitch);
    assert.equal(t.cargo, 0);
    assert.equal(t.state, 'workshop');
  }
  for (let i = 0; i < 89000 && !f.completedAt; i++) {
    if (!f.closing && f.assets.every((a) => a.trips >= 2)) endShift(f);
    advance(f);
    assert.equal(f.contacts, 0);
    let loading = 0;
    const occupied = new Set();
    for (const a of f.assets) {
      const t = a.run.truck,
        r = a.frames.at(-1);
      assert.ok(r.ok, a.p.id + ' ' + r.tick + JSON.stringify(r.checks));
      if (a.departed === f.time) departures.push(a);
      if (t.state === 'ready' || t.state === 'loading') loading++;
      if (t.dock || t.docked) {
        assert.equal(t.target, a.outlet);
        assert.ok(!occupied.has(t.target));
        occupied.add(t.target);
      }
      if (!f.closing) {
        assert.notEqual(t.target, 'start');
        assert.notEqual(t.state, 'complete');
        if (a.trips > 0) assert.notEqual(t.state, 'workshop');
      }
      if (t.route[0] === edges[11]) visited.add(a);
      if (t.state === 'offDuty') {
        assert.ok(f.closing);
        assert.equal(t.v, 0);
        assert.equal(t.cargo, 0);
        assert.equal(t.bed, 0);
        assert.ok(Math.abs(t.pose.y - 1840) < 2);
        parked.add(t.stand);
      }
    }
    assert.ok(loading <= 1);
  }
  assert.ok(f.completedAt);
  assert.deepEqual(
    departures.map((a) => a.p.id),
    f.assets.map((a) => a.p.id),
  );
  assert.equal(visited.size, 7);
  assert.equal(parked.size, 7);
  for (const a of f.assets) {
    assert.ok(a.trips >= 2);
    assert.ok(Math.abs(a.delivered - a.trips * a.p.cap * a.p.fill) < 1e-5);
    assert.equal(a.atPlant > 0, a.outlet === 'plant');
  }
  assert.ok(Math.abs(f.plant.feed - f.plant.clean - f.plant.reject - f.plant.stock) < 1e-6);
  const end = f.time;
  advance(f);
  assert.equal(f.time, end);
});
test('Plant transfer is gated by the hoist and split by dry mass', () => {
  const f = startLab(() => true, profiles[0], 'plant'),
    a = f.assets[0];
  run(f, 6);
  assert.equal(f.plant.feed, 0);
  assert.equal(a.run.truck.target, 'plant');
  run(f, 10);
  assert.equal(a.trips, 1);
  assert.equal(a.run.truck.target, 'load');
  assert.ok(f.plant.stock > 0 && f.plant.clean > 0);
  assert.ok(Math.abs(f.plant.feed - a.delivered) < 1e-6);
  run(f, 75);
  assert.equal(f.plant.stock, 0);
  assert.ok(Math.abs(f.plant.clean - f.plant.feed * 0.82) < 1e-6);
  assert.ok(Math.abs(f.plant.reject - f.plant.feed * 0.18) < 1e-6);
  assert.equal(a.shift.reviews, 0);
});
test('Shift end cancels new departures and preserves an operator hold until release', () => {
  const f = newFleet(() => true);
  const a = f.assets[0];
  assert.ok(assignOutlet(a, 'plant'));
  assert.equal(a.run.truck.outlet, 'plant');
  assignDestination(a, 'start');
  endShift(f);
  advance(f);
  assert.ok(!f.completedAt);
  assert.equal(a.mission, 'start');
  assert.ok(releaseDestination(a));
  advance(f);
  assert.ok(f.completedAt);
  assert.equal(f.releases, 0);
  assert.ok(f.assets.every((a) => a.run.truck.state === 'offDuty'));
});
test('The simulated shift clock shuts the gate automatically', () => {
  const f = newFleet(() => true);
  f.duration = 1;
  run(f, 1.5);
  assert.equal(f.completedAt, 1);
  assert.equal(f.releases, 0);
  assert.equal(f.line.length, 0);
  assert.ok(f.assets.every((a) => a.run.truck.state === 'offDuty'));
  assert.equal(assignOutlet(f.assets[0], 'plant'), false);
});
test('A change of outlet waits for the next load and never redirects a truck mid-haul', () => {
  const f = startLab(() => true, profiles[0], 'load');
  const a = f.assets[0],
    t = a.run.truck;
  run(f, 1);
  assert.equal(t.state, 'loading');
  assert.equal(assignOutlet(a, 'plant'), true);
  run(f, 7);
  assert.equal(t.target, 'plant');
  assert.equal(t.route.at(-1).to, 'plant');
  const path = [...t.route];
  assert.equal(assignOutlet(a, 'dump'), true);
  run(f, 1);
  assert.equal(t.target, 'plant');
  assert.deepEqual(t.route, path);
  assert.equal(t.outlet, 'dump');
});
import { digPose } from '../src/scene3d/models/excavator.js';
test('Excavator pin lengths and bucket alignment hold through both loading sweeps', () => {
  for (let i = 0; i < 360; i++) {
    const p = digPose(1 + i / 60);
    const radial = 0.76 + 7.02 * Math.cos(p.boom) + 5.18 * Math.cos(p.stick);
    const y = 2.57 + 7.02 * Math.sin(p.boom) + 5.18 * Math.sin(p.stick);
    assert.ok(Math.abs(radial - p.reach) < 1e-6 && Math.abs(y - p.height) < 1e-6);
    if (p.t > 1.35 && p.t < 1.85) {
      assert.ok(Math.abs(p.lipX + 5.55) < 0.45);
      assert.ok(Math.abs(p.lipZ + 8.7) < 0.52);
      assert.ok(y > 5.8 && p.lipY > 4.1);
    }
  }
});
