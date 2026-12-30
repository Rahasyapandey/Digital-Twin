import { plan } from './shortest-path.js';
import { edges, spurs } from '../world/route-map.js';
import { gpsFix } from '../sensors/gps.js';

export const bayEdges = Object.fromEntries(spurs.map((e) => [e.bay.toLowerCase(), e]));
export const destinations = Object.fromEntries([
  ...['load', 'dump', 'plant', 'start'].map((id) => {
    const point = edges.find((e) => e.to === id).pts.at(-1);
    return [id, gpsFix(point)];
  }),
  ...Object.entries(bayEdges).map(([id, edge]) => [id, gpsFix(edge.stand)]),
]);

// Keep progress on the current one-way road. A missed entrance requires
// another lap. A parking goal ends at the stand, before the return ramp.
export function retarget(t, target) {
  if (!Object.hasOwn(destinations, target)) throw new Error('Unknown destination');
  const edge = t.route[0];
  if (!edge) throw new Error('Wait for station service to finish');
  const closed = t.diverted ? 'main' : 'none';
  const bay = bayEdges[target];
  let late = false;
  if (bay) {
    late =
      (edge === bay.base && t.s > bay.entry) || (bay.base.to === 'split' && edge.from === 'split');
    t.route = edge === bay.base && !late ? [bay] : [edge, ...plan(edge.to, bay.from, closed), bay];
  } else {
    late = edge.to === target && t.target !== target && edge.len - t.s < (t.v * t.v) / 40;
    const tail = late
      ? [...plan(edge.to, edge.from, closed), edge.base || edge]
      : plan(edge.to, target, closed);
    if (edge.to !== target && !tail.length) throw new Error('No open route');
    t.route = [edge, ...tail];
  }
  t.target = target;
  t.direct = true;
  t.nextScan = 0;
  return late;
}

export function routeDistance(t) {
  if (!t.route.length || t.parked) return 0;
  let distance = -t.s;
  for (const e of t.route) {
    if (e.bay && !t.leaving) return Math.max(0, distance + e.stop);
    if (e.returnEdge?.bay) return Math.max(0, distance + e.join + e.returnEdge.stop - e.exit);
    distance += e.len;
  }
  return Math.max(0, distance);
}

export function routeMetres(t) {
  return routeDistance(t) / 10;
}
