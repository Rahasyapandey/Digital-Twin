import { detectObstacles } from './detection.js';
import { sample } from '../world/route-map.js';

// Look 24.5 m down the selected route in 0.5 m increments. Only the two
// forward devices can block forward travel. A rear hit is still displayed.
function intersectsPath(scans, route, offset) {
  const returns = scans
    .filter((scan) => scan.key !== 'rear')
    .flatMap((scan) => scan.rays.filter((ray) => ray.hazard));
  let budget = 245;
  for (const edge of route) {
    const start = edge === route[0] ? offset : 0;
    for (let s = start; s <= edge.len && budget >= 0; s += 5, budget -= 5) {
      const point = sample(edge, s);
      if (returns.some((ray) => Math.hypot(point.x - ray.x, point.y - ray.y) < 18)) return true;
    }
    if (budget <= 0) break;
  }
  return false;
}

/**
 * One sensor frame in, one perception result out.
 * Ranges are decimetres or null. Inspect quality to distinguish loss from clear space.
 * block is the controller's hold signal. The planner owns route selection.
 */
export function perceive(frame, roadAt, route, offset) {
  const detections = detectObstacles(frame, roadAt);
  const nearest = Math.min(detections.front ?? Infinity, detections.radar ?? Infinity);
  const range = Number.isFinite(nearest) ? nearest : null;
  const block =
    frame.quality === 'Lost' ||
    (range !== null && range < 206 && intersectsPath(detections.scans, route, offset));
  return { ...detections, quality: frame.quality, range, block };
}
