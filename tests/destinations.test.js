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
    start = a.values.gpsLat;
  run(fleet, 1);
  assert.notEqual(a.values.gpsLat, start);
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
  assert.equal(a.run.truck.target, 'dump');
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
test('Three independent bay assignments survive service and a bypass, then release individually', () => {
  const f = newFleet(clear),
    [a, b, c] = f.assets;
  assert.ok(rock(f));
  assert.throws(() => assignDestination(a, 'south'), /Clear the main lane/);
  const goals = ['north', 'west', 'east'];
  f.assets.forEach((a, i) => assignDestination(a, goals[i]));
  assert.equal(b.pending, 'west');
  assert.throws(() => assignDestination(b, 'load'), /Release/);
  run(f, 105);
  f.assets.forEach((a, i) => holding(a, goals[i]));
  assert.ok(c.log.some((e) => e.msg.includes('Bypass selected')));
  const fixed = [a, b].map((a) => ({ ...a.run.truck.pose }));
  assert.ok(releaseDestination(c));
  assert.equal(c.mission, null);
  assert.equal(c.arrival, null);
  assert.equal(releaseDestination(c), false);
  run(f, 110);
  assert.ok(!c.run.truck.parked && c.delivered > 0);
  [a, b].forEach((a, i) => {
    holding(a, goals[i]);
    assert.deepEqual(a.run.truck.pose, fixed[i]);
  });
});
test('A South bay reservation lasts through arrival and merge while both other trucks keep hauling', () => {
  const f = newFleet(clear),
    [a, b, c] = f.assets;
  assignDestination(a, 'south');
  assert.equal(rock(f), false);
  assert.throws(() => assignDestination(c, 'south'), /reserved by HT-01/);
  run(f, 60);
  holding(a, 'south');
  const tonnes = [b.delivered, c.delivered];
  const pos = { ...a.run.truck.pose };
  run(f, 110);
  holding(a, 'south');
  assert.deepEqual(a.run.truck.pose, pos);
  assert.equal(a.run.truck.cargo, 1);
  assert.ok(b.delivered > tonnes[0] && c.delivered > tonnes[1]);
  assert.throws(() => assignDestination(a, 'west'), /Release/);
  releaseDestination(a);
  assert.throws(() => assignDestination(b, 'south'), /reserved by HT-01/);
  run(f, 55);
  assert.equal(destinationIssue(b, 'south'), '');
  assert.ok(a.delivered > 0 && !a.run.truck.parked);
});
test('A queued reservation can be released, and a missed bay is reached on the next pass', () => {
  const f = newFleet(clear);
  const [a, b, c] = f.assets;
  assignDestination(b, 'east');
  assert.equal(b.pending, 'east');
  assert.match(destinationIssue(a, 'east'), /HT-02/);
  releaseDestination(b);
  assert.equal(b.pending, null);
  assert.equal(b.run.truck.state, 'tip');
  assignDestination(a, 'east');
  assert.ok(a.log[0].msg.includes('next pass'));
  assert.ok(routeMetres(a.run.truck) > 150);
  run(f, 100);
  holding(a, 'east');
  assert.equal(b.mission, null);
  assert.ok(b.delivered > 0 && c.delivered > 0);
});
test('A next-free-bay request skips reserved bays and needs an explicit release', () => {
  const f = newFleet(clear);
  const [a, b] = f.assets;
  assignDestination(b, 'north');
  requestStop(a);
  assert.throws(() => assignDestination(a, 'dump'), /Release/);
  run(f, 80);
  assert.equal(a.run.truck.route[0]?.bay, 'West');
  assert.ok(a.run.truck.parked);
  holding(b, 'north');
  releaseDestination(a);
  run(f, 30);
  assert.ok(!a.run.truck.parked && a.distance > 0);
});
for (const goal of ['start', 'dump', 'load']) {
  test(goal + ' keeps the operator assignment through service until release', () => {
    const f = newFleet(clear);
    const a = f.assets[goal === 'load' ? 2 : 0];
    assignDestination(a, goal);
    run(f, 65);
    holding(a, goal);
    const t = a.run.truck;
    assert.equal(t.cargo, goal === 'dump' ? 0 : 1);
    assert.equal(t.bed, 0);
    const delivered = a.delivered;
    if (goal === 'dump') assert.ok(Math.abs(delivered - a.p.cap * a.p.fill) < 1e-5);
    const pose = { ...t.pose };
    run(f, 35);
    holding(a, goal);
    assert.deepEqual(t.pose, pose);
    assert.equal(a.delivered, delivered);
    releaseDestination(a);
    assert.equal(a.mission, null);
    assert.equal(t.direct, false);
    assert.equal(t.state, 'drive');
    assert.ok(t.route.length);
    run(f, 10);
    assert.notDeepEqual(t.pose, pose);
  });
}
test('Sending the current stop during service locks it, release never interrupts the bed', () => {
  const f = newFleet(clear),
    b = f.assets[1];
  assignDestination(b, 'dump');
  assert.equal(b.mission, 'dump');
  assert.equal(b.arrival.target, 'dump');
  assert.equal(b.run.truck.state, 'tip');
  releaseDestination(b);
  assert.equal(b.run.truck.state, 'tip');
  run(f, 10);
  assert.ok(b.run.truck.route.length > 0);
  assert.equal(b.run.truck.bed, 0);
  assert.ok(b.delivered > 0);
});
test('Release while pulling into a bay rejoins the route without a position jump', () => {
  const f = newFleet(clear),
    a = f.assets[0];
  assignDestination(a, 'north');
  for (let i = 0; i < 1800 && !(a.run.truck.s > a.run.truck.route[0].entry + 40); i++) advance(f);
  const pose = { ...a.run.truck.pose };
  releaseDestination(a);
  assert.deepEqual(a.run.truck.pose, pose);
  assert.ok(a.run.truck.leaving);
  run(f, 35);
  assert.ok(!a.run.truck.parked && !a.run.truck.leaving && a.delivered > 0);
});
