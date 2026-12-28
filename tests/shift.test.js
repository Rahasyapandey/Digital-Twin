import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newFleet,
  advance,
  toggleSite,
  assignDestination,
  releaseDestination,
} from '../src/engine/fleet.js';
import { updateSlots, overlaps, serviceSeconds } from '../src/engine/schedule.js';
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
test('All seven trucks make two full workshop cycles, with continuous motion and exclusive platforms', () => {
  const f = newFleet(() => true);
  const expected = ['ready', 'loading', 'tip', 'lower', 'complete', 'workshop'];
  const state = new Map(),
    departures = [];
  let last = -Infinity,
    returns = 0;
  assert.equal(f.assets.length, 7);
  for (const [i, a] of f.assets.entries()) {
    const t = a.run.truck;
    assert.equal(t.cargo, 0);
    assert.equal(t.v, 0);
    assert.equal(t.s, (6 - i) * slotPitch);
    assert.equal(t.state, 'workshop');
    state.set(a, { previous: t.state, n: 0, home: -Infinity });
  }
  for (let i = 0; i < 63000 && f.assets.some((a) => a.trips < 2); i++) {
    advance(f);
    assert.equal(f.contacts, 0);
    let loaders = 0,
      dumps = 0;
    for (const a of f.assets) {
      const t = a.run.truck,
        r = a.frames.at(-1),
        s = state.get(a);
      assert.ok(r.ok, a.p.id + ' frame ' + r.tick);
      if (t.state === 'loading' || t.state === 'ready') loaders++;
      if (t.state === 'tip' || t.state === 'lower') dumps++;
      if (t.state === s.previous) continue;
      if (s.previous === 'workshop') {
        assert.ok(f.time - s.home >= serviceSeconds - 1e-6);
        assert.ok(f.time - last >= f.headway - 1e-6);
        last = f.time;
        departures.push(a.p.id);
        assert.equal(t.cargo, 0);
        assert.equal(t.target, 'load');
      }
      if (expected.includes(t.state)) {
        assert.equal(t.state, expected[s.n % expected.length]);
        s.n++;
      }
      if (s.previous === 'loading') {
        assert.equal(t.cargo, 1);
        assert.equal(t.target, 'dump');
      }
      if (s.previous === 'lower') {
        assert.equal(t.cargo, 0);
        assert.equal(t.bed, 0);
        assert.equal(t.target, 'start');
      }
      if (t.state === 'complete') {
        assert.equal(t.cargo, 0);
        assert.equal(t.v, 0);
        assert.equal(t.target, 'start');
        assert.equal(a.trips, Math.round(s.n / expected.length));
        assert.ok(Math.abs(a.delivered - a.trips * a.p.cap * a.p.fill) < 1e-6);
        returns++;
        s.home = f.time;
      }
      s.previous = t.state;
    }
    assert.ok(loaders <= 1 && dumps <= 1);
  }
  assert.deepEqual(
    departures.slice(0, 7),
    f.assets.map((a) => a.p.id),
  );
  assert.ok(f.assets.every((a) => a.trips >= 2));
  console.log(
    returns +
      ' workshop returns at ' +
      f.time.toFixed(1) +
      ' simulation seconds. Minimum centre spacing ' +
      f.minimum.toFixed(2) +
      ' m. ' +
      f.contacts +
      ' overlap events.',
  );
});
