import { slotPitch, sample, edges } from '../world/route-map.js';
export const headway = 9,
  serviceSeconds = 6;
export const stations = ['load', 'dump', 'plant', 'start', 'merge', 'A', 'B'];
// Every truck starts empty, stopped on its own marked workshop pad.
export function stage(a, fleet, first = false) {
  const t = a.run.truck;
  if (first) {
    t.s = (fleet.assets.length - 1 - a.index) * slotPitch;
    t.pose = sample(edges[0], t.s);
    t.nextScan = 0;
  }
  t.staged = true;
  t.state = 'workshop';
  a.readyAt = first ? 2 : fleet.time + serviceSeconds;
  fleet.line.push(a);
}
export function updateSlots(fleet) {
  let time = fleet.lastRelease;
  for (const a of fleet.line) {
    a.slot = Math.max(fleet.time, a.readyAt, time + fleet.headway);
    time = a.slot;
  }
}
export function schedule(fleet, log) {
  const front = fleet.line[0];
  if (front && !fleet.closing) {
    const t = front.run.truck;
    if (
      !fleet.dispatchHeld &&
      !t.depotHold &&
      fleet.time >= front.readyAt &&
      fleet.time - fleet.lastRelease >= fleet.headway - 1e-8 &&
      t.gap >= 155 &&
      !t.block &&
      !t.noRoute
    ) {
      fleet.line.shift();
      t.staged = false;
      t.state = 'drive';
      front.departed = fleet.time;
      fleet.lastRelease = fleet.time;
      log(front, 'Workshop cleared · departure ' + ++fleet.releases, 'ok');
    }
  }
  updateSlots(fleet);
  // Grant each service area to the nearest approach. Keep its exit locked
  // until the previous vehicle has actually cleared the platform.
  for (const key of stations) {
    const zone = fleet.zones[key];
    let a = zone.owner;
    if (a) {
      const t = a.run.truck,
        e = t.route[0];
      if (
        t.parked ||
        t.state === 'offDuty' ||
        (e && e.from === key && t.s > 125) ||
        (e && e.from !== key && e.to !== key) ||
        (!e && t.target !== key)
      )
        zone.owner = null;
    }
    const arrivals = [];
    for (const asset of fleet.assets) {
      const t = asset.run.truck,
        e = t.route[0];
      if (t.parked || t.state === 'offDuty' || t.staged) continue;
      if (!e && t.target === key) arrivals.push({ a: asset, d: 0 });
      else if (e?.to === key && e.len - t.s < 320 && !t.parked)
        arrivals.push({ a: asset, d: e.len - t.s });
    }
    arrivals.sort((a, b) => a.d - b.d || a.a.index - b.a.index);
    if (!zone.owner && arrivals.length) zone.owner = arrivals[0].a;
    zone.waiting = arrivals.filter((x) => x.a !== zone.owner).map((x) => x.a.p.id);
    for (const { a, d } of arrivals) {
      const t = a.run.truck;
      t.zone = key;
      if (a !== zone.owner) {
        t.yieldTo = zone.owner.p.id;
        const clearance = ['merge', 'A', 'B'].includes(key) ? 100 : 0;
        if (d - clearance < t.gap) {
          t.gap = Math.max(0, d - clearance);
          t.leader = t.yieldTo;
        }
      }
    }
  }
}
// Separating-axis test for oriented 9.2 m x 4.6 m truck envelopes.
// Taller parts, tire slip and articulated joints are outside this planar model.
export function overlaps(a, b) {
  const dx = b.x - a.x,
    dy = b.y - a.y;
  if (dx * dx + dy * dy > 10600) return false;
  const c = Math.abs(Math.cos(a.a - b.a)),
    s = Math.abs(Math.sin(a.a - b.a));
  for (const p of [a, b]) {
    const x = Math.cos(p.a),
      y = Math.sin(p.a);
    if (
      Math.abs(dx * x + dy * y) >= 46 * (1 + c) + 23 * s ||
      Math.abs(dy * x - dx * y) >= 23 * (1 + c) + 46 * s
    )
      return false;
  }
  return true;
}
export function audit(fleet) {
  const all = fleet.assets;
  let nearest = Infinity,
    overlap = false;
  for (let i = 0; i < all.length; i++)
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i].run.truck.pose,
        b = all[j].run.truck.pose;
      const d = (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
      nearest = Math.min(nearest, d);
      if (d < 10600 && overlaps(a, b)) overlap = true;
    }
  fleet.nearest = Math.sqrt(nearest) / 10;
  fleet.minimum = Math.min(fleet.minimum, fleet.nearest);
  if (overlap && !fleet.overlap) fleet.contacts++;
  fleet.overlap = overlap;
}
