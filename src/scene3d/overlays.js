import {
  amber,
  teal,
  rod,
  identity,
  place,
  chunk,
  iron,
  ring,
  coral,
  blue,
  quad,
  add,
} from './geometry.js';
import { sample } from '../world/route-map.js';

export function drawRoute(truck, scene, showRoute) {
  // Centreline and obstruction paths share their samples with the planner.
  if (showRoute) {
    for (const e of truck.route) {
      const first = e === truck.route[0] ? truck.s : 0;
      const col = truck.target === 'dump' ? amber : teal;
      for (let s = first + 8; s < e.len; s += 8) {
        const a = sample(e, s - 8),
          b = sample(e, s);
        rod(identity, [a.x, a.y, 0.7], [b.x, b.y, 0.7], 0.62, col, 4, 4);
      }
      for (let s = 44; s < e.len; s += 78) {
        if (s < first) continue;
        const a = sample(e, s),
          f = place(a.x, a.y, 1, a.a);
        for (const side of [-1, 1]) rod(f, [-5, side * 4, 0], [1, 0, 0], 1, col, 4, 4);
      }
    }
  }
  if (scene.rock) {
    const [x, y] = scene.rock;
    chunk(identity, x, y, 0, 15, 20, [0.57, 0.39, 0.28], 10);
    chunk(identity, x + 8, y - 5, 0, 7, 10, iron, 6);
    ring(identity, x, y, 0.8, 18, scene.rock[1] === 574 ? coral : amber);
  }
}
export function drawRays(truck, showScan) {
  if (!showScan) return;
  for (const scan of truck.scans) {
    const front = scan.key === 'front',
      rad = scan.key === 'radar';
    const col = front ? teal : rad ? amber : blue,
      z = front ? 16 : rad ? 9 : 11;
    const src = [scan.src.x, scan.src.y, z];
    scan.rays.forEach((r, i) => {
      if (i % (rad ? 4 : 5) !== 0 && !r.hazard) return;
      const c = r.hazard ? coral : col,
        dest = [r.x, r.y, z];
      const offset = [0, 0, r.hazard ? 0.62 : 0.29];
      quad(src, add(src, offset), add(dest, offset), dest, c, 5);
      const offset2 = [-(r.y - src[1]) * 0.002, (r.x - src[0]) * 0.002, 0];
      quad(src, add(src, offset2), add(dest, offset2), dest, c, 5);
    });
  }
}
