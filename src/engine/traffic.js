import { bayBlocked } from '../world/obstacles.js';
import { edges, spurs } from '../world/route-map.js';
const road = edges.filter((e) => e.name !== 'bypass');
const length = road.reduce((s, e) => s + e.len, 0);
const wrap = (x) => (x + length) % length;

// Coordinate along the common loop, used only to compare traffic order.
// A branch has its own coordinate until the approach to its merge.
function location(a) {
  const t = a.run.truck,
    edge = t.route[0],
    base = edge?.base || edge;
  let offset = 0;
  for (const e of road) {
    if (e === base) {
      let s = t.s;
      if (edge.base && s > edge.entry)
        s = edge.entry + ((s - edge.entry) * (edge.exit - edge.entry)) / (edge.join - edge.entry);
      return { a, d: offset + s, edge: base, s };
    }
    if (e.name === 'main' && base?.name === 'bypass')
      return { a, d: offset + (t.s * e.len) / base.len, edge: base, s: t.s };
    offset += e.len;
    if (!edge && e.to === t.target) return { a, d: offset % length };
  }
  throw new Error('Truck is outside the route graph');
}

export function separation(self, other) {
  const a = location(self),
    b = location(other);
  if (self === other || other.run.truck.parked) return Infinity;
  const separate = a.edge?.name && b.edge?.name && a.edge.name !== b.edge.name;
  if (separate) {
    // No phantom leader across the ramp divide. Check both junctions.
    const leftA = a.edge.len - a.s,
      leftB = b.edge.len - b.s;
    if (a.s < 108 && b.s < 108) return b.s > a.s ? b.s - a.s : Infinity;
    if (Math.min(leftA, leftB) > 155) return Infinity;
    if (leftA === leftB) return self.index > other.index ? 0 : Infinity;
    return leftA > leftB ? leftA - leftB : Infinity;
  }
  if (a.edge?.name === 'bypass' && !b.edge?.name && wrap(b.d - a.d) < length / 2)
    return a.edge.len - a.s + wrap(b.d - edges[0].len - edges[1].len);
  if (b.edge?.name === 'bypass' && !a.edge?.name && wrap(b.d - a.d) < length / 2)
    return wrap(edges[0].len - a.d) + b.s;
  return wrap(b.d - a.d);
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
      const d = location(a).d;
      t.mergeWait = assets.some(
        (b) =>
          b !== a &&
          !b.run.truck.parked &&
          (wrap(location(b).d - d) < 155 || wrap(d - location(b).d) < 207),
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
      const gap = separation(a, b);
      if (gap < t.gap) {
        t.gap = gap;
        t.leader = b.p.id;
      }
    }
  }
}
