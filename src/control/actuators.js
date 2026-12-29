import { powertrain, steeringRatio, pinionRadius } from './mechanisms.js';
import { clamp } from '../shared/math.js';

// Simulated command interface. Wheel angles are radians and speed is dm/s.
// Percent demands are the actual inputs to drive and brake, including at rest.
export function applyActuators(t, c, dt) {
  const throttle = clamp(c.throttle, 0, 100);
  const brake = clamp(c.brake, 0, 100);
  const forces = powertrain(t, throttle, brake);
  const { drive, braking } = forces;
  const steer = clamp(c.steer, -0.86, 0.86);
  // Motor position feedback and a rate-limited first-order servo.
  const shaftBefore = c.obs?.chassis?.motorAngle ?? t.steer * steeringRatio;
  const shaftTarget = steer * steeringRatio;
  const shaftRate = clamp(
    (shaftTarget - shaftBefore) / 0.1,
    -2.4 * steeringRatio,
    2.4 * steeringRatio,
  );
  const shaftAfter = shaftBefore + shaftRate * dt;
  const rack = shaftAfter * pinionRadius;
  const initial = t.v;
  const change = (shaftRate * dt) / steeringRatio;
  t.steer = shaftAfter / steeringRatio;
  t.v = Math.max(0, initial + (drive - braking) * dt);
  if (t.v < 1e-10) t.v = 0;
  c.actuation = {
    throttle,
    brake,
    ...forces,
    servo: {
      shaftBefore,
      shaftTarget,
      shaftAfter,
      shaftRate,
      rack,
      ratio: steeringRatio,
      pinionRadius,
    },
    change,
    steer: t.steer,
    speed: t.v,
    distance: t.v * dt,
  };
  return c.actuation;
}
