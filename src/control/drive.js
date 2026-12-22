import { min, sqrt, clamp } from '../shared/math.js';
import { plan } from '../planning/shortest-path.js';
import { sample } from '../world/route-map.js';
import { station } from '../world/scenarios.js';
import { park } from './stations.js';

// A blocked approach may switch to the bypass only before junction A.
export function drive(truck, dt, autoRoute, note, rescan) {
  const edge = truck.route[0];
  const distanceLeft = truck.route.reduce((sum, e) => sum + e.len, 0) - truck.s;
  const targetSpeed = truck.block
    ? 0
    : min(truck.limit ?? 52, sqrt(2 * 23 * distanceLeft), edge.name === 'bypass' ? 32 : 52);
  truck.v += clamp(targetSpeed - truck.v, -dt * 31, dt * 19);
  if (truck.block) {
    if (!['brake', 'blocked', 'fault'].includes(truck.state)) {
      note(truck.quality === 'Lost' ? 'Sensor timeout' : 'Obstacle in lane');
      truck.stopCount++;
    }
    truck.state = truck.v > 0 ? 'brake' : truck.quality === 'Lost' ? 'fault' : 'blocked';
    if (!truck.v) truck.wait += dt;
    if (truck.state === 'blocked' && autoRoute && truck.wait > 1.8 && edge.to === 'A') {
      truck.route = [edge, ...plan('A', 'load', 'main')];
      truck.diverted = true;
      truck.state = 'replan';
      truck.wait = 0;
      note('Main lane closed · bypass');
      rescan();
    }
  } else {
    truck.wait = 0;
    truck.state = truck.diverted && truck.target === 'load' && edge.to !== 'load' ? 'replan' : 'drive';
  }
  truck.s += dt * truck.v;
  if (truck.s >= edge.len - 0.002) {
    truck.pose = sample(edge, edge.len);
    truck.route.shift();
    truck.s = 0;
    if (!truck.route.length) {
      truck.v = 0;
      truck.wait = 0;
      note(station[truck.target] + ' reached');
      park(truck, dt, note);
    }
  } else truck.pose = sample(edge, truck.s);
}
