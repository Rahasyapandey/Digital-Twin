// World lengths are in decimetres. Every angle is relative to the truck.
const devices = [
  { key: 'front', offset: 32, yaw: 0, halfFov: 65, steps: 96, maxRange: 282 },
  { key: 'rear', offset: -32, yaw: Math.PI, halfFov: 57, steps: 48, maxRange: 140 },
  { key: 'radar', offset: 32, yaw: 0, halfFov: 21, steps: 28, maxRange: 300 },
];

// Stop at the first wall or rock. An empty return is distinct from an offline sensor.
export function castRay(roadAt, origin, heading, limit, rock = null) {
  const dx = Math.cos(heading),
    dy = Math.sin(heading);
  let rockDistance = Infinity;
  if (rock) {
    const x = rock[0] - origin.x,
      y = rock[1] - origin.y;
    const across = x * dy - y * dx,
      along = x * dx + y * dy;
    const radius = 14;
    if (Math.abs(across) < radius && along > 0)
      rockDistance = Math.max(0, along - Math.sqrt(radius * radius - across * across));
  }
  for (let d = 1; d < limit; d += 2) {
    if (d >= rockDistance) return { distance: rockDistance, hit: true };
    if (!roadAt(origin.x + d * dx, origin.y + d * dy)) return { distance: d, hit: true };
  }
  return { distance: limit, hit: false };
}

// Only this sensor stage receives the simulated rock coordinates.
export function readSensors({ pose, t }, scene, roadAt) {
  if (scene.fault && t >= 1.4) return { time: t, quality: 'Lost', scans: [] };
  const dust = scene.lensDust || (scene.dust && pose.y > 488 && pose.x < 720);
  const scans = devices
    .filter((d) => d.key !== 'radar' || !scene.noRadar)
    .map(({ key, offset, yaw, halfFov, steps, maxRange }) => {
      const src = { x: pose.x + offset * Math.cos(pose.a), y: pose.y + offset * Math.sin(pose.a) };
      const limit = dust && key === 'front' ? 82 : maxRange;
      const rays = [];
      for (let i = 0; i <= steps; i++) {
        const bearing = (halfFov * ((2 * i) / steps - 1) * Math.PI) / 180;
        const heading = pose.a + yaw + bearing;
        const { distance, hit } = castRay(roadAt, src, heading, limit, scene.rock);
        rays.push({ heading, bearing, distance, hit });
      }
      return { key, src, limit, rays };
    });
  return { time: t, quality: dust ? 'Dust' : 'Good', scans };
}
