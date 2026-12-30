import { enterDumpBay } from './docking.js';
import { routeDistance } from '../planning/destination.js';
import { applyJunction } from '../planning/junction.js';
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
  if (t.staged) return;
  if (obs.noRoute) {
    t.state = t.v > 0 ? 'brake' : 'blocked';
    return;
  }
  if (obs.obstacle) {
    if (!['brake', 'blocked'].includes(t.state)) {
      note('Obstacle in lane');
      t.stopCount++;
    }
    t.state = t.v > 0 ? 'brake' : 'blocked';
    if (!t.v) t.wait += dt;
    if (!t.v && autoRoute && t.wait > 1.8 && edge.to === 'A' && !t.diverted && !t.approachBlocked) {
      t.mainSeen = true;
      applyJunction(t);
      if (t.noRoute) {
        note('No permitted route · waiting at fork');
        return;
      }
      t.state = 'replan';
      t.wait = 0;
      note(t.route[1]?.pass ? 'Passing via South bay' : 'Main lane closed · bypass');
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
  if ((t.leaving || edge.pass) && t.s >= edge.join) {
    t.route[0] = edge.returnEdge || edge.base;
    t.nextScan = 0;
    t.s = edge.exit + t.s - edge.join;
    t.leaving = false;
    t.state = 'drive';
    return;
  }
  if (t.s >= edge.len - 0.002) {
    t.route.shift();
    if (edge.to === 'B') {
      t.diverted = false;
      t.mainSeen = false;
    }
    t.s = Math.max(0, t.s - edge.len);
    if (!t.route.length) {
      t.v = 0;
      t.wait = 0;
      note(station[t.target] + ' reached');
      if (['dump', 'plant'].includes(t.target) && t.cargo > 0) enterDumpBay(t);
      else park(t, dt, note);
    }
  }
}
