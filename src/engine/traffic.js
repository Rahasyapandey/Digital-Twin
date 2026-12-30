import { bayBlocked } from '../world/obstacles.js';
import { spurs } from '../world/route-map.js';

// Traffic follows the actual one-way route. Shared approaches compare the
// distance along the lane. Separate service branches only share a merge lock.
function location(a) {
  const t = a.run.truck,
    edge = t.route[0];
  let s = t.s;
  if (edge?.base && s > edge.entry)
    s = edge.entry + ((s - edge.entry) * (edge.exit - edge.entry)) / (edge.join - edge.entry);
  return { road: edge?.base || edge?.yardBase || edge, s, node: !edge ? t.target : null };
}
export function separation(self, other, positions) {
  const t = self.run.truck,
    u = other.run.truck;
  if (self === other || u.parked || u.state === 'offDuty' || !t.route.length) return Infinity;
  const a = positions?.[self.index] || location(self),
    b = positions?.[other.index] || location(other);
  if (a.road && b.road && a.road !== b.road && a.road.to === b.road.to) {
    const left = a.road.len - a.s,
      otherLeft = b.road.len - b.s;
    if (Math.min(left, otherLeft) < 155 && left > otherLeft) return left - otherLeft;
  }
  let offset = -a.s;
  for (const edge of t.route) {
    const road = edge.base || edge.yardBase || edge;
    if (road === b.road && offset + b.s >= 0) return offset + b.s;
    offset += road.len;
    if (b.node === road.to && offset >= 0) return offset;
    if (offset > 380) break;
  }
  // At a fork the first metres of the outgoing roads still overlap.
  if (
    a.road &&
    b.road &&
    a.road !== b.road &&
    a.road.from === b.road.from &&
    a.s < 155 &&
    b.s < 155 &&
    b.s > a.s
  )
    return b.s - a.s;
  return Infinity;
}

// A named assignment reserves the entire bay, even during a prior service.
// Keep it reserved until the departing truck clears the exit.
export function bayOwner(fleet, edge) {
  const key = edge.bay.toLowerCase();
  return fleet.assets.find(
    (b) =>
      b.mission === key ||
      b.pending === key ||
      b.run.truck.route[0] === edge ||
      b.run.truck.route.some((r) => r.via === edge || r.returnEdge === edge),
  );
}

// Reserve an off-road bay; the truck retains lane priority until parked.
// A departure requires sufficient approach space on both sides.
export function dispatch(fleet) {
  const assets = fleet.assets;
  const positions = assets.map(location);
  for (const a of assets) {
    const t = a.run.truck,
      edge = t.route[0];
    if (a.request && !a.mission && !a.pending && edge && !edge.base) {
      const free = spurs.find(
        (e) =>
          e.base === edge &&
          t.s <= e.entry &&
          !bayOwner(fleet, e) &&
          !bayBlocked(fleet, e) &&
          !(fleet.rock && e.name === 'main'),
      );
      if (free) t.route[0] = free;
    }
    if (t.parked && !a.request && !a.mission) {
      const d = positions[a.index];
      t.mergeWait = assets.some(
        (b) =>
          b !== a &&
          !b.run.truck.parked &&
          positions[b.index].road === d.road &&
          positions[b.index].s - d.s < 174 &&
          d.s - positions[b.index].s < 155,
      );
      if (!t.mergeWait) {
        t.parked = false;
        t.leaving = true;
      }
    }
  }
  // Take every gap before any vehicle moves.
  for (const a of assets) {
    const t = a.run.truck;
    t.gap = Infinity;
    t.zone = '';
    t.yieldTo = '';
    t.leader = '';
    if (t.parked) continue;
    for (const b of assets) {
      const gap = separation(a, b, positions);
      if (gap < t.gap) {
        t.gap = gap;
        t.leader = b.p.id;
      }
    }
  }
}
