// Read only captured solver objects. A handoff reuses the preceding output
// object so the value, unit, source tick and vehicle cannot drift on replay.
import { n, D, deg, speed, heading } from './trace-values.js';
import { locations } from '../engine/catalog.js';
import { branches } from '../planning/junction.js';
import { designs } from '../control/mechanisms.js';
const labels = [
  'Sensors',
  'Perception',
  'Path planner',
  'Motion planner',
  'Vehicle control unit',
  'Actuators & motors',
  'Feedback sensors',
];
const units = {
  brakes: 'Hydraulic brake',
  drive: 'Traction motor',
  steering: 'Steering servo',
  hoist: 'Lift cylinders',
  dock: 'Reverse drive',
  load: 'Payload sensor',
};
const distance = (x) => n(x / 10, 2) + ' m',
  pct = (x) => n(x, 1) + '%',
  mm = (x) => n(x * 1000, 2) + ' mm',
  ang = (x) => deg(x * D, 3);
const packet = (id, label, value, raw) => ({ id, label, value, raw });
export { labels };
export function signalPath(f, next) {
  const c = f.control,
    o = c.obs,
    p = f.after,
    v = c.actuation,
    b = f.mechanism.hoist,
    h = f.mechanism,
    s = o.evidence,
    r = s.example,
    d = c.dock;
  const plan = c.localPath,
    motion = c.motionPlan;
  const id = f.truck + ' · #' + f.tick;
  const lift = b.permit,
    loading = ['loading', 'ready'].includes(f.state);
  const steering =
    !lift &&
    !loading &&
    !d &&
    !o.obstacle &&
    !o.noRoute &&
    !plan.holding &&
    Math.abs(c.steer) >= 0.035;
  const brake = !!c.brake;
  const mode = lift
    ? 'hoist'
    : loading
      ? 'load'
      : d
        ? 'dock'
        : steering
          ? 'steering'
          : brake
            ? 'brakes'
            : 'drive';
  const vehicleStop = motion.target === 0;
  const route = f.path[0],
    branch = f.path.find((e) => e.from === 'A' && e.to === 'B');
  const road = f.pass
    ? f.pass + ' bay'
    : branch?.name === 'bypass'
      ? 'Rim bypass'
      : route?.name === 'main' || (route?.to === 'A' && branch?.name === 'main')
        ? 'Main road'
        : route?.from === 'load'
          ? 'Pit ring'
          : ['dump', 'plant', 'merge', 'yard'].includes(route?.from)
            ? 'Return road'
            : route?.to === 'load'
              ? 'Descent'
              : route?.bay
                ? route.bay + ' bay'
                : route
                  ? 'Haul road'
                  : locations[f.target] || 'Station';
  const rows = [];
  function push(label, value, raw, why, math, view, proof) {
    const index = rows.length,
      output = packet(id, label, value, raw);
    rows.push({
      index,
      name: labels[index],
      input: rows.at(-1)?.output ?? source,
      output,
      why,
      math,
      view,
      proof,
      recipient: labels[index + 1] || 'Next control cycle',
    });
  }
  const hazard = s.quality === 'Lost' || o.obstacle || r.hazard;
  const ray = (r.key === 'radar' ? 'Radar' : 'LiDAR') + ' ray ' + (r.index + 1);
  const source = packet(
    id,
    lift
      ? 'Stroke sensor'
      : loading
        ? 'Load cells'
        : d
          ? 'Rear sensor'
          : hazard
            ? ray
            : 'GPS · IMU · encoder',
    lift
      ? mm(b.before)
      : loading
        ? n(f.cargoBefore * h.capacity, 2) + ' t'
        : d
          ? n(s.central.rear, 2) + ' m'
          : hazard
            ? distance(r.distance)
            : n(o.gps.lat, 5) + '°, ' + n(o.gps.lon, 5) + '°',
    {
      pose: [o.x, o.y, o.yaw],
      gps: o.gps,
      rate: o.chassis.wheelRate,
      scan: f.scanTick,
      reading: r.distance,
    },
  );
  const pathStop = !!plan.stop;
  let title;
  if (lift) {
    title =
      b.flow > 0
        ? 'Raising the bed'
        : b.flow < 0
          ? 'Lowering the bed'
          : p.cargo
            ? 'Tipping the load'
            : 'Bed held';
    push(
      'Hoist sensors',
      n(f.bedBefore * 48, 3) + '° · ' + speed(o.speed),
      [b.before, f.bedBefore, o.speed],
      'The position sensor measures the previous ram extension. The wheel encoder confirms the truck is stationary.',
      'Previous stroke ' +
        mm(b.before) +
        ' · bed ' +
        n(f.bedBefore * 48, 3) +
        '° · payload ' +
        n(f.cargoBefore * h.capacity, 2) +
        ' t.',
      'hoist',
      'input',
    );
    push(
      'Station state',
      'Stopped & docked',
      b.permit,
      'The bay reservation, dock latch and zero wheel speed permit the hoist to operate.',
      'The cylinder controller checks these conditions again before sending oil to the rams.',
      'dock',
      'actuator',
    );
    push(
      'Route status',
      f.target === 'plant' ? 'Hold at wash plant' : 'Hold at dumping bay',
      plan,
      'The route has ended. The truck stays at its unloading mark while the lift is active.',
      'No new route search occurs here. Travel resumes after the bed is seated and discharge is complete.',
      'dock',
      'route',
    );
    push(
      'Bed target',
      n(b.reference * 48, 3) + '° · ' + mm(b.target),
      [b.reference, b.target],
      'The unloading sequence requests a bed angle. The linkage geometry converts that angle into the target cylinder stroke.',
      'Target − measured stroke = ' + mm(b.target - b.before) + '. The return phase uses gravity.',
      'hoist',
      'actuator',
    );
    push(
      'Pump & valve',
      n(b.rpm, 1) + ' rpm · ' + pct(b.valve),
      [b.rpm, b.valve],
      'The lift controller turns the stroke error into a pump speed and spool opening. The driving motors stay off.',
      'Required flow = stroke error × 2 × 0.012 m² × 60,000 ÷ Δt. The spool limits flow to ±4,320 L/min.',
      'ecu',
      'actuator',
    );
    push(
      'Bed response',
      n(p.bed * 48, 3) + '° · ' + mm(b.stroke),
      [p.bed, b.stroke],
      'Oil moves both pistons. The hinge converts the resulting stroke to a bed angle. Discharge starts at 33.6°.',
      'Flow ' +
        n(b.flow, 2) +
        ' L/min × Δt ÷ (60,000 × 0.024 m²) = ' +
        mm(b.stroke - b.before) +
        ' of movement this tick.',
      'hoist',
      'actuator',
    );
  } else if (d) {
    title = d.blocked
      ? 'Bay hold'
      : p.docked
        ? 'Dock confirmed'
        : c.gear === 'R'
          ? 'Reversing into bay'
          : c.gear === 'N'
            ? 'Selecting reverse'
            : 'Bay approach';
    push(
      'Rear clearance',
      distance(d.rear) + ' · ' + speed(o.speed),
      [d.rear, o.speed],
      'The rear LiDAR checks the space behind the truck. GPS and heading locate the rear axle reference on the apron.',
      'Scan #' +
        f.scanTick +
        ' · rear centre measured from five beams. Position and speed refresh at 60 Hz.',
      'dock',
      'input',
    );
    push(
      'Alignment',
      d.blocked || 'Mark gap ' + distance(d.referenceGap),
      [d.referenceGap, d.aligned, d.blocked],
      'The controller checks rear clearance separately from the distance to the painted dumping mark.',
      'Lateral offset ' +
        distance(d.lateral) +
        ' · heading offset ' +
        ang(d.skew) +
        '. Rear readings below 1.60 m block reverse.',
      'dock',
      'dock',
    );
    push(
      'Bay manoeuvre',
      d.blocked
        ? 'Hold position'
        : c.gear === 'R'
          ? 'Back ' + distance(d.remaining)
          : c.gear === 'N'
            ? 'Hold neutral'
            : 'Forward ' + distance(d.remaining),
      plan,
      'The assigned bay uses a straight approach. The truck pulls forward, stops, selects neutral and backs to the mark.',
      'After pulling forward 5 m, hold neutral for at least 0.4 s. Stop with the rear reference 0.60 m from the mark.',
      'dock',
      'dock',
    );
    push(
      'Speed target',
      c.gear + ' · ' + speed(motion.target, 3),
      motion,
      c.reason + '. The target falls as the remaining distance shrinks.',
      'Approach limit ' +
        speed(c.limits.Route, 2) +
        ' · braking envelope ' +
        speed(c.limits.Arrival, 2) +
        ' · direction ' +
        c.gear +
        '.',
      'dock',
      'dock',
    );
  } else if (loading) {
    title = 'Loading at excavation';
    push(
      'Load cells',
      n(f.cargoBefore * h.capacity, 2) + ' t · ' + speed(o.speed),
      [f.cargoBefore, o.speed],
      'The controller samples the current payload and wheel speed before the next bucket movement.',
      'The model uses measured fill fraction × ' + n(h.capacity, 2) + ' t.',
      'truck',
      'input',
    );
    push(
      'Loader alignment',
      f.state === 'ready' ? 'Ready to load' : 'Loader active',
      f.state,
      'The station checks the alignment of the truck under the excavator.',
      'The station requires a position error below 0.2 m, heading error below 3° and zero speed.',
      'truck',
      'actuator',
    );
    push(
      'Route status',
      'Stay at excavation',
      plan,
      'The truck holds position for the two bucket passes.',
      'The station queues the loaded trip only when the bucket is clear.',
      'route',
      'route',
    );
    push(
      'Speed target',
      speed(motion.target),
      motion,
      'Loading requires a stationary truck. The motion planner requests zero speed.',
      'The service request overrides the road speed target.',
      'truck',
      'control',
    );
  } else {
    title = f.rerouted
      ? 'Route changed'
      : o.obstacle
        ? 'Obstacle ahead'
        : o.noRoute
          ? 'Road closed'
          : steering
            ? c.turn + ' turn'
            : brake
              ? o.speed
                ? 'Decelerating'
                : 'Stationary hold'
              : c.throttle
                ? 'Accelerating'
                : 'Following route';
    const angle = deg(c.error, 3),
      range = s.range == null ? 'Clear' : distance(s.range);
    push(
      hazard ? 'Measured range' : 'Heading & speed',
      hazard
        ? distance(r.distance) + ' · ' + speed(o.speed)
        : n(o.heading, 2) + '° · ' + speed(o.speed),
      [o.heading, o.speed, r.distance],
      hazard
        ? 'The selected ' +
            ray +
            ' is part of scan #' +
            f.scanTick +
            '. The encoder supplies the truck speed used in this same decision.'
        : 'GPS locates the truck. The IMU measures heading and the encoder measures wheel speed. The highlighted scan checks the road ahead.',
      'GPS ' +
        n(o.gps.lat, 6) +
        '°, ' +
        n(o.gps.lon, 6) +
        '° · scan #' +
        f.scanTick +
        ' is ' +
        n(f.scanAge * 1000, 1) +
        ' ms old · wheel rate ' +
        n(o.chassis.wheelRate, 3) +
        ' rad/s.',
      'scan',
      'input',
    );
    push(
      'Perceived state',
      o.obstacle
        ? s.quality === 'Lost'
          ? 'Scan lost'
          : 'Blocked · ' + range
        : s.inPath
          ? 'Object · ' + range
          : 'Clear · ' + n(o.heading, 2) + '°',
      [o.x, o.y, o.yaw, o.obstacle, s.range],
      s.quality === 'Lost'
        ? 'The range scan is unavailable. The controller requests a stop.'
        : o.obstacle
          ? 'A return lies inside the route corridor and within the 20.60 m stop threshold. Perception flags the route as blocked.'
          : 'Perception compares the measurements with mapped boundaries and checks whether an unexpected return intersects the truck’s route.',
      ray +
        ' measured ' +
        distance(r.distance) +
        ' against ' +
        distance(r.expected) +
        ' expected. ' +
        s.candidates +
        ' of ' +
        s.compared +
        ' forward rays are candidates. Lateral window ±1.70 m, early return over 0.50 m.',
      'perception',
      'perception',
    );
    const why = o.noRoute
      ? 'No permitted road is open. The planner holds the vehicle until a route is available.'
      : o.obstacle
        ? f.rerouted
          ? 'The truck has stopped and waited. The planner changes the route for the next cycle.'
          : 'The local planner requests a stop. The truck must be stationary before the junction can be replanned.'
        : plan.holding
          ? c.reason + '. The route remains in memory.'
          : 'The planner uses the stored road graph and the truck’s position to select a waypoint along the current route.';
    const choice =
      branch && !branch.base
        ? 'Main ' +
          distance(branches[0].len) +
          ' · bypass ' +
          distance(branches[1].len) +
          '. Dijkstra compares open roads at the fork. '
        : '';
    push(
      'Local path',
      pathStop
        ? f.rerouted
          ? 'Hold → ' + (f.planned || 'detour')
          : 'Hold · ' + (o.noRoute ? 'No open route' : road)
        : road + ' · ' + distance(plan.preview),
      plan,
      why,
      choice +
        (pathStop
          ? 'Forward travel is inhibited.'
          : 'Preview = 3.2 m + speed × 0.14 s. Waypoint (' +
            n(plan.goal.x / 10) +
            ', ' +
            n(plan.goal.y / 10) +
            ') m.'),
      'route',
      'route',
    );
    push(
      'Motion request',
      speed(motion.target, 2) + ' · ' + ang(motion.steer),
      motion,
      pathStop
        ? 'The hold request sets the target speed to zero. The measured speed still determines the brake demand.'
        : (c.turn === 'Straight'
            ? 'The steering correction is inside the straight-ahead band.'
            : c.error > 0
              ? 'The waypoint is ' + n(Math.abs(c.error), 2) + '° right of the heading.'
              : 'The waypoint is ' + n(Math.abs(c.error), 2) + '° left of the heading.') +
            ' The lowest speed limit comes from ' +
            c.limiting.toLowerCase() +
            '.',
      plan.holding
        ? 'No tracking point is needed during a stationary hold.'
        : 'Bearing ' +
            n(c.bearing, 3) +
            '° − heading ' +
            n(o.heading, 3) +
            '°, wrapped = ' +
            angle +
            '. Pure pursuit uses atan2(7.6 × sin(error), ' +
            n(c.lookahead / 10, 3) +
            ' m). Steering is limited to ±49.27°.',
      'motion',
      'planMotion',
    );
  }
  if (!lift) {
    const gear = c.gear,
      requested = steering
        ? ang(c.steer) + ' · ' + (brake ? 'brake ' + pct(c.brake) : 'drive ' + pct(c.throttle))
        : brake
          ? 'Brake ' + pct(c.brake)
          : gear + ' · drive ' + pct(c.throttle);
    push(
      'VCU command',
      requested,
      [c.steer, c.brake, c.throttle, c.gear],
      vehicleStop && o.speed === 0
        ? 'The truck is stationary. The controller keeps the brakes applied and cuts traction.'
        : steering
          ? 'The steering servo receives the target angle. ' +
            (Math.abs(c.effort) < 1e-9
              ? 'Speed matches the target, so the motor needs no additional torque in this model.'
              : 'Speed error determines the pedal command.')
          : brake
            ? 'The truck exceeds its target speed. The control unit cuts motor torque and requests hydraulic braking.'
            : Math.abs(c.effort) < 1e-9
              ? 'The measured speed matches the target. With no rolling resistance in this model, the truck coasts.'
              : 'The control unit compares requested and measured speed, limits acceleration and commands the traction motors.',
      'Speed error ' +
        n((c.target - o.speed) / 10, 3) +
        ' m/s ÷ 0.01667 s gives ' +
        n(c.effort / 10, 3) +
        ' m/s² after limiting. Throttle ' +
        pct(c.throttle) +
        ' · brake ' +
        pct(c.brake) +
        ' · steering ' +
        ang(c.steer) +
        '.',
      'ecu',
      d ? 'dock' : 'vcu',
    );
    const rig = steering ? 'steering' : brake ? 'brakes' : 'drive';
    push(
      steering ? 'Front wheels' : brake ? 'Brake response' : 'Motor response',
      steering
        ? ang(p.steer) + ' · ' + mm(v.servo.rack)
        : brake
          ? n(v.brakeBar, 1) + ' bar · ' + speed(p.speed, 3)
          : n(v.motorNm, 1) + ' N·m · ' + speed(p.speed, 3),
      [v.motorNm, v.brakeBar, p.speed, p.steer],
      steering
        ? 'The motor moves the pinion and rack. The front wheels respond gradually to the steering target.'
        : brake
          ? 'The brake valve applies pressure to the wheel calipers. Braking takes priority over the traction motors.'
          : 'Two motors drive the rear wheels through 18∶1 reduction. Wheel force changes the truck speed.',
      steering
        ? 'Servo target ' +
            n(v.servo.shaftTarget, 4) +
            ' rad. Applied ' +
            n(v.servo.shaftAfter, 4) +
            ' rad ÷ 16 = ' +
            ang(p.steer) +
            '. Rack = shaft angle × 23 mm.'
        : brake
          ? pct(c.brake) +
            ' × 120 bar = ' +
            n(v.brakeBar, 2) +
            ' bar. Combined brake force ' +
            n(v.brakeN / 1000, 2) +
            ' kN.'
          : '2 × ' +
            n(v.motorNm, 2) +
            ' N·m × 18 ÷ ' +
            designs[h.kind].radius +
            ' m = ' +
            n(v.tractiveN / 1000, 2) +
            ' kN. Signed travel ' +
            n(f.travel * (gear === 'R' ? -1 : 1), 5) +
            ' m.',
      rig,
      'actuator',
    );
  }
  const fresh = next?.truck === f.truck && next.tick === f.tick + 1 ? next : null;
  const z = fresh?.control.obs;
  const measured = lift
    ? mm(fresh ? fresh.mechanism.hoist.before : b.stroke)
    : steering
      ? ang(z?.steer ?? p.steer)
      : speed(z?.speed ?? p.speed, 3);
  const expected = lift ? b.stroke : steering ? p.steer : p.speed;
  const observed = fresh
    ? lift
      ? fresh.mechanism.hoist.before
      : steering
        ? z.steer
        : z.speed
    : null;
  const match = fresh
    ? Math.abs(expected - observed) < 1e-6 && fresh.checks.feedback === true
    : null;
  const device = lift ? 'Ram sensor' : steering ? 'Wheel sensor' : 'Encoder';
  push(
    device,
    measured + (fresh ? (match ? ' · verified' : ' · mismatch') : ' · pending'),
    { observed, expected, match },
    fresh
      ? match
        ? 'Frame #' +
          fresh.tick +
          ' reads the result of this frame. The controller uses this measurement for its next decision.'
        : 'The next measurement differs from the recorded response. Review both frames.'
      : 'The output is recorded. Read the next frame to compare the new sensor input with this response.',
    'Frame #' +
      f.tick +
      ' output ' +
      (lift ? mm(b.stroke) : steering ? ang(p.steer) : speed(p.speed, 3)) +
      ' → ' +
      (fresh ? 'frame #' + fresh.tick + ' input ' + measured : 'awaiting sample #' + (f.tick + 1)) +
      '. ' +
      (lift
        ? 'Bed ' + n(p.bed * 48, 3) + '°.'
        : 'Heading ' + n(heading(p), 3) + '° · ' + h.wheel.count + ' encoder pulses.'),
    lift ? 'hoist' : steering ? 'steering' : d ? 'dock' : 'encoder',
    'feedback',
  );
  const sample = lift
    ? 'Ram · ' + mm(b.before)
    : loading
      ? 'Load cells · ' + source.value
      : d
        ? 'Rear LiDAR · ' + source.value
        : hazard
          ? ray + ' · ' + source.value
          : steering
            ? 'IMU · ' + n(o.heading, 2) + '°'
            : 'Encoder · ' + speed(o.speed, 3);
  return { id, rows, title, mode, device: units[mode], match, sample };
}
