import { angle } from '../shared/math.js';

// The virtual IMU derives acceleration and filtered yaw rate from successive poses.
export function updateMotion(truck, previousSpeed, previousHeading, dt) {
  truck.acc = (truck.v - previousSpeed) / dt;
  truck.yawRate = 0.82 * (truck.yawRate || 0) + (0.18 * angle(truck.pose.a - previousHeading)) / dt;
}
