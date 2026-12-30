import { designs, steeringRatio } from '../control/mechanisms.js';

// Ideal sensors for the no-slip truck. The encoder supplies angular rate.
// Whole pulse counts are logged separately and never differentiated at low speed.
export function readChassis(t) {
  const radius = designs[t.kind ?? 0].radius;
  const wheelRate = t.v / (10 * radius);
  const motorAngle = (t.steer || 0) * steeringRatio;
  return { radius, wheelRate, motorAngle, yaw: t.pose.a };
}
