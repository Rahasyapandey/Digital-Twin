import { applyHoist } from './mechanisms.js';
import { stops } from '../world/route-map.js';
import { plan } from '../planning/shortest-path.js';
import { station } from '../world/scenarios.js';
import { hypot, abs, angle, toRad, clamp, min, smooth } from '../shared/math.js';

// Check alignment, simulate two bucket loads, tip the bed, and set the next target.
export function unloadTarget(truck) {
  return truck.outlet || 'dump';
}
export function emptyTarget(truck) {
  return truck.closing ? 'start' : 'load';
}
function travel(truck, next, note) {
  if (next === 'load') truck.ringNotified = false;
  truck.docked = false;
  truck.route = plan(truck.target, next, 'none');
  truck.target = next;
  truck.wait = truck.s = 0;
  truck.state = 'drive';
  note('Target: ' + station[next]);
}
// An operator assignment owns the stop until an explicit release.
// Finish the service once, then leave the payload and bed untouched.
function finish(truck, next, note) {
  if (truck.direct) {
    truck.state = 'held';
    note('Holding until release');
  } else travel(truck, next, note);
}
export function resumeStation(truck, note) {
  if (truck.state !== 'held') return;
  const next = truck.cargo ? unloadTarget(truck) : emptyTarget(truck);
  travel(truck, next, note);
}
export function park(truck, dt, note) {
  if (truck.state === 'held' || truck.state === 'offDuty') return;
  if (
    truck.direct &&
    truck.wait === 0 &&
    (truck.target === 'start' ||
      (['dump', 'plant'].includes(truck.target) && truck.cargo === 0) ||
      (truck.target === 'load' && truck.cargo === 1))
  ) {
    truck.state = 'held';
    return;
  }
  truck.wait += dt;
  if (truck.target === 'load') {
    const p = truck.pose,
      aligned =
        hypot(p.x - stops.load.x, p.y - stops.load.y) < 2 &&
        abs(angle(p.a - Math.PI)) < toRad(3) &&
        truck.v === 0;
    if (!aligned) {
      truck.state = 'align';
      return;
    }
    if (truck.wait < 1) {
      truck.state = 'ready';
      return;
    }
    if (truck.state !== 'loading') {
      truck.state = 'loading';
      note('Bed aligned · bucket active');
    }
    const u = truck.wait - 1;
    truck.cargo = (clamp((u - 1.35) * 2) + clamp((u - 4.35) * 2)) / 2;
    if (u >= 6) {
      truck.cargo = 1;
      note('Bucket clear');
      finish(truck, unloadTarget(truck), note);
    }
  } else if (['dump', 'plant'].includes(truck.target)) {
    const q = truck.wait;
    const reference = min(smooth(clamp(q / 2)), smooth(clamp((5 - q) / 1.7)));
    applyHoist(truck, reference, dt);
    if (!truck.hoist.permit) return;
    // Transfer is gated by the measured bed angle. A stopped ram below
    // the release angle cannot discharge material on elapsed time alone.
    if (truck.bed >= 0.7 && truck.cargo > 0) {
      truck.releaseTime = (truck.releaseTime || 0) + dt;
      truck.cargo = Math.max(0, 1 - smooth(clamp(truck.releaseTime / 1.8)));
      if (truck.cargo < 1e-7) truck.cargo = 0;
    }
    truck.delivered = 1 - truck.cargo;
    truck.state = q < 3.3 ? 'tip' : 'lower';
    if (q >= 5 && truck.bed === 0 && !truck.cargo) {
      truck.releaseTime = 0;
      note('Bed down · empty');
      finish(truck, emptyTarget(truck), note);
    }
  } else {
    truck.state = truck.closing ? 'offDuty' : 'complete';
    note('Returned to workshop');
  }
}
