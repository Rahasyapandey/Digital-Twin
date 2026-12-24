import { castRay } from '../sensors/range.js';

// Predict the wall return from the map alone. A much earlier return inside
// the truck corridor is a candidate obstacle. This function never sees scene.rock.
export function detectObstacles(frame, roadAt) {
  const nearest = { front: null, rear: null, radar: null };
  const scans = frame.scans.map(({ key, src, limit, rays }) => {
    const detected = rays.map(({ heading, bearing, distance, hit }) => {
      const ahead = distance * Math.cos(bearing);
      const side = distance * Math.sin(bearing);
      const expected = castRay(roadAt, src, heading, limit).distance;
      const hazard = hit && Math.abs(side) < 17 && distance < expected - 5;
      if (hazard && (nearest[key] === null || ahead < nearest[key])) nearest[key] = ahead;
      return {
        distance,
        expected,
        x: src.x + distance * Math.cos(heading),
        y: src.y + distance * Math.sin(heading),
        ahead,
        side,
        hit,
        hazard,
      };
    });
    return { key, src, rays: detected };
  });
  return { ...nearest, scans };
}
