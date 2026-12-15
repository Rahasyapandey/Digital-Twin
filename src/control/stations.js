import { plan } from '../planning/shortest-path.js';
import { station } from '../world/scenarios.js';
import { hypot, abs, angle, toRad, clamp, min, smooth } from '../shared/math.js';

// Check alignment, simulate two bucket loads, tip the bed, and set the next target.
function travel(truck, next, note) {
  truck.route = plan(truck.target, next, 'none');
  truck.target = next;
  truck.wait = truck.s = 0;
  truck.state = 'drive';
  note('Target: ' + station[next]);
}
export function park(truck, dt, note) {
  truck.wait += dt;
  if (truck.target === 'load') {
    const p = truck.pose,
      aligned = hypot(p.x - 962, p.y - 574) < 2 && abs(angle(p.a)) < toRad(3) && truck.v === 0;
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
      travel(truck, 'dump', note);
    }
  } else if (truck.target === 'dump') {
    const q = truck.wait;
    truck.bed = min(smooth(clamp(q / 2)), smooth(clamp((5 - q) / 1.7)));
    truck.cargo = 1 - smooth(clamp((q - 1.3) / 1.8));
    truck.delivered = 1 - truck.cargo;
    truck.state = q < 3.3 ? 'tip' : 'lower';
    if (q >= 5) {
      note('Bed down · empty');
      travel(truck, 'start', note);
    }
  } else {
    truck.state = 'complete';
    note('Returned to start');
  }
}
