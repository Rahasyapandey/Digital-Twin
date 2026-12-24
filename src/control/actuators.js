import { clamp } from '../shared/math.js';

// Simulated command interface. Wheel angles are radians and speed is dm/s.
// Percent demands are the actual inputs to drive and brake, including at rest.
export function applyActuators(t, c, dt) {
  const throttle = clamp(c.throttle, 0, 100);
  const brake = clamp(c.brake, 0, 100);
  const drive = brake > 0 ? 0 : (19 * throttle) / 100;
  const braking = (31 * brake) / 100;
  const steer = clamp(c.steer, -0.86, 0.86);
  const change = clamp(((steer - t.steer) * dt) / 0.1, -2.4 * dt, 2.4 * dt);
  const initial = t.v;
  t.steer += change;
  t.v = Math.max(0, initial + (drive - braking) * dt);
  if (t.v < 1e-10) t.v = 0;
  c.actuation = {
    throttle,
    brake,
    drive,
    braking,
    change,
    steer: t.steer,
    speed: t.v,
    distance: t.v * dt,
  };
  return c.actuation;
}
