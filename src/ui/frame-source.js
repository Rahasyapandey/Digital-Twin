import { verifyHardware } from '../control/mechanisms.js';
// The build injects the same readable source files that esbuild compiles.
const sources = typeof __CONTROL_SOURCES__ === 'undefined' ? {} : __CONTROL_SOURCES__;
const slices = {
  planMotion: [
    ['control/guidance', 'export function planMotion', 'export function vehicleControl'],
    ['control/guidance', 'export function command', '// Integrate the commands'],
  ],
  vcu: [
    ['control/guidance', 'export function vehicleControl', 'export function command'],
    ['control/actuators', 'export function applyActuators'],
  ],
  hoist: [
    ['control/mechanisms', 'export function applyHoist', 'export const idleHoist'],
    ['control/mechanisms', 'export function linkage', 'export const lifts'],
    ['control/stations', 'export function park'],
  ],
  dock: [
    ['control/docking', 'export const apron'],
    ['control/guidance', 'export function move'],
  ],
  input: [
    ['sensors/chassis', 'export function readChassis'],
    ['sensors/gps', 'const origin'],
    ['simulation/workflow', 'function scan()', 'function toggleObstacle'],
    ['control/guidance', 'export function observe', 'export function ahead'],
    ['sensors/range', 'export function readSensors'],
    ['engine/signals', 'export function measure'],
  ],
  perception: [
    ['perception/detection', 'export function detectObstacles'],
    ['perception/perceive', 'export function perceive', '// Store the displayed'],
  ],
  route: [
    ['control/guidance', 'export function planLocalPath', 'export function planMotion'],
    ['engine/schedule', 'export function schedule', '// Separating-axis'],
    ['planning/junction', 'export function chooseBranch'],
    ['planning/detours', 'export function setDetour'],
    ['planning/shortest-path', 'function plan', 'export { plan'],
    ['control/drive', 'if (obs.noRoute)', 'if (pullIn && t.s'],
  ],
  control: [
    ['control/guidance', 'export function ahead', 'export function command'],
    ['control/drive', 'const obs = observe', 'if (t.parked)'],
    ['control/guidance', 'export function command', '// Integrate the commands'],
  ],
  actuator: [
    ['control/actuators', 'export function applyActuators'],
    ['control/mechanisms', 'export const designs'],
    ['control/stations', 'export function park'],
  ],
  motion: [
    ['control/guidance', 'export function move'],
    ['sensors/motion', 'export function updateMotion'],
  ],
  feedback: [
    ['engine/frames', 'const prev = previous', 'export function capture'],
    ['control/mechanisms', 'export function wheelState', '// Independent'],
    ['control/guidance', 'export function observe', 'export function ahead'],
  ],
};
export function sourceFor(key) {
  return slices[key]
    .map(([file, first, last]) => {
      const lines = (sources[file] || '').split('\n');
      const from = lines.findIndex((l) => l.includes(first));
      const to = last ? lines.findIndex((l, i) => i > from && l.includes(last)) : -1;
      return (
        '// src/' +
        file +
        '.js  ·  line ' +
        (from + 1) +
        '\n' +
        lines
          .slice(from, to < 0 ? undefined : to)
          .join('\n')
          .trimEnd()
      );
    })
    .join('\n\n');
}
export function signalsFor(f, key, prev, next) {
  const c = f.control,
    o = c.obs,
    s = o.evidence,
    p = f.after;
  const fields = {
    dock: {
      gear: c.gear,
      apron_dm: c.dock,
      pose: p,
      speedTarget_dm_s: c.target,
      reverse: c.gear === 'R',
      actuators: c.actuation,
    },
    input: {
      scanTick: f.scanTick,
      selectedRay: s.example,
      chassis: o.chassis,
      auxiliaryTelemetry: f.readings,
      gps: o.gps,
      x: o.x,
      y: o.y,
      yaw: o.yaw,
      heading: o.heading,
      speed: o.speed,
      steer: o.steer,
      gap: o.gap,
      scanAge_s: f.scanAge,
      central_m: s.central,
    },
    perception: {
      exampleRay: s.example,
      compared: s.compared,
      candidates: s.candidates,
      range: s.range,
      inPath: s.inPath,
      stopRange: s.stopRange,
      quality: s.quality,
      obstacle: o.obstacle,
    },
    route: {
      localPath: c.localPath,
      target: f.target,
      assignment: f.assignment,
      workshop: {
        staged: f.staged,
        held: f.depotHold,
        gateClosed: f.dispatchHeld,
        earliestDeparture_s: f.slot,
        minimumGap_s: f.headway,
      },
      serviceZone: f.zone,
      yieldTo: f.yieldTo,
      completedCycles: f.trips,
      rockSites: f.rocks,
      throughBay: f.pass,
      roadHold: f.hold,
      mainSeen: f.known,
      bypassClosed: f.closed,
      segments: f.path.map((e) => ({
        from: e.from,
        to: e.to,
        road: e.pass || e.bay || e.name || 'one-way',
        length_dm: e.len,
        stand_dm: e.stop,
      })),
      progress_dm: f.progress,
      noRoute: o.noRoute,
      rerouted: f.rerouted,
      branchAfter: f.planned,
    },
    control: {
      motionPlan: c.motionPlan,
      gear: c.gear,
      apron_dm: c.dock,
      goal: { x: c.goal.x, y: c.goal.y },
      routePreview_dm: c.preview,
      dx_dm: c.dx,
      dy_dm: c.dy,
      uncappedSteer_rad: c.rawSteer,
      heading_deg: o.heading,
      turn: c.turn,
      bearing: c.bearing,
      error: c.error,
      lookahead: c.lookahead,
      limits: c.limits,
      limiting: c.limiting,
      action: c.action,
      reason: c.reason,
      target: c.target,
      steer: c.steer,
      throttle: c.throttle,
      brake: c.brake,
    },
    actuator: {
      hardwareChecks: verifyHardware(f),
      mechanism: f.mechanism,
      steerBefore: o.steer,
      steerRequested: c.steer,
      speedBefore: o.speed,
      throttle: c.throttle,
      brake: c.brake,
      applied: c.actuation,
    },
    motion: {
      before: { x: o.x, y: o.y, a: o.yaw },
      applied: c.actuation,
      newPose: { x: p.x, y: p.y, a: p.a },
      distance_m: f.travel,
      yawStep_rad: c.deltaYaw ?? 0,
      stopLatch: f.stopLatch,
    },
    feedback: {
      nextInput:
        next?.truck === f.truck && next.tick === f.tick + 1
          ? {
              tick: next.tick,
              speed_dm_s: next.control.obs.speed,
              steer_rad: next.control.obs.steer,
              stroke_m: next.mechanism.hoist.before,
              check: next.checks.feedback,
            }
          : null,
      wheel: f.mechanism.wheel,
      previous: prev?.after ?? null,
      input: { x: o.x, y: o.y, a: o.yaw, speed: o.speed, steer: o.steer },
      output: p,
    },
  };
  return JSON.stringify(
    {
      truck: f.truck,
      tick: f.tick,
      dt_s: c.dt,
      ...fields[key],
      check: f.checks[key === 'dock' ? 'control' : key],
    },
    (k, v) =>
      typeof v === 'number' ? (Number.isFinite(v) ? Number(v.toFixed(8)) : 'unbounded') : v,
    2,
  );
}
