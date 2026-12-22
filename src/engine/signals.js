import { wheelIds } from './catalog.js';
const sin = Math.sin;
export function measure(a, time) {
  const { p, run, issues } = a,
    t = run.truck;
  const secs = time + a.index * 6.7;
  // Deterministic repeatable ripple on the simulated channels.
  const noise = (j = 1) =>
    sin(secs * 2.1 + j) + 0.45 * sin(secs * 4.6 + j * 5) + 0.25 * sin(secs * 11.3 + j);
  const damage = (k) => issues.find((f) => f.type === k)?.damage || 0;
  const heat = damage('heat'),
    pump = damage('pump'),
    bearing = damage('bearing'),
    brakes = damage('brakes');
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
  function closest(key) {
    const scan = scans.find((s) => s.key === key);
    if (!scan) return null;
    const center = Math.floor(scan.rays.length / 2);
    return Math.min(...scan.rays.slice(center - 2, center + 3).map((r) => r.distance)) / 10;
  }
  const values = {
    speed: v * 3.6,
    wheel: (v * 60) / (2 * Math.PI * [0.95, 0.81, 0.76][a.index]),
    accel: t.acc / 10,
    yaw: (-t.yawRate * 180) / Math.PI,
    heading: (450 + (t.pose.a * 180) / Math.PI) % 360,
    steer: (-Math.atan((t.yawRate * 4) / Math.max(1, v)) * 180) / Math.PI,
    distance: a.distance,
    stopDist: v * 0.4 + (v * v) / (2 * 3.1 * Math.max(0.35, 1 - brakes / 200)),
    rpm,
    load,
    coolant: 82 + heat + noise(2) * 0.34,
    oil: 3 + motion * 1.36 - heat * 0.035 + noise(7) * 0.05,
    oilT: 92 + motion * 4 + heat * 0.85 + noise(5) * 0.5,
    exhaust: 235 + load * 2.8 + heat * 1.8 + noise(9),
    fuel: a.fuel,
    flow: 4 + p.power * 0.00093 * load + noise(4) * 0.44,
    battery: 27.4 + noise(7) * 0.08,
    torque: (9550 * (load / 100) * p.power * Math.max(0.5, 1 - heat * 0.013)) / rpm,
    brake: 91 + brakes + Math.max(0, -t.acc) * 0.12 + noise(8),
    brakeP: Math.max(0, -t.acc) * 0.19 + (v === 0 ? 3 : 0),
    vib: 1.85 + bearing + noise(2) * 0.085,
    hub: 54 + bearing * 4 + noise(3),
    suspension: 88 + util * 61 + noise(4),
    payload,
    util: util * 100,
    bed: t.bed * 48,
    hyd: 204 - pump + noise(3) * 1.2,
    hydT: 58 + 12 * t.bed + pump * 0.17 + noise(2),
    lift: t.bed * 1890,
    radar: run.scene.noRadar ? null : 36 + noise(8) * 1.3,
    radarD: run.scene.noRadar ? null : closest('radar'),
    visibility: run.scene.lensDust ? 8.2 : 28.2,
    lidar: closest('front'),
    rear: closest('rear'),
    returns: scans
      .filter((s) => s.key !== 'radar')
      .reduce((n, s) => n + s.rays.filter((r) => r.hit).length, 0),
  };
  wheelIds(p).forEach((k, i) => {
    const lost = issues.find((f) => f.type === 'tire' && f.key === k)?.damage || 0;
    values[k] = p.psi * (1 - lost) + sin(i * 1.8) * 0.8 + noise(i) * 0.21;
    values[k + 'T'] = 43 + motion * 6 + util * 5 + lost * 72 + i * 0.6 + noise(i) * 0.45;
  });
  return values;
}
