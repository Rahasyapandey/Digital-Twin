import { edges, slotPitch, sample } from '../world/route-map.js';
import { plan } from '../planning/shortest-path.js';
import { gpsFix } from '../sensors/gps.js';

// Model assumptions. Mass is measured in dry tonnes. Water recirculation and
// product quality are outside this simplified washery balance.
export const washRate = 1.2,
  recovery = 0.82;
export const outlets = ['dump', 'plant'];
export function initShift(f) {
  f.duration = 8 * 3600;
  f.closing = false;
  f.completedAt = null;
  f.nextStand = 0;
  f.plant = { feed: 0, stock: 0, clean: 0, reject: 0, processed: 0, rate: 0 };
  for (const a of f.assets) {
    a.outlet = ['HT-02', 'HT-05'].includes(a.p.id) && !f.testRun ? 'plant' : 'dump';
    a.run.truck.outlet = a.outlet;
    a.atPlant = 0;
  }
}
export function assignOutlet(a, outlet) {
  if (!outlets.includes(outlet) || a.fleet.closing) return false;
  a.outlet = outlet;
  a.run.truck.outlet = outlet;
  return true;
}
export function feedPlant(f, a, amount) {
  if (amount <= 0) return;
  f.plant.feed += amount;
  f.plant.stock += amount;
  a.atPlant += amount;
}
export function wash(f, dt) {
  const p = f.plant;
  const amount = Math.min(p.stock, dt * washRate);
  p.rate = amount / dt;
  p.stock -= amount;
  p.processed += amount;
  p.clean = p.processed * recovery;
  p.reject = p.processed - p.clean;
  if (
    f.closing &&
    f.completedAt === null &&
    p.stock === 0 &&
    f.assets.every((a) => a.run.truck.state === 'offDuty')
  )
    f.completedAt = f.time;
}
export function endShift(f) {
  if (f.closing || f.testRun) return;
  f.closing = true;
  f.dispatchHeld = true;
  for (const a of f.assets) {
    const t = a.run.truck;
    t.closing = true;
    // Orders already accepted remain in effect until released.
    if (!a.mission && !a.pending && !a.request && t.staged) {
      t.state = 'offDuty';
      t.target = 'start';
      t.staged = false;
      t.route = [];
      t.s = 0;
      t.wait = 0;
      t.parkFix = gpsFix(t.pose);
    }
  }
  f.line = f.line.filter((a) => a.run.truck.staged);
}
// A one-way trip already past the yard fork completes its assigned job.
// Empty trucks approaching that fork take the yard road immediately.
export function returnToYard(f, a) {
  if (!f.closing) return;
  const t = a.run.truck;
  t.closing = true;
  if (a.mission || a.pending || a.request || t.state === 'offDuty') return;
  if (t.staged) {
    t.state = 'offDuty';
    t.target = 'start';
    t.staged = false;
    t.route = [];
    t.s = 0;
    t.wait = 0;
    t.parkFix = gpsFix(t.pose);
    f.line = f.line.filter((b) => b !== a);
    return;
  }
  if (t.cargo || !t.route.length) return;
  const e = t.route[0];
  if (t.target === 'load' && (e.to === 'merge' || e.to === 'yard')) {
    t.route = [e, ...plan(e.to, 'start', 'none')];
    t.target = 'start';
    t.direct = false;
  }
  // Reserve the farthest available stand first, in actual arrival order.
  // The final waypoint is shortened, so the controller brakes to the stand.
  if (e === edges[5] && t.target === 'start' && !t.parkFix) {
    const slot = f.nextStand++;
    const len = 1136 - slot * slotPitch;
    if (len < t.s + 80) return;
    const end = sample(e, len);
    const home = {
      ...e,
      yardBase: e,
      len,
      pts: [...e.pts.filter((p) => p.s < len), { ...end, s: len }],
    };
    t.route = [home];
    t.parkFix = gpsFix(end);
    t.stand = slot + 1;
  }
}
