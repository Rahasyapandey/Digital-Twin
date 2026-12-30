import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newFleet,
  advance,
  toggleSite,
  assignDestination,
  releaseDestination,
  destinationIssue,
} from '../src/engine/fleet.js';
import { bayOwner } from '../src/engine/traffic.js';
import { sites } from '../src/world/obstacles.js';
import { castRay } from '../src/sensors/range.js';
import { frameCsv, validateFrame } from '../src/engine/frames.js';
import { spurs } from '../src/world/route-map.js';

function scenario(...ids) {
  const f = newFleet(() => true, true);
  for (const id of ids) assert.equal(toggleSite(f, id), '');
  return f;
}
function until(f, test, limit = 34000) {
  for (let i = 0; i < limit; i++) {
    advance(f);
    const frame = f.assets[0].frames.at(-1);
    assert.ok(frame.ok, 'frame ' + frame.tick + ' ' + JSON.stringify(frame.checks));
    if (test(frame)) return frame;
  }
  assert.fail('Condition not reached in ' + limit + ' frames');
}

test('All 21 map sites can coexist and clear separately. Range sensors take the closest hit.', () => {
  const ids = Object.keys(sites);
  assert.equal(ids.length, 21);
  const f = scenario(...ids);
  advance(f);
  const frame = f.assets[0].frames[0];
  assert.equal(frame.rocks.length, 21);
  assert.equal(frame.control.obs.obstacle, true);
  assert.equal(frame.after.speed, 0);
  assert.match(frameCsv([frame]), /main\|bypass/);
  for (const id of ids) assert.equal(toggleSite(f, id), '');
  assert.equal(f.points.length, 0);
  assert.equal(frame.rocks.length, 21);
  assert.equal(toggleSite(f, 'unknown'), 'Unknown road section');
  until(f, (r) => r.after.speed > 0, 3);
  for (const points of [
    [
      [100, 0],
      [60, 0],
    ],
    [
      [60, 0],
      [100, 0],
    ],
  ]) {
    const ray = castRay(() => true, { x: 0, y: 0 }, 0, 200, points);
    assert.equal(ray.distance, 46);
  }
});

test('Truck physically traverses and releases all four bay roads in a single cycle with five rocks', () => {
  const f = scenario('main', 'bypass', 'east', 'north', 'west');
  const visited = new Set();
  const a = f.assets[0];
  let testInvalid = true;
  until(f, (r) => {
    assert.ok(!r.parked);
    for (const id of f.rocks)
      assert.ok(Math.hypot(r.after.x - sites[id].x, r.after.y - sites[id].y) > 50, id);
    const e = r.path[0];
    if (e?.pass && Math.abs(r.progress - e.stop) < 2) {
      visited.add(e.pass);
      assert.equal(bayOwner(f, e.via), a);
      assert.ok(r.after.speed > 0);
      assert.ok(Math.hypot(r.after.x - e.stand.x, r.after.y - e.stand.y) < 7);
      if (testInvalid) {
        const id = e.pass.toLowerCase() + 'Bay';
        assert.ok(toggleSite(f, id));
        assert.equal(
          validateFrame({ ...r, rocks: [...r.rocks, id] }, a.frames.at(-2)).route,
          false,
        );
        testInvalid = false;
      }
    }
    return a.trips > 0 && r.targetAfter === 'load';
  });
  assert.deepEqual([...visited], ['South', 'East', 'West', 'North']);
  for (const e of spurs) assert.equal(bayOwner(f, e), undefined);
  assert.ok(a.delivered > 0);
});
test('A closed or reserved bay cannot be selected. A reopened bay releases a waiting truck.', () => {
  const f = scenario('east', 'eastBay');
  const a = f.assets[0];
  assert.match(destinationIssue(a, 'east'), /blocked/);
  const stop = until(f, (r) => r.control.obs.noRoute && !r.control.obs.speed && !r.after.speed);
  assert.equal(stop.control.brake, 100);
  assert.equal(stop.after.speed, 0);
  assert.equal(toggleSite(f, 'eastBay'), '');
  const go = until(f, (r) => r.after.speed > 0, 3);
  assert.equal(go.pass, 'East');
  const g = scenario();
  assignDestination(g.assets[0], 'west');
  assert.match(toggleSite(g, 'westBay'), /reserved/);
});
test('A North parking order survives an East detour and only releases on command', () => {
  const f = scenario('east');
  const a = f.assets[0];
  assignDestination(a, 'north');
  until(f, (r) => r.pass === 'East');
  until(f, (r) => r.parked);
  assert.equal(a.arrival.target, 'north');
  const stopped = { ...a.run.truck.pose };
  for (let i = 0; i < 80; i++) advance(f);
  assert.deepEqual(a.run.truck.pose, stopped);
  assert.ok(releaseDestination(a));
  until(f, (r) => r.after.speed > 0, 5);
});
test('Releasing a downstream parking order during a pass keeps the exit and cancels the stop', () => {
  const f = scenario('east');
  const a = f.assets[0];
  assignDestination(a, 'north');
  until(f, (r) => r.pass === 'East');
  assert.ok(releaseDestination(a));
  until(f, (r) => {
    assert.ok(!r.parked);
    return r.state === 'loading';
  });
  assert.equal(a.mission, null);
});
test('Single lane rocks stop motion without a false arrival and clearing restores movement', () => {
  for (const id of ['start', 'load', 'bend']) {
    const f = scenario(id);
    const stopped = until(f, (r) => r.after.speed === 0 && r.control.obs.obstacle);
    const after = until(f, (r) => r.tick === stopped.tick + 160);
    assert.equal(after.after.speed, 0);
    assert.equal(after.control.brake, 100);
    assert.equal(after.after.x, stopped.after.x);
    assert.equal(after.rerouted, false);
    assert.equal(after.control.obs.noRoute, true);
    assert.equal(toggleSite(f, id), '');
    until(f, (r) => r.after.speed > 0, 5);
  }
});
test('Multiple trucks share reserved detours without overlapping reservations or a permanent queue', () => {
  const f = newFleet(() => true);
  for (const id of ['main', 'bypass', 'north', 'west']) assert.equal(toggleSite(f, id), '');

  let eastAdded = false;
  for (let i = 0; i < 34500 && f.assets.some((a) => !a.trips); i++) {
    if (i === 520) {
      assert.equal(toggleSite(f, 'east'), '');
      eastAdded = true;
    }
    advance(f);
    assert.equal(f.contacts, 0);
    const passes = f.assets.flatMap((a) => a.run.truck.route.map((e) => e.pass)).filter(Boolean);
    assert.equal(new Set(passes).size, passes.length);
    for (const a of f.assets) assert.ok(a.frames.at(-1).ok);
  }
  assert.ok(eastAdded);
  for (const a of f.assets) assert.ok(a.trips >= 1 && a.delivered > 0, a.p.id);
});
