import test from 'node:test';
import assert from 'node:assert/strict';
import {
  newFleet,
  advance,
  rock,
  requestStop,
  assignDestination,
  releaseDestination,
  destinationIssue,
  status,
  csv,
} from '../src/engine/fleet.js';
import { gpsFix, toLocal } from '../src/sensors/gps.js';
import { destinations, routeMetres } from '../src/planning/destination.js';

const clear = () => true;
const run = (fleet, seconds) => {
  for (let i = 0; i < seconds * 60; i++) advance(fleet);
};
test('Synthetic GPS round trips to the local position used for steering', () => {
  const origin = gpsFix({ x: 0, y: 0 });
  const p = { x: 728.2, y: 172.5 },
    fix = gpsFix(p),
    local = toLocal(fix);
  assert.ok(fix.lat < origin.lat && fix.lon > origin.lon);
  assert.ok(Math.hypot(local.x - p.x, local.y - p.y) < 1e-7);
  const fleet = newFleet(clear);
  const a = fleet.assets[0],
    start = a.values.gpsLon;
  run(fleet, 12);
  assert.notEqual(a.values.gpsLon, start);
  assert.equal(a.values.gpsLat, a.frame.obs.gps.lat);
  const [labels, ...data] = csv(fleet)
    .split('\n')
    .map((r) => r.split(','));
  assert.equal(
    data.filter((d) => d[1] === 'HT-01').at(-1)[labels.indexOf('gpsLat')],
    a.values.gpsLat.toFixed(6),
  );
});
test('A new goal changes the selected path without moving any truck or changing other missions', () => {
  const fleet = newFleet(clear),
    [a, b, c] = fleet.assets;
  const p = { ...a.run.truck.pose },
    route = [...b.run.truck.route],
    other = c.run.truck.target;
  run(fleet, 3);
  Object.assign(p, a.run.truck.pose);
  const prev = routeMetres(a.run.truck);
  assignDestination(a, 'start');
  assert.ok(routeMetres(a.run.truck) > prev);
  assert.deepEqual(a.run.truck.pose, p);
  assert.equal(a.run.truck.route.at(-1).to, 'start');
  assert.deepEqual(b.run.truck.route, route);
  assert.equal(c.run.truck.target, other);
  assert.throws(() => assignDestination(a, 'nowhere'));
  assert.throws(() => assignDestination(a, 'load'), /Release HT-01/);
  assert.equal(requestStop(a), false);
  assert.equal(a.mission, 'start');
  assert.ok(releaseDestination(a));
  assert.equal(a.mission, null);
  assert.equal(a.run.truck.target, 'load');
  assignDestination(a, 'load');
  assert.equal(a.run.truck.route.at(-1).to, 'load');
});
function holding(a, id) {
  const t = a.run.truck;
  const target = toLocal(destinations[id]);
  assert.equal(a.arrival?.target, id);
  assert.equal(a.mission, id);
  assert.equal(t.target, id);
  assert.equal(status(a), 'Holding');
  assert.ok(Math.hypot(target.x - t.pose.x, target.y - t.pose.y) < 2, id);
  assert.equal(a.values.goalLat, destinations[id].lat);
  assert.equal(a.values.goalLon, destinations[id].lon);
  assert.equal(t.v, 0);
  assert.equal(routeMetres(t), 0);
  assert.equal(a.frame.action, 'Stop');
  assert.equal(a.frame.brake, 100);
  assert.match(a.frame.reason, /until release/);
  assert.equal(a.history.at(-1).assignment, id);
  assert.equal(a.log.filter((e) => e.msg.startsWith('Arrived')).length, 1);
}
import { edges, sample, spurs } from '../src/world/route-map.js';
// A targeted approach fixture shortens the wait for service without moving
// any vehicle during a controller step.
function approach(key, distance = 160) {
  const f = newFleet(clear, true);
  const a = f.assets[0],
    t = a.run.truck,
    e = edges.find((edge) => edge.to === key);
  t.route = [e];
  t.target = key;
  t.s = e.len - distance;
  t.pose = sample(e, t.s);
  t.cargo = key === 'dump' ? 1 : 0;
  t.nextScan = 0;
  return [f, a, t];
}
test('Three separate bay reservations survive a bypass without changing other assignments', () => {
  const f = newFleet(clear);
  assert.ok(rock(f));
  assert.throws(() => assignDestination(f.assets[0], 'south'), /Clear the main lane/);
  const goals = ['north', 'west', 'east'];
  goals.forEach((key, i) => assignDestination(f.assets[i], key));
  run(f, 48);
  for (const [i, key] of goals.entries()) {
    const a = f.assets[i];
    assert.equal(a.mission, key);
    assert.equal(a.run.truck.route.at(-1).bay.toLowerCase(), key);
    assert.ok(a.log.some((e) => e.msg.includes('Bypass selected')));
  }
  assert.ok(releaseDestination(f.assets[2]));
  assert.equal(f.assets[2].mission, null);
  assert.equal(f.assets[0].mission, 'north');
  assert.equal(f.assets[1].mission, 'west');
  assert.equal(f.contacts, 0);
});
test('An operator may hold the current workshop slot, then release in queue order', () => {
  const f = newFleet(clear),
    a = f.assets[0];
  const p = { ...a.run.truck.pose };
  assignDestination(a, 'start');
  run(f, 4);
  assert.equal(status(a), 'Holding');
  assert.equal(f.releases, 0);
  assert.deepEqual(a.run.truck.pose, p);
  assert.equal(a.run.truck.target, 'start');
  assert.equal(a.trips, 0);
  assert.ok(releaseDestination(a));
  run(f, 2);
  assert.equal(f.releases, 1);
  assert.equal(a.run.truck.target, 'load');
  assert.ok(a.distance > 0);
});
test('South bay is reserved until the leaving vehicle clears its ramp', () => {
  const f = newFleet(clear),
    [a, b, c] = f.assets;
  assignDestination(a, 'south');
  assert.equal(rock(f), false);
  assert.throws(() => assignDestination(c, 'south'), /reserved by HT-01/);
  run(f, 32);
  holding(a, 'south');
  const p = { ...a.run.truck.pose };
  run(f, 7);
  holding(a, 'south');
  assert.deepEqual(a.run.truck.pose, p);
  assert.equal(a.run.truck.cargo, 0);
  assert.throws(() => assignDestination(a, 'west'), /Release/);
  releaseDestination(a);
  assert.throws(() => assignDestination(b, 'south'), /reserved by HT-01/);
  run(f, 28);
  assert.equal(destinationIssue(b, 'south'), '');
  assert.ok(!a.run.truck.parked);
  assert.equal(f.contacts, 0);
});
test('A reservation after service can be cancelled without interrupting loading', () => {
  const [f, a, t] = approach('load', 40);
  run(f, 4);
  assert.equal(t.state, 'loading');
  assignDestination(a, 'east');
  assert.equal(a.pending, 'east');
  assert.ok(releaseDestination(a));
  assert.equal(a.pending, null);
  assert.equal(t.state, 'loading');
  run(f, 8);
  assert.equal(t.target, 'dump');
  assert.equal(t.cargo, 1);
});
test('Missing a parking entrance routes to its next pass', () => {
  const [f, a, t] = approach('dump', 90);
  assignDestination(a, 'east');
  assert.match(a.log[0].msg, /next pass/);
  assert.ok(routeMetres(t) > 600);
  assert.equal(t.route.at(-1), spurs[1]);
  assert.ok(releaseDestination(a));
  assert.equal(t.target, 'dump');
  run(f, 6);
  assert.ok(t.dock);
  for (let i = 0; i < 600 && t.state !== 'tip'; i++) advance(f);
  assert.equal(t.state, 'tip');
});
test('A next-free-bay request skips reserved bays and needs an explicit release', () => {
  const f = newFleet(clear),
    [a, b] = f.assets;
  assignDestination(b, 'south');
  requestStop(a);
  assert.throws(() => assignDestination(a, 'dump'), /Release/);
  run(f, 40);
  assert.ok(a.request && !a.run.truck.parked);
  holding(b, 'south');
  releaseDestination(a);
  run(f, 1);
  assert.ok(!a.request && a.distance > 0);
});
for (const key of ['start', 'load', 'dump']) {
  test(key + ' retains its assignment through arrival, bed service and a stationary hold', () => {
    const [f, a, t] = approach(key);
    assignDestination(a, key);
    run(f, key === 'dump' ? 25 : 19);
    holding(a, key);
    assert.equal(t.cargo, key === 'load' ? 1 : 0);
    assert.equal(t.bed, 0);
    const delivered = a.delivered,
      p = { ...t.pose };
    if (key === 'dump') assert.ok(Math.abs(delivered - a.p.cap * a.p.fill) < 1e-5);
    run(f, 4);
    holding(a, key);
    assert.deepEqual(t.pose, p);
    assert.equal(a.delivered, delivered);
    releaseDestination(a);
    assert.equal(a.mission, null);
    assert.equal(t.direct, false);
    run(f, 5);
    assert.ok(a.run.truck.route.length);
    assert.notDeepEqual(a.run.truck.pose, p);
  });
}
test('Sending and releasing the unloading stop during tipping never interrupts the bed', () => {
  const [f, a, t] = approach('dump', 40);
  run(f, 4);
  assert.ok(t.dock);
  for (let i = 0; i < 600 && t.state !== 'tip'; i++) advance(f);
  assert.equal(t.state, 'tip');
  assignDestination(a, 'dump');
  assert.equal(a.arrival.target, 'dump');
  releaseDestination(a);
  assert.equal(t.state, 'tip');
  run(f, 8);
  assert.equal(t.target, 'start');
  assert.equal(t.bed, 0);
  assert.ok(a.delivered > 0);
});
test('Release while pulling into a bay rejoins the route without a position jump', () => {
  const f = newFleet(clear, true),
    a = f.assets[0],
    t = a.run.truck;
  assignDestination(a, 'south');
  for (let i = 0; i < 1800 && !(t.route[0].bay && t.s > t.route[0].entry + 40); i++) advance(f);
  const pose = { ...t.pose };
  releaseDestination(a);
  assert.deepEqual(t.pose, pose);
  assert.ok(t.leaving);
  run(f, 18);
  assert.ok(!t.parked && !t.leaving && t.target === 'load');
});
