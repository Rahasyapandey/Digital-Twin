import { readChassis } from '../sensors/chassis.js';
import { steeringRatio } from './mechanisms.js';
import { applyActuators } from './actuators.js';
import { gpsFix, toLocal } from '../sensors/gps.js';
import { angle, clamp } from '../shared/math.js';
import { sample } from '../world/route-map.js';

const deg = 180 / Math.PI;
const axle = 38; // equivalent wheelbase, dm
const compass = (a) => (((a * deg + 90) % 360) + 360) % 360;

// Perfect simulated localization, IMU and wheel feedback. Map +y is south,
// hence increasing yaw and positive steering mean right (clockwise).
export function observe(t) {
  const gps = gpsFix(t.pose);
  const { x, y } = toLocal(gps);
  const chassis = readChassis(t);
  const a = chassis.yaw;
  return {
    x,
    y,
    gps,
    yaw: a,
    heading: compass(a),
    chassis,
    speed: chassis.wheelRate * (10 * chassis.radius),
    steer: chassis.motorAngle / steeringRatio,
    gap: t.gap ?? Infinity,
    obstacle: t.block,
    noRoute: !!t.noRoute,
    range: t.range,
    evidence: t.evidence,
  };
}
export function ahead(t, distance) {
  let s = t.s + distance;
  for (const edge of t.route) {
    if (s <= edge.len) return sample(edge, s);
    s -= edge.len;
  }
  const edge = t.route.at(-1);
  const p = sample(edge, edge.len);
  // Continue the final tangent to keep the steering reference stable at rest.
  return { x: p.x + s * Math.cos(p.a), y: p.y + s * Math.sin(p.a), a: p.a };
}
// The road graph is maintained at dispatch and at junctions. This local
// planner consumes the latest perception and picks a trackable waypoint.
export function planLocalPath(t, obs, remaining, atStation) {
  const parking = t.route[0]?.bay && !t.leaving;
  const holding = !!(atStation || t.parked || t.staged);
  const preview = holding ? 0 : 32 + obs.speed * 0.14;
  const goal = holding ? obs : ahead(t, preview);

  const stop = holding || obs.noRoute || obs.obstacle;
  return { goal, preview, remaining, holding, parking, stop, road: t.route[0]?.name ?? null };
}

// Pure pursuit produces a road-wheel reference. The tightest limit or
// a stop request sets the speed target before any actuator is called.
export function planMotion(t, obs, path) {
  const { goal, holding, remaining } = path;
  const dx = goal.x - obs.x,
    dy = goal.y - obs.y;
  const error = holding ? 0 : angle(Math.atan2(dy, dx) - obs.yaw);
  const lookahead = Math.hypot(dx, dy);
  const rawSteer = holding ? 0 : Math.atan2(2 * axle * Math.sin(error), lookahead);
  const steer = clamp(rawSteer, -0.86, 0.86);
  const curveLimit = Math.sqrt((18 * axle) / Math.max(0.001, Math.abs(Math.tan(steer))));
  const trafficLimit = Math.sqrt(2 * 20 * Math.max(0, obs.gap - 108));
  const arrival = Math.sqrt(2 * 20 * Math.max(0, remaining));
  const cruise = Math.min(t.limit ?? 52, path.road === 'bypass' ? 32 : 52);
  const limits = { Arrival: arrival, Traffic: trafficLimit, Route: cruise, Curve: curveLimit };
  const target = path.stop ? 0 : Math.min(...Object.values(limits));
  const limiting = holding
    ? 'Hold'
    : obs.noRoute
      ? 'No route'
      : obs.obstacle
        ? 'Obstacle'
        : Object.keys(limits).find((k) => limits[k] === target);

  return {
    dx,
    dy,
    rawSteer,
    lookahead,
    error: error * deg,
    bearing: compass(obs.yaw + error),
    limits,
    target,
    steer,
    limiting,
  };
}

// The VCU converts requests into bounded driver commands. All simulator
// movement consumes these values through applyActuators.
export function vehicleControl(obs, path, motion, dt) {
  const { target, steer } = motion;
  const effort =
    Math.abs(target - obs.speed) < 1e-11 ? 0 : clamp((target - obs.speed) / dt, -31, 19);

  return {
    obs,
    localPath: path,
    motionPlan: motion,
    goal: path.goal,
    preview: path.preview,
    holding: path.holding,
    remaining: path.remaining,
    dt,
    axle,
    dx: motion.dx,
    dy: motion.dy,
    rawSteer: motion.rawSteer,
    lookahead: motion.lookahead,
    error: motion.error,
    bearing: motion.bearing,
    limits: motion.limits,
    target,
    steer,
    limiting: motion.limiting,
    effort,
    throttle: Math.max(0, effort / 19) * 100,
    brake: target === 0 && obs.speed === 0 ? 100 : Math.max(0, -effort / 31) * 100,
  };
}

export function command(t, obs, dt, remaining, atStation = false) {
  const path = planLocalPath(t, obs, remaining, atStation);
  const motion = planMotion(t, obs, path);
  const c = vehicleControl(obs, path, motion, dt);
  const { parking } = path,
    { steer, target } = motion;
  const { Arrival: arrival, Traffic: trafficLimit } = motion.limits;
  const turn = Math.abs(steer) < 0.035 ? 'Straight' : steer < 0 ? 'Left' : 'Right';
  let reason,
    action = turn;
  if (t.state === 'offDuty') reason = 'Shift finished · parked at workshop';
  else if (t.depotHold) reason = 'Holding until release';
  else if (t.staged) reason = 'Waiting for workshop dispatch';
  else if (t.state === 'held' || (t.parked && t.direct)) reason = 'Holding until release';
  else if (t.parked) reason = t.mergeWait ? 'Waiting for a merge gap' : 'Parked off the haul road';
  else if (atStation)
    reason = t.route.length
      ? t.cargo
        ? 'Loading finished'
        : t.target === 'start'
          ? 'Bed down · returning to workshop'
          : 'Bed down · returning to excavation'
      : {
          load: 'Excavation service',
          dump: 'Unloading at dumping bay',
          plant: 'Unloading at coal wash plant',
          start: 'Haul cycle complete',
        }[t.target];
  else if (obs.noRoute) reason = t.roadHold || 'No open road ahead';
  else if (obs.obstacle) reason = 'Obstacle on planned path';
  else if (target === trafficLimit)
    reason = t.yieldTo ? 'Station reserved by ' + t.yieldTo : 'Spacing behind ' + t.leader;
  else if (target === arrival)
    reason = parking
      ? 'Stopping in ' + t.route[0].bay + ' bay'
      : 'Approaching ' +
        ({ load: 'loader', dump: 'dumping bay', plant: 'coal wash plant', start: 'workshop' }[
          t.target
        ] || t.route.at(-1)?.bay + ' bay');
  else if (parking && t.s >= t.route[0].entry) reason = 'Pulling into ' + t.route[0].bay + ' bay';
  else if (t.leaving) reason = 'Rejoining haul road';
  else if (t.route[0]?.pass) reason = 'Passing via ' + t.route[0].pass + ' bay';
  else if (t.diverted) reason = 'Following the bypass';
  else
    reason =
      turn === 'Straight'
        ? 'Waypoint aligned'
        : 'Waypoint ' + Math.abs(motion.error).toFixed(1) + '° ' + turn.toLowerCase();
  if (target === 0) action = obs.speed > 0 ? 'Brake' : 'Stop';
  else if (target === arrival || target === trafficLimit) action = 'Slow';

  c.turn = turn;
  c.action = action;
  c.reason = reason;
  return c;
}

// Integrate the commands. The route supplies a waypoint, never the new pose.
export function move(t, c, dt) {
  const distance = applyActuators(t, c, dt).distance * (c.gear === 'R' ? -1 : 1);
  const delta = (distance * Math.tan(t.steer)) / axle;
  c.deltaYaw = delta;
  const p = t.pose;
  p.x += distance * Math.cos(p.a + delta / 2);
  p.y += distance * Math.sin(p.a + delta / 2);
  p.a = angle(p.a + delta);
  if (c.dock) return;
  // Project the measured position back onto the local path to advance the
  // reference. This changes progress only, never the integrated position.
  const edge = t.route[0],
    ref = sample(edge, t.s);
  const along = (p.x - ref.x) * Math.cos(ref.a) + (p.y - ref.y) * Math.sin(ref.a);
  t.s += clamp(along, 0, distance * 1.5);
  t.crossTrack = ((p.y - ref.y) * Math.cos(ref.a) - (p.x - ref.x) * Math.sin(ref.a)) / 10;
}
