import { southPass } from './detours.js';
import { plan } from './shortest-path.js';
import { edges } from '../world/route-map.js';

// A and B are the only pair of nodes connected by two directed roads.
export const branches = edges.filter((e) => e.from === 'A' && e.to === 'B');
export function chooseBranch(mainClosed = false, bypassClosed = false) {
  const excluded = new Set();
  if (mainClosed) excluded.add('main');
  if (bypassClosed) excluded.add('bypass');
  return plan('A', 'B', excluded)[0] || null;
}

export function applyJunction(t) {
  // Do not jump across a wall after entering a branch. A named South bay
  // has a dedicated entrance on the main road and cannot use the bypass.
  const i = t.route.findIndex((e) => e.from === 'A' && e.to === 'B');
  t.noRoute = !!t.roadHold;
  if (i <= 0 || t.route[i].base) return;
  const choice = chooseBranch(t.mainSeen, t.bypassClosed);
  if (!choice && i === 1 && t.southAvailable && t.mainSeen) {
    t.route[i] = southPass();
    t.diverted = false;
    t.nextScan = 0;
    t.detourChanged = true;
    return;
  }
  if (!choice) {
    // Keep the approach for localization. An empty route means station
    // service elsewhere in the simulator and must never represent failure.
    t.noRoute ||= t.route[0].to === 'A';
    return;
  }
  if (choice !== t.route[i]) {
    t.route[i] = choice;
    t.nextScan = 0;
  }
  if (i === 1) t.diverted = choice.name === 'bypass';
}
