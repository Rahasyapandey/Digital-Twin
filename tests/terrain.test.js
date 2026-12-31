import test from 'node:test';
import assert from 'node:assert/strict';
import { Raycaster, Vector3 } from 'three';
import { buildMine } from '../src/scene3d/models/mine.js';
import { edges, sample, spurs } from '../src/world/route-map.js';

const { group, point } = buildMine();

// Cast against the rendered triangles, independently of the height field that
// positions the truck. A second layer of terrain won't show up in point() alone.
function checkLane(road, s, offset = 0) {
  const p = sample(road, s);
  const ground = point(p.x - offset * Math.sin(p.a), p.y + offset * Math.cos(p.a));
  const ray = new Raycaster(new Vector3(ground.x, 80, ground.z), new Vector3(0, -1, 0));
  const [top] = ray.intersectObject(group, true);
  const at = `${road.bay || road.name || road.from + '–' + road.to}, ${s / 10} m, offset ${offset / 10} m`;
  assert.ok(top, 'Missing surface at ' + at);
  // Allow the road covering, painted markings and cross-slope at turnout merges.
  const height = top.point.y - ground.y;
  assert.ok(height >= -0.15 && height < 0.25, `Surface ${height.toFixed(3)} m above road at ${at}`);
}

test('Loaded HT-03 has a clear cab and bed at 221.4 m from the dumping bay', () => {
  const climb = edges[4];
  const s = climb.len + edges[6].len - 221.4 * 10;
  for (const along of [-40, 0, 40])
    for (const side of [-18, 0, 18]) checkLane(climb, s + along, side);
});

test('The pit rim stays clear of the climb, workshop return and passing bays', () => {
  checkLane(edges[4], 3910);
  checkLane(edges[5], 1205);
  for (const road of spurs) checkLane(road, road.stop);
});

test('Shoulder posts stay outside adjacent lanes at junctions', () => {
  checkLane(edges[1], 324, 10);
  checkLane(edges[6], 152, -10);
  checkLane(edges[8], 598, 20);
  checkLane(edges[11], 238, -10);
});

test('Road strips follow the cross-slope through the switchback and West bay', () => {
  checkLane(edges[4], 1908, -20);
  checkLane(spurs[2], spurs[2].stop, -20);
});
