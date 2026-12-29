import { detectObstacles } from './detection.js';
import { sample } from '../world/route-map.js';

export const STOP_RANGE = 206; // dm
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
  const inPath = range !== null && intersectsPath(detections.scans, route, offset);
  const block = frame.quality === 'Lost' || (inPath && range < STOP_RANGE);
  // Store the displayed central readings with the same observation used for control.
  const central = {};
  // Retain the closest unexpected forward ray, or the centre beam for a clear scan.
  const front = detections.scans.find((s) => s.key === 'front');
  let example = {
    key: 'front',
    index: Math.floor(front.rays.length / 2),
    ...front.rays[Math.floor(front.rays.length / 2)],
  };
  let compared = 0,
    candidates = 0;
  for (const scan of detections.scans) {
    const mid = Math.floor(scan.rays.length / 2);
    central[scan.key] = Math.min(...scan.rays.slice(mid - 2, mid + 3).map((r) => r.distance)) / 10;
    if (scan.key !== 'rear') {
      compared += scan.rays.length;
      scan.rays.forEach((r, index) => {
        if (!r.hazard) return;
        candidates++;
        if (!example.hazard || r.ahead < example.ahead) example = { key: scan.key, index, ...r };
      });
    }
  }
  // Keep the exact beam endpoints for replay. Frames between scans share this immutable sample.
  const beams = detections.scans.map((scan) => {
    const points = new Float64Array(scan.rays.length * 3);
    scan.rays.forEach((r, i) => {
      points[i * 3] = r.x;
      points[i * 3 + 1] = r.y;
      points[i * 3 + 2] = r.hazard ? 2 : r.hit ? 1 : 0;
    });
    return { key: scan.key, src: scan.src, points };
  });
  return {
    ...detections,
    quality: frame.quality,
    range,
    block,
    evidence: {
      beams,
      central,
      example,
      compared,
      candidates,
      inPath,
      range,
      quality: frame.quality,
      stopRange: STOP_RANGE,
    },
  };
}
