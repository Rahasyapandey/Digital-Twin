import { stops } from '../world/route-map.js';
import { ahead } from '../control/guidance.js';
import {
  steeringRatio,
  pinionRadius,
  designs,
  idleHoist,
  wheelState,
  verifyHardware,
} from '../control/mechanisms.js';
import { angle, clamp } from '../shared/math.js';
import { gpsFix } from '../sensors/gps.js';
import { branches } from '../planning/junction.js';
import { STOP_RANGE } from '../perception/perceive.js';

const deg = 180 / Math.PI;
const near = (x, y, eps = 1e-6) =>
  Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) <= eps;
export const maxFrames = 600;

// Reconstruct the expected result from the preceding sample and the commands.
// These are consistency checks of the model, not hardware acceptance limits.
export function validateFrame(f, previous) {
  const { control: c, after: p, path } = f,
    o = c.obs,
    v = c.actuation,
    scan = o.evidence;
  const sample = scan.example;
  const gps = gpsFix({ x: o.x, y: o.y });
  const input =
    [o.x, o.y, o.heading, o.speed, o.steer, scan.central.front, scan.central.radar].every(
      Number.isFinite,
    ) &&
    near(gps.lat, o.gps.lat, 1e-9) &&
    near(gps.lon, o.gps.lon, 1e-9) &&
    f.scanAge >= -1e-6 &&
    f.scanAge <= 0.05001 &&
    o.speed >= 0 &&
    near(o.chassis.wheelRate * designs[f.mechanism.kind].radius * 10, o.speed) &&
    near(o.chassis.motorAngle / steeringRatio, o.steer) &&
    near(o.yaw, o.chassis.yaw) &&
    near(o.heading, (450 + o.yaw * deg) % 360);
  const perception =
    sample.hazard ===
      (sample.hit && Math.abs(sample.side) < 17 && sample.distance < sample.expected - 5) &&
    scan.compared > 0 &&
    scan.candidates <= scan.compared &&
    scan.candidates > 0 === sample.hazard &&
    o.obstacle ===
      (scan.quality === 'Lost' || (scan.inPath && scan.range !== null && scan.range < STOP_RANGE));
  const next = path.findIndex((e) => e.from === 'A' && e.to === 'B');
  const allowed = branches.filter((e) => !(e.name === 'main' ? f.known : f.closed));
  const winner = allowed.sort((a, b) => a.len - b.len)[0];
  const route =
    path.every((e, i) => !i || e.from === path[i - 1].to) &&
    path.every(
      (e) =>
        !e.pass ||
        (e.via?.bay === e.pass &&
          e.via?.base === e.base &&
          !f.rocks.includes(e.pass.toLowerCase() + 'Bay') &&
          e.entry < e.stop &&
          e.stop < e.join),
    ) &&
    (next <= 0 || path[next].base || (winner ? winner === path[next] : next > 1 || o.noRoute)) &&
    (!o.noRoute || c.target === 0);
  const dx = c.goal.x - o.x,
    dy = c.goal.y - o.y;
  const err = c.holding ? 0 : angle(Math.atan2(dy, dx) - o.yaw);
  const desired = c.holding
    ? 0
    : clamp(Math.atan2(2 * c.axle * Math.sin(err), Math.hypot(dx, dy)), -0.86, 0.86);
  const speed = c.holding || o.obstacle || o.noRoute ? 0 : Math.min(...Object.values(c.limits));
  const routeCeiling = Math.min(
    f.truckMax,
    f.speedCap === null ? Infinity : f.speedCap / 0.36,
    path[0]?.name === 'bypass' ? 32 : 52,
  );
  const preview = c.holding ? 0 : 32 + o.speed * 0.14;
  const point = c.holding ? o : path.length ? ahead({ s: f.progress, route: path }, preview) : null;
  const docking = c.dock;
  const mark = stops[f.target] || stops.dump;
  const expectedDistance = docking
    ? Math.max(0, c.gear === 'R' ? o.y - 32 * Math.sin(o.yaw) - (mark.y - 32) : mark.y + 50 - o.y)
    : 0;
  const control = docking
    ? ['dump', 'plant'].includes(f.target) &&
      near(docking.lateral, o.x - mark.x) &&
      !path.length &&
      near(c.steer, 0) &&
      c.gear === { approach: 'D', select: 'N', reverse: 'R' }[docking.phase] &&
      near(docking.referenceGap, o.y - 32 * Math.sin(o.yaw) - (mark.y - 38)) &&
      near(docking.rear, scan.central.rear * 10) &&
      near(c.remaining, expectedDistance) &&
      near(
        c.target,
        docking.blocked || c.gear === 'N' || expectedDistance <= 0.03
          ? 0
          : Math.min(c.gear === 'R' ? 14 : 18, routeCeiling, Math.sqrt(32 * expectedDistance)),
      ) &&
      near(c.effort, clamp((c.target - o.speed) / c.dt, -31, 19)) &&
      (!c.target ||
        (docking.granted &&
          docking.aligned &&
          (!o.obstacle || c.gear === 'R') &&
          (c.gear !== 'R' || docking.rear >= 16)))
    : !!point &&
      near(point.x, c.goal.x) &&
      near(point.y, c.goal.y) &&
      near(c.preview, preview) &&
      near(dx, c.dx) &&
      near(dy, c.dy) &&
      near(c.lookahead, Math.hypot(dx, dy)) &&
      near(c.rawSteer, c.holding ? 0 : Math.atan2(76 * Math.sin(err), Math.hypot(dx, dy))) &&
      near(angle(((c.bearing - o.heading) * Math.PI) / 180 - err), 0) &&
      (c.holding || near(c.limits.Route, routeCeiling)) &&
      near(err * deg, c.error) &&
      near(desired, c.steer) &&
      near(speed, c.target) &&
      near(c.effort, clamp((speed - o.speed) / c.dt, -31, 19)) &&
      c.turn === (Math.abs(desired) < 0.035 ? 'Straight' : desired < 0 ? 'Left' : 'Right');
  const expectedSteer =
    o.steer + clamp(((c.steer - o.steer) * c.dt) / 0.1, -2.4 * c.dt, 2.4 * c.dt);
  const demand = c.throttle * 0.19 - c.brake * 0.31;
  const expectedSpeed = Math.max(0, o.speed + demand * c.dt);
  const actuator =
    Object.values(verifyHardware(f)).every(Boolean) &&
    [c.throttle, c.brake].every((k) => k >= 0 && k <= 100) &&
    c.throttle * c.brake === 0 &&
    near(c.throttle, v.throttle) &&
    near(c.brake, v.brake) &&
    near(v.servo.shaftBefore, o.steer * steeringRatio) &&
    near(v.servo.shaftTarget, c.steer * steeringRatio) &&
    near(v.servo.shaftAfter, expectedSteer * steeringRatio) &&
    near(v.servo.rack, expectedSteer * steeringRatio * pinionRadius) &&
    near(v.servo.shaftRate * c.dt, (expectedSteer - o.steer) * steeringRatio) &&
    near(v.steer, expectedSteer) &&
    near(v.speed, expectedSpeed) &&
    (c.target === 0 && o.speed === 0 ? near(c.brake, 100) : near(demand, c.effort));
  const ds = expectedSpeed * c.dt * (c.gear === 'R' ? -1 : 1),
    yaw = (ds * Math.tan(expectedSteer)) / c.axle;
  // A final sub-millimetre crossing latches zero speed after pose integration.
  const stopLatch = f.stopLatch && c.remaining <= ds * 1.5 + 0.003 && p.speed === 0;
  const motion =
    near(c.deltaYaw ?? 0, yaw) &&
    near(p.steer, expectedSteer) &&
    (near(p.speed, expectedSpeed) || stopLatch) &&
    near(p.x, o.x + ds * Math.cos(o.yaw + yaw / 2)) &&
    near(p.y, o.y + ds * Math.sin(o.yaw + yaw / 2)) &&
    near(angle(p.a - o.yaw), yaw);
  const prev = previous?.after;
  const feedback = !prev
    ? null
    : f.tick === previous.tick + 1 &&
      near(o.speed, prev.speed) &&
      near(o.steer, prev.steer) &&
      near(o.x, prev.x) &&
      near(o.y, prev.y) &&
      near(angle(o.yaw - prev.a), 0) &&
      near(prev.bed, f.bedBefore) &&
      near(prev.cargo, f.cargoBefore) &&
      near(prev.odo + c.actuation.distance, p.odo) &&
      near(prev.roll + ds, p.roll);
  return { input, perception, route: !!route, control, actuator, motion, feedback };
}

export function capture(a, fleet) {
  const t = a.run.truck,
    c = t.control;
  const f = {
    tick: fleet.ticks,
    scanTick: fleet.ticks - Math.round((t.t - c.obs.evidence.at) / c.dt),
    time: fleet.time,
    truck: a.p.id,
    control: c,
    ...t.before,
    scanAge: t.t - c.obs.evidence.at,
    rock: fleet.rock,
    rocks: fleet.rocks,
    hold: t.roadHold,
    pass: t.route.find((e) => e.pass)?.pass || t.before.path.find((e) => e.pass)?.pass || '',
    detourChanged: t.detourChanged,
    closed: !!t.bypassClosed,
    assignment: a.mission || a.pending || (a.request ? 'next free bay' : ''),
    leader: t.leader,
    staged: !!t.staged,
    depotHold: !!t.depotHold,
    dispatchHeld: fleet.dispatchHeld,
    headway: fleet.headway,
    zone: t.zone,
    yieldTo: t.yieldTo,
    slot: t.staged ? a.slot : null,
    trips: a.trips,

    speedCap: a.speedCap,
    truckMax: a.p.max,
    mechanism: {
      kind: a.p.kind,
      capacity: a.p.cap * a.p.fill,
      rated: a.p.cap,
      hoist: t.hoist || idleHoist,
      wheel: wheelState(t.v, t.odo, a.p.kind),
      beforeWheel: wheelState(c.obs.speed, t.odo - c.actuation.distance, a.p.kind),
    },
    after: {
      ...t.pose,
      odo: t.odo,
      roll: t.roll,
      gear: c.gear,
      docked: !!t.docked,
      pumpTurns: t.pumpTurns,
      bed: t.bed,
      cargo: t.cargo,
      yawRate: t.yawRate,
      speed: t.v,
      steer: t.steer,
      offset: t.crossTrack || 0,
      acc: t.acc,
    },
    state: t.state,
    targetAfter: t.target,
    stopLatch: t.v === 0 && c.actuation.speed > 0 && (!t.route.length || t.parked),
    rerouted: t.detourChanged || (t.state === 'replan' && c.obs.obstacle && t.diverted),
    unavailable: t.noRoute,
    planned: t.route.find((e) => e.from === 'A')?.pass || t.route.find((e) => e.from === 'A')?.name,
  };
  const records = a.frames;
  f.checks = validateFrame(f, records.at(-1));
  f.ok = !Object.values(f.checks).includes(false);
  f.travel = c.actuation.distance / 10;
  records.push(f);
  if (records.length > maxFrames) records.shift();
  return f;
}
export function frameCsv(frames) {
  const lines = frames.map((f) => {
    const c = f.control,
      o = c.obs,
      p = f.after,
      r = o.evidence,
      v = c.actuation;
    return {
      tick: f.tick,
      time_s: f.time,
      sensor_tick: f.scanTick,
      local_path_stop: c.localPath.stop,
      motion_target_kmh: c.motionPlan.target * 0.36,
      truck: f.truck,
      gear: c.gear,
      signed_speed_kmh: p.speed * 0.36 * (c.gear === 'R' ? -1 : 1),
      dock_phase: c.dock?.phase ?? '',
      rear_clearance_m: c.dock ? c.dock.rear / 10 : '',
      bay_gap_m: c.dock ? c.dock.referenceGap / 10 : '',
      dock_interlock: c.dock?.blocked ?? '',
      docked: p.docked,
      assignment: f.assignment,
      target: f.target,
      workshop_queue: f.staged,
      dispatch_held: f.dispatchHeld,
      earliest_release_s: f.slot ?? '',
      headway_s: f.headway,
      service_zone: f.zone,
      yielding_to: f.yieldTo,
      completed_cycles: f.trips,

      speed_cap_kmh: f.speedCap ?? '',
      path: f.path
        .map((e) => (e.pass ? e.pass + ' bay detour' : e.bay || e.name || e.from + '-' + e.to))
        .join(' / '),
      rock_sites: f.rocks.join('|'),
      bay_pass: f.pass,
      main_rock: f.rock,
      main_excluded: f.known,
      bypass_closed: f.closed,
      no_route: o.noRoute,
      replan: f.rerouted,
      branch_after: f.unavailable ? 'unavailable' : f.planned || '',
      scan_age_ms: 1000 * f.scanAge,
      lat: o.gps.lat,
      lon: o.gps.lon,
      x_m: o.x / 10,
      y_m: o.y / 10,
      imu_deg: o.heading,
      encoder_kmh: o.speed * 0.36,
      front_m: r.central.front,
      radar_m: r.central.radar,
      ray_sensor: r.example.key,
      ray_index: r.example.index,
      ray_m: r.example.distance / 10,
      wall_reference_m: r.example.expected / 10,
      forward_rays: r.compared,
      candidates: r.candidates,
      in_path: r.inPath,
      nearest_candidate_m: r.range === null ? '' : r.range / 10,
      blocked: o.obstacle,
      leader: f.leader,
      gap_m: o.gap / 10,
      remaining_m: c.remaining / 10,
      waypoint_x_m: c.goal.x / 10,
      waypoint_y_m: c.goal.y / 10,
      encoder_rad_s: o.chassis.wheelRate,
      preview_m: c.preview / 10,
      delta_east_m: c.dx / 10,
      delta_south_m: c.dy / 10,
      chord_m: c.lookahead / 10,
      bearing_deg: c.bearing,
      raw_steer_deg: c.rawSteer * deg,
      servo_in_rad: v.servo.shaftBefore,
      servo_target_rad: v.servo.shaftTarget,
      servo_out_rad: v.servo.shaftAfter,
      servo_rpm: (v.servo.shaftRate * 30) / Math.PI,
      rack_mm: v.servo.rack * 1000,
      yaw_step_deg: (c.deltaYaw ?? 0) * deg,
      error_deg: c.error,
      ...Object.fromEntries(
        Object.entries(c.limits).map(([k, n]) => ['limit_' + k + '_kmh', n * 0.36]),
      ),
      limiting: c.limiting,
      action: c.action,
      turn: c.turn,
      reason: c.reason,
      target_kmh: c.target * 0.36,
      steer_cmd_deg: c.steer * deg,
      throttle_pct: c.throttle,
      brake_pct: c.brake,
      drive_mps2: v.drive / 10,
      brake_mps2: v.braking / 10,
      steer_was_deg: o.steer * deg,
      wheel_deg: p.steer * deg,
      speed_kmh: p.speed * 0.36,
      mass_kg: v.mass,
      motor_torque_each_nm: v.motorNm,
      shaft_rpm: f.mechanism.wheel.shaft,
      shaft_signed_rpm: f.mechanism.wheel.shaft * (c.gear === 'R' ? -1 : 1),
      motor_output_each_kw: (v.motorNm * f.mechanism.wheel.shaft * Math.PI) / 30000,
      engine_turns: f.engineTurns,
      tractive_n: v.tractiveN,
      brake_bar: v.brakeBar,
      brake_nm_per_wheel: v.brakeNm,
      wheel_rpm: f.mechanism.wheel.rpm,
      encoder_count: f.mechanism.wheel.count,
      steer_step_deg: v.change * deg,
      pump_rpm: f.mechanism.hoist.rpm,
      valve_pct: f.mechanism.hoist.valve,
      oil_lpm: f.mechanism.hoist.flow,
      cylinder_mm: f.mechanism.hoist.stroke * 1000,
      bed_request_deg: f.mechanism.hoist.reference * 48,
      bed_deg: p.bed * 48,
      load_pct: p.cargo * 100,
      new_heading_deg: (p.a * deg + 450) % 360,
      new_x_m: p.x / 10,
      new_y_m: p.y / 10,
      distance_step_m: f.travel,
      stop_latch: f.stopLatch,
      ...Object.fromEntries(
        Object.entries(f.checks).map(([k, b]) => [
          'check_' + k,
          b === null ? 'initial' : b ? 'pass' : 'review',
        ]),
      ),
    };
  });
  if (!lines.length) return '';
  const cell = (x) =>
    typeof x === 'number'
      ? Number.isFinite(x)
        ? Number(x.toFixed(9))
        : ''
      : /[",\n]/.test(x)
        ? '"' + String(x).replaceAll('"', '""') + '"'
        : x;
  return [
    Object.keys(lines[0]).join(','),
    ...lines.map((l) => Object.values(l).map(cell).join(',')),
  ].join('\n');
}
