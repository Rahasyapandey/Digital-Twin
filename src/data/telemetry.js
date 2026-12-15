import { height } from '../world/route-map.js';
import { PI } from '../shared/math.js';

const header =
  'time_s,scenario,target,state,x_m,y_m,speed_mps,accel_mps2,yaw_rate_deg_s,front_lidar_m,rear_lidar_m,radar_m,quality,decision,load_pct,bed_angle_deg,rerouted,rock_x_m,rock_y_m';

// Convert positions and ranges from decimetres to metres at the CSV boundary.
export function telemetryRow(t, scene) {
  const num = (v) => (Number.isFinite(v) ? v.toFixed(2) : '');
  return [
    num(t.t),
    t.mode,
    t.target,
    t.state,
    num(t.pose.x / 10),
    num((height - t.pose.y) / 10),
    num(t.v / 10),
    num(t.acc / 10),
    num((-t.yawRate * 180) / PI),
    num(t.front === null ? NaN : t.front / 10),
    num(t.rear === null ? NaN : t.rear / 10),
    num(t.radar === null ? NaN : t.radar / 10),
    t.quality,
    t.block ? 'HOLD' : 'CLEAR',
    Math.round(t.cargo * 100),
    num(t.bed * 48),
    t.diverted ? 1 : 0,
    num(scene.rock ? scene.rock[0] / 10 : NaN),
    num(scene.rock ? (height - scene.rock[1]) / 10 : NaN),
  ].join(',');
}
export function toCsv(rows) {
  return [header, ...rows].join('\n');
}
