import { enterDumpBay } from '../control/docking.js';
import { newFleet, advance, toggleSite } from './fleet.js';
import { edges, sample } from '../world/route-map.js';

// A separate one-truck run uses the selected profile, never the live truck.
export function startLab(roadAt, p, scenario) {
  const f = newFleet(roadAt, true, p),
    t = f.assets[0].run.truck;
  const sites = {
    open: [],
    rock: ['main'],
    bay: ['main', 'bypass'],
    none: ['main', 'bypass', 'southBay'],
    tour: ['main', 'bypass', 'east', 'north', 'west'],
    dumpBay: [],
    plant: [],
    tip: [],
    load: [],
    bend: [],
  };
  if (!Object.hasOwn(sites, scenario)) throw new Error('Unknown test');
  if (scenario === 'tip' || scenario === 'load' || scenario === 'dumpBay' || scenario === 'plant') {
    const tip = scenario !== 'load',
      edge = edges.find((e) => e.to === (scenario === 'plant' ? 'plant' : tip ? 'dump' : 'load'));
    Object.assign(t, {
      route: [],
      s: 0,
      pose: sample(edge, edge.len),
      state: tip ? 'tip' : 'ready',
      target: edge.to,
      cargo: tip ? 1 : 0,
      docked: scenario === 'tip',
      nextScan: 0,
    });
  }
  if (scenario === 'dumpBay' || scenario === 'plant') {
    f.assets[0].outlet = t.outlet = t.target;
    enterDumpBay(t);
  }
  if (scenario === 'bend') {
    const e = edges[3];
    Object.assign(t, { route: [e], s: 40, pose: sample(e, 40), nextScan: 0 });
  }
  for (const id of sites[scenario]) toggleSite(f, id);
  advance(f);
  return f;
}
