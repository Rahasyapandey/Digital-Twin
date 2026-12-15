import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { createRoadMask } from '../src/world/road-mask.js';
import { createSimulation } from '../src/simulation/workflow.js';
import { buildMine } from '../src/scene3d/models/mine.js';
import { buildFrame } from '../src/scene3d/frame.js';
import { camera, createView } from '../src/scene3d/camera.js';

test('3D models and three cameras read the same simulation state', () => {
  const roadAt = createRoadMask(createCanvas);
  const { truck, scene } = createSimulation('block', roadAt);
  const { lamps, landscape } = buildMine(roadAt);
  assert.ok(landscape.length > 0);
  const visible = buildFrame(truck, scene);
  const hidden = buildFrame(truck, scene, { showScan: false });
  assert.ok(visible.data.length > hidden.data.length);
  assert.equal(hidden.data.length, visible.opaque * 7);
  for (const mode of ['track', 'map', 'cab']) {
    const cam = camera(truck, createView(mode), lamps);
    assert.ok(cam.eye.every(Number.isFinite));
    assert.deepEqual(cam.vehicle, [truck.pose.x, truck.pose.y, truck.pose.a]);
  }
});
