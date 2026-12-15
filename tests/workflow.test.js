import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas } from '@napi-rs/canvas';
import { createRoadMask } from '../src/world/road-mask.js';
import { createSimulation } from '../src/simulation/workflow.js';
import { plan } from '../src/planning/shortest-path.js';
import { toCsv } from '../src/data/telemetry.js';

const roadAt = createRoadMask(createCanvas);
const runFor = (run, ticks) => {
  for (let i = 0; i < ticks; i++) run.step();
};

for (const [mode, diverted] of [
  ['clear', false],
  ['side', false],
  ['block', true],
  ['dust', true],
  ['fault', false],
]) {
  test('Complete haulage cycle / ' + mode, () => {
    const run = createSimulation(mode, roadAt);
    const { truck } = run;
    const states = new Set();
    for (let tick = 0; tick < 7200; tick++) {
      if (mode === 'fault' && tick === 300) {
        assert.equal(truck.state, 'fault');
        assert.equal(truck.v, 0);
        assert.equal(truck.scans.length, 0);
        run.toggleObstacle();
      }
      run.step();
      states.add(truck.state);
      if (truck.state === 'loading') {
        assert.equal(truck.v, 0);
        assert.equal(truck.target, 'load');
      }
      if (truck.state === 'complete') break;
    }
    for (const state of ['ready', 'loading', 'tip', 'lower', 'complete'])
      assert.ok(states.has(state), state);
    assert.equal(states.has('blocked'), diverted);
    assert.equal(truck.diverted, diverted);
    assert.equal(truck.target, 'start');
    assert.equal(truck.delivered, 1);
    assert.equal(truck.cargo, 0);
    assert.equal(truck.bed, 0);
    assert.equal(truck.v, 0);
    const csv = toCsv(run.rows);
    assert.ok(csv.split('\n').every((row) => row.split(',').length === 19));
  });
}

test('The planner avoids the main edge when closed', () => {
  assert.equal(plan('A', 'load', 'main')[0].name, 'bypass');
  assert.equal(plan('A', 'load', 'none')[0].name, 'main');
});

test('With automatic rerouting off the truck waits for obstacle removal', () => {
  const run = createSimulation('block', roadAt, false);
  runFor(run, 600);
  assert.equal(run.truck.state, 'blocked');
  assert.equal(run.truck.v, 0);
  run.toggleObstacle();
  runFor(run, 90);
  assert.equal(run.truck.block, false);
  assert.ok(run.truck.v > 0);
  assert.equal(run.truck.diverted, false);
});
