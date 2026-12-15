// Print the sensor readings each time the truck changes state, without a browser.
import { createCanvas } from '@napi-rs/canvas';
import { createRoadMask } from '../src/world/road-mask.js';
import { createSimulation } from '../src/simulation/workflow.js';

const run = createSimulation('block', createRoadMask(createCanvas));
const { truck } = run;
const changes = [];
const metres = (distance) => (distance === null ? '—' : (distance / 10).toFixed(2));
let previous;
for (let tick = 0; tick <= 7200; tick++) {
  if (previous !== truck.state) {
    changes.push({
      time_s: truck.t.toFixed(2),
      target: truck.target,
      lidar_m: metres(truck.front),
      radar_m: metres(truck.radar),
      block: truck.block,
      state: truck.state,
      payload_pct: Math.round(100 * truck.cargo),
    });
    previous = truck.state;
  }
  if (truck.state === 'complete') break;
  run.step();
}
console.table(changes);
