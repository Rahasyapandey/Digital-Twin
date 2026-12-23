import { routeDistance } from '../planning/destination.js';
import { plan } from '../planning/shortest-path.js';
import { station } from '../world/scenarios.js';
import { park } from './stations.js';
import { command, observe, move } from './guidance.js';

export function drive(t, dt, autoRoute, note, rescan) {
  const edge = t.route[0];
  const pullIn = edge.bay && !t.leaving;
  const remaining = routeDistance(t);
  const obs = observe(t);
  t.control = command(t, obs, dt, Math.max(0, remaining));
  move(t, t.control, dt);
  if (t.parked) return;
  if (obs.obstacle) {
    if (!['brake', 'blocked'].includes(t.state)) {
      note('Obstacle in lane');
      t.stopCount++;
    }
    t.state = t.v > 0 ? 'brake' : 'blocked';
    if (!t.v) t.wait += dt;
    if (!t.v && autoRoute && t.wait > 1.8 && edge.to === 'A' && !t.diverted) {
      // Replace only the closed segment, retaining the assigned bay or station.
      t.route = [edge, ...plan('A', 'B', 'main'), ...t.route.slice(2)];
      t.diverted = true;
      t.state = 'replan';
      t.wait = 0;
      note('Main lane closed · bypass');
      rescan();
    }
    return;
  }
  t.wait = 0;
  t.state =
    pullIn && t.s >= edge.entry ? 'parking' : t.leaving ? 'merge' : t.diverted ? 'replan' : 'drive';
  if (pullIn && t.s >= edge.stop - 0.002) {
    t.v = 0;
    t.parked = true;
    t.state = 'parked';
    return;
  }
  if (t.leaving && t.s >= edge.join) {
    t.route[0] = edge.base;
    t.s = edge.exit + t.s - edge.join;
    t.leaving = false;
    t.state = 'drive';
    return;
  }
  if (t.s >= edge.len - 0.002) {
    t.route.shift();
    if (edge.to === 'B') t.diverted = false;
    t.s = Math.max(0, t.s - edge.len);
    if (!t.route.length) {
      t.v = 0;
      t.wait = 0;
      note(station[t.target] + ' reached');
      park(t, dt, note);
    }
  }
}
