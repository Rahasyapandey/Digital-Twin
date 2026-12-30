import { destinations } from '../planning/destination.js';
import { wheelIds } from './catalog.js';
const sin = Math.sin;
export function measure(a, time) {
  const { p, run } = a,
    t = run.truck;
  const secs = time + a.index * 6.7;
  // Deterministic repeatable ripple on the simulated channels.
  const noise = (j = 1) =>
    sin(secs * 2.1 + j) + 0.45 * sin(secs * 4.6 + j * 5) + 0.25 * sin(secs * 11.3 + j);
  const v = t.v / 10,
    motion = v / 5.2,
    payload = t.cargo * p.cap * p.fill,
    util = payload / p.cap;
  const load = Math.min(
    99,
    14 + motion * 43 + util * motion * 26 + Math.max(0, t.acc) * 0.6 + noise() * 1.2,
  );
  const rpm = 740 + motion * 850 + load * 2 + noise(3) * 19;
  const scans = t.scans;
  const c = t.control;
  const central = c.obs.evidence.central;
  const goal = a.pending || (a.request && t.route[0]?.bay?.toLowerCase()) || t.target;
  const values = {
    gpsLat: c.obs.gps.lat,
    gpsLon: c.obs.gps.lon,
    goalLat: (t.parkFix || destinations[goal]).lat,
    goalLon: (t.parkFix || destinations[goal]).lon,
    speedRef: c.target * 0.36,
    steerRef: (c.steer * 180) / Math.PI,
    throttle: c.throttle,
    brakeCmd: c.brake,
    bearing: c.bearing,
    error: c.error,
    track: t.crossTrack || 0,
    gap: Number.isFinite(c.obs.gap) ? c.obs.gap / 10 : null,
    remaining: c.remaining / 10,
    blocked: Number(c.obs.obstacle),
    imu: c.obs.heading,
    encoder: c.obs.speed * 0.36,
    speed: v * 3.6,
    wheel: (v * 60) / (2 * Math.PI * [0.95, 0.81, 0.76][a.p.kind]),
    accel: t.acc / 10,
    yaw: (t.yawRate * 180) / Math.PI,
    heading: (450 + (t.pose.a * 180) / Math.PI) % 360,
    steer: (t.steer * 180) / Math.PI,
    distance: a.distance,
    stopDist: v * 0.4 + (v * v) / (2 * 3.1),
    rpm,
    load,
    coolant: 82 + noise(2) * 0.34,
    oil: 3 + motion * 1.36 + noise(7) * 0.05,
    oilT: 92 + motion * 4 + noise(5) * 0.5,
    exhaust: 235 + load * 2.8 + noise(9),
    fuel: a.fuel,
    flow: 4 + p.power * 0.00093 * load + noise(4) * 0.44,
    battery: 27.4 + noise(7) * 0.08,
    torque: (9550 * (load / 100) * p.power) / rpm,
    brake: 91 + Math.max(0, -t.acc) * 0.12 + noise(8),
    brakeP: c.actuation.brakeBar,
    vib: 1.85 + noise(2) * 0.085,
    hub: 54 + noise(3),
    suspension: 88 + util * 61 + noise(4),
    payload,
    util: util * 100,
    bed: t.bed * 48,
    hyd: t.hoist?.flow > 0 ? 110 + 94 * t.cargo : t.bed > 0 ? 80 + 78 * t.cargo : 0,
    hydT: 58 + 12 * t.bed + noise(2),
    lift: (t.hoist?.stroke || 0) * 1000,
    radar: 36 + noise(8) * 1.3,
    radarD: central.radar,
    visibility: t.quality === 'Dust' ? 8.2 : 28.2,
    lidar: central.front,
    rear: central.rear,
    returns: scans
      .filter((s) => s.key !== 'radar')
      .reduce((n, s) => n + s.rays.filter((r) => r.hit).length, 0),
  };
  wheelIds(p).forEach((k, i) => {
    values[k] = p.psi + sin(i * 1.8) * 0.8 + noise(i) * 0.21;
    values[k + 'T'] = 43 + motion * 6 + util * 5 + i * 0.6 + noise(i) * 0.45;
  });
  return values;
}
