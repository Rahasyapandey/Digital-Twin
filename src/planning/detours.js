import { sites, bayBlocked } from '../world/obstacles.js';
import { spurs } from '../world/route-map.js';
import { bayOwner } from '../engine/traffic.js';

// A through movement shares the parking road geometry. It has no stop at the
// stand, and carries the original reference so a downstream assignment survives.
function through(via, returnEdge) {
  return { ...via, bay: undefined, pass: via.bay, via, returnEdge };
}
function free(fleet, edge) {
  return !bayBlocked(fleet, edge) && !bayOwner(fleet, edge);
}

export function setDetour(fleet, a) {
  const t = a.run.truck,
    edge = t.route[0];
  t.roadHold = '';
  t.southAvailable = false;
  t.detourChanged = false;
  t.approachBlocked = fleet.rocks.includes(edge?.from === 'yard' ? 'short' : 'start');
  if (!edge || t.parked) return;
  // The short straight is sensor-triggered. An operator-reported bypass
  // obstruction makes the parallel South bay the remaining escape road.
  if (edge.to === 'A' && fleet.rocks.includes('bypass')) {
    const south = spurs[0];
    t.southAvailable = free(fleet, south);
  }
  const base = edge.base || edge.yardBase || edge;
  // Single-lane sites have no parallel exit. Allow a visible obstruction
  // to trigger braking first, then mark the route unavailable after the dwell.
  // The map also supplies a stopping margin on a blind approach.
  for (const id of [
    'start',
    'load',
    'descent',
    'ridge',
    'lower',
    'floor',
    'bend',
    'return',
    'yard',
    'plantIn',
    'plantOut',
    'short',
  ]) {
    const site = sites[id];
    if (!fleet.rocks.includes(id)) continue;
    const remaining = edge.base ? edge.join - t.s + base.len - edge.exit : edge.len - t.s;
    const gap =
      site.edge === base
        ? edge.base && site.s > edge.exit
          ? edge.join - t.s + site.s - edge.exit
          : site.s - t.s
        : t.route[1] === site.edge
          ? remaining + site.s
          : Infinity;
    if (gap > 0 && (gap < 84 + (t.v * t.v) / 60 || (gap < 300 && t.block && t.wait > 1.8))) {
      t.roadHold = site.label + ' blocked';
      return;
    }
  }
  if (edge.pass || t.leaving) return;
  // Reported closures around blind corners must be considered before the turn.
  // Re-evaluate at every tick so a newly free bay can be used from a stop.

  for (const id of ['east', 'west', 'north']) {
    const site = sites[id];
    if (!fleet.rocks.includes(id) || site.edge !== base || t.s >= site.s) continue;
    const via = spurs.find((e) => e.bay === site.alternate);
    // Stay on the shared stretch until the approach to this entrance.
    if (t.s < via.entry - 190 || (edge.bay && edge.entry <= via.entry)) continue;
    if (t.s <= via.entry && free(fleet, via)) {
      t.route[0] = through(via, edge);
      t.nextScan = 0;
      t.detourChanged = true;
    } else {
      t.roadHold =
        t.s > via.entry
          ? site.label + ' blocked ahead'
          : via.bay + ' bay ' + (bayBlocked(fleet, via) ? 'blocked' : 'reserved');
    }
    break;
  }
}

export function southPass() {
  return through(spurs[0], spurs[0].base);
}
