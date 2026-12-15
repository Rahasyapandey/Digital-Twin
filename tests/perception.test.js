import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { createRoadMask } from '../src/world/road-mask.js';
import { readSensors } from '../src/sensors/range.js';
import { perceive } from '../src/perception/perceive.js';
import { createSimulation } from '../src/simulation/workflow.js';

const roadAt = createRoadMask(createCanvas);

test('Dust limits the front LiDAR while the radar still sees the rock', () => {
  const { truck, scene } = createSimulation('dust', roadAt);
  const frame = readSensors(truck, scene, roadAt);
  assert.equal(frame.quality, 'Dust');
  assert.deepEqual(
    frame.scans.map((s) => s.rays.length),
    [97, 49, 29],
  );
  const result = perceive(frame, roadAt, truck.route, truck.s);
  assert.equal(result.front, null);
  assert.equal(result.radar, 250);
  assert.equal(result.block, false);
});

test('A visible rock can be outside the selected path after rerouting', () => {
  const run = createSimulation('block', roadAt);
  let stoppedDistance = null;
  for (let i = 0; i < 600; i++) {
    run.step();
    if (run.truck.state === 'blocked') stoppedDistance = run.truck.range;
    if (run.truck.diverted) break;
  }
  assert.ok(stoppedDistance > 0);
  assert.equal(run.truck.diverted, true);
  assert.equal(run.truck.range, stoppedDistance);
  assert.equal(run.truck.block, false);
});

test('A missing scan produces a hold signal, even with no measured ranges', () => {
  const lost = perceive({ quality: 'Lost', scans: [] }, roadAt, [], 0);
  assert.equal(lost.range, null);
  assert.equal(lost.block, true);
});
