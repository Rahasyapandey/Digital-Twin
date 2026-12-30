import { clamp } from '../shared/math.js';

// Illustrative component sizes, not specifications for any physical machine.
// Lengths in metres. The chassis exposes longitudinal speed in dm/s.
export const designs = [
  { radius: 0.95, tare: 62000, pivot: 2.12, axles: 2 },
  { radius: 0.81, tare: 33000, pivot: 1.97, axles: 3 },
  { radius: 0.76, tare: 24500, pivot: 1.79, axles: 2 },
];
// Equivalent steering servo. Shaft radians per wheel radian, then metres per shaft radian.
export const steeringRatio = 16,
  pinionRadius = 0.023;
export const reduction = 18,
  pulses = 2048,
  maxBed = (48 * Math.PI) / 180;
export const pins = { footX: 0.82, footY: 1.03, hingeX: 3.36, arm: 3.07, z: 1.12 };
export function linkage(kind = 0) {
  const dx = pins.hingeX - pins.footX,
    dy = designs[kind].pivot - pins.footY;
  const lengthAt = (angle) =>
    Math.hypot(dx - pins.arm * Math.cos(angle), dy + pins.arm * Math.sin(angle));
  const rest = lengthAt(0);
  const length = Math.hypot(dx, dy);
  const angleAt = (stroke) =>
    Math.acos(
      clamp((length ** 2 + pins.arm ** 2 - (rest + stroke) ** 2) / (2 * length * pins.arm), -1, 1),
    ) - Math.atan2(dy, dx);
  return {
    rest,
    strokeAt: (b) => lengthAt(b * maxBed) - rest,
    bedAt: (s) => clamp(angleAt(s) / maxBed),
    max: lengthAt(maxBed) - rest,
  };
}
export const lifts = designs.map((_, k) => linkage(k));
// A common traction command drives two ideal geared motors, one per rear wheel.
// The brake valve sets common pressure. Brake demand has priority over drive.
export function powertrain(t, throttle, brake) {
  const k = t.kind ?? 0,
    d = designs[k];
  const mass = d.tare + (t.cargo || 0) * (t.ratedKg || 0);
  const enabled = brake === 0 && !(t.bed > 0);
  const motorNm = enabled ? ((throttle / 100) * mass * 1.9 * d.radius) / (2 * reduction) : 0;
  const tractiveN = (2 * motorNm * reduction) / d.radius;
  const brakeBar = brake * 1.2;
  const brakeNm = ((brakeBar / 120) * mass * 3.1 * d.radius) / (2 * d.axles);
  const brakeN = (brakeNm * 2 * d.axles) / d.radius;
  return {
    mass,
    motorNm,
    tractiveN,
    brakeBar,
    brakeNm,
    brakeN,
    drive: (10 * tractiveN) / mass,
    braking: (10 * brakeN) / mass,
  };
}
// Two single-acting cylinders share the pump. Lowering meters the return
// to tank under gravity. The previous position is the controller feedback.
export const pistonArea = 0.012,
  pumpLitresPerRev = 1.8,
  maxPumpRpm = 2400;
export function applyHoist(t, reference, dt) {
  const link = lifts[t.kind ?? 0],
    before = link.strokeAt(t.bed);
  const permit =
    ['dump', 'plant'].includes(t.target) &&
    t.route.length === 0 &&
    t.v === 0 &&
    t.docked === true &&
    t.bayGranted !== false;
  const target = link.strokeAt(clamp(reference));
  const flowDemand = permit ? ((target - before) * 2 * pistonArea * 60000) / dt : 0;
  const capacity = pumpLitresPerRev * maxPumpRpm;
  const demand = clamp(flowDemand / capacity, -1, 1);
  const rpm = Math.max(0, demand) * maxPumpRpm;
  const flow = rpm * pumpLitresPerRev + Math.min(0, demand) * capacity;
  const stroke = clamp(before + (flow * dt) / (60000 * 2 * pistonArea), 0, link.max);
  t.bed = stroke < 1e-8 ? 0 : link.max - stroke < 1e-8 ? 1 : link.bedAt(stroke);
  t.hoist = { permit, reference, before, target, stroke, rpm, flow, valve: demand * 100 };
}
export const idleHoist = Object.freeze({
  permit: false,
  reference: 0,
  before: 0,
  target: 0,
  stroke: 0,
  rpm: 0,
  flow: 0,
  valve: 0,
});
export function wheelState(speed, odometer, kind) {
  const r = designs[kind].radius;
  const turns = odometer / (20 * Math.PI * r);
  const rpm = (speed * 3) / (Math.PI * r);
  return { rpm, turns, count: Math.floor(turns * pulses), shaft: rpm * reduction };
}
// Independent consistency tests on recorded outputs, including an inhibited drive,
// brake pressure, steering slew, cylinder volume balance and the encoder.
export function verifyHardware(f) {
  const { control: c, after: p, mechanism: h } = f,
    v = c.actuation,
    w = h.wheel,
    b = h.hoist,
    d = designs[h.kind];
  const close = (a, b) => Number.isFinite(a) && Math.abs(a - b) < 1e-6;
  const delta = (b.stroke - b.before) * 2 * pistonArea;
  const expectedFlow = b.permit
    ? clamp(((b.target - b.before) * 2 * pistonArea * 60000) / c.dt, -4320, 4320)
    : 0;
  return {
    steering: close(
      p.steer,
      c.obs.steer + clamp(((c.steer - c.obs.steer) * c.dt) / 0.1, -2.4 * c.dt, 2.4 * c.dt),
    ),
    drive:
      close((v.motorNm * 2 * reduction) / d.radius, v.tractiveN) &&
      close((v.tractiveN * 10) / v.mass, v.drive) &&
      close(v.drive, c.brake || f.bedBefore > 0 ? 0 : c.throttle * 0.19),
    brake:
      close(v.brakeBar, c.brake * 1.2) &&
      close((v.brakeNm * 2 * d.axles) / d.radius, v.brakeN) &&
      close(v.brakeN / v.mass, c.brake * 0.031) &&
      (!v.brakeBar || v.motorNm === 0),
    wheel:
      close((w.rpm * Math.PI * d.radius) / 3, p.speed) &&
      close(w.turns * 2 * Math.PI * d.radius, p.odo / 10) &&
      w.count === Math.floor(w.turns * pulses) &&
      close(w.shaft, w.rpm * reduction),
    pump:
      close(b.rpm * pumpLitresPerRev, Math.max(0, b.flow)) &&
      b.rpm >= 0 &&
      b.rpm <= maxPumpRpm &&
      close(b.valve * 43.2, b.flow) &&
      close(expectedFlow, b.flow),
    lift:
      close(delta, (b.flow * c.dt) / 60000) &&
      close(b.before, lifts[h.kind].strokeAt(f.bedBefore)) &&
      close(b.stroke, lifts[h.kind].strokeAt(p.bed)) &&
      close(b.target, lifts[h.kind].strokeAt(b.reference)) &&
      (!b.permit || (p.speed === 0 && ['dump', 'plant'].includes(f.target))) &&
      (!p.bed || p.speed === 0),
  };
}
