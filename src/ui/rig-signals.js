// Each stage describes the same immutable input, command and response as the solver.
import { n, deg, D, speed, heading } from './trace-values.js';
import { designs } from '../control/mechanisms.js';
const pct = (x) => n(x, 1) + '%',
  mm = (x) => n(x * 1000, 2) + ' mm',
  rpm = (x) => n(x, 1) + ' rpm',
  dist = (x) => n(x / 10, 3) + ' m',
  force = (x) => n(x / 1000, 2) + ' kN';
export const rigs = {
  steering: 'Steering',
  drive: 'Traction',
  encoder: 'Wheel encoder',
  brakes: 'Brakes',
  hoist: 'Hoist',
  dock: 'Bay reverse',
  scan: 'Sensors',
  engine: 'Engine',
};
export function chain(key, f) {
  const c = f.control,
    o = c.obs,
    h = f.mechanism,
    s = o.evidence,
    p = f.after,
    v = c.actuation,
    b = h.hoist,
    w = h.wheel,
    m = v.servo,
    r = f.readings,
    d = c.dock,
    sign = c.gear === 'R' ? -1 : 1,
    radius = designs[h.kind].radius,
    shaft = rpm(sign * w.shaft),
    sensor = speed(o.speed, 3),
    out = speed(p.speed, 3),
    delta = deg((c.deltaYaw || 0) * D, 5),
    response = c.dock ? c.reason : c.holding ? c.reason : c.turn + ' · ' + c.reason,
    error = deg(c.error, 3),
    angle = deg(c.steer * D, 3),
    wheel = deg(p.steer * D, 3),
    pos = n(o.x / 10) + ' / ' + n(o.y / 10) + ' m',
    imu = n(o.heading, 3) + '°',
    direction = n(heading(p), 3) + '°',
    torque = n(v.motorNm, 1) + ' N·m',
    pump = rpm(b.rpm),
    flow = n(b.flow, 2) + ' L/min',
    stroke = mm(b.stroke),
    bed = n(p.bed * 48, 3) + '°',
    mass = n(h.capacity * p.cargo, 2) + ' t',
    brake = n(v.brakeBar, 2) + ' bar',
    kb = force(v.brakeN),
    fr = force(v.tractiveN),
    net = n((v.drive - v.braking) / 10, 3) + ' m/s²';
  const stage = (name, output, input, process, consumer, source = 'actuator') => [
    name,
    output,
    input,
    process,
    consumer,
    source,
  ];
  const feedback = stage(
    'Wheel encoder',
    out,
    rpm(w.rpm) + ' · r = ' + radius + ' m',
    'Wheel rate × radius gives the next speed sample. The distance counter has accumulated ' +
      w.count +
      ' pulses at 2,048 per revolution.',
    'Speed controller · next tick',
    'feedback',
  );
  const demand = stage(
    'Speed control',
    pct(c.throttle),
    speed(c.target, 3) + ' target − ' + sensor,
    c.reason +
      '. Speed error divided by Δt gives ' +
      n(c.effort / 10, 3) +
      ' m/s² after limiting. Positive effort sets throttle.',
    'Traction inverter',
    d ? 'dock' : 'control',
  );
  const nav = stage(
    'GPS + IMU',
    imu,
    pos,
    'The simulated GPS fixes the position at ' +
      n(o.gps.lat, 6) +
      '°, ' +
      n(o.gps.lon, 6) +
      '°. The IMU supplies heading.',
    'Waypoint tracker',
    'input',
  );
  const turn = stage(
    'Controller',
    angle,
    c.dock || c.holding ? c.reason : error + ' heading error · ' + dist(c.lookahead) + ' chord',
    c.dock || c.holding
      ? 'The stop or straight apron command centres the steering.'
      : (c.error < 0
          ? 'The waypoint lies left of the heading. '
          : c.error > 0
            ? 'The waypoint lies right of the heading. '
            : 'The waypoint is ahead. ') +
          'Pure pursuit uses atan2(2 × wheelbase × sin(error), chord). Below 2.005° the label is Straight. Decision · ' +
          c.turn +
          '.',
    'Steering servo',
    d ? 'dock' : 'control',
  );
  const servo = stage(
    'Servo motor',
    n(m.shaftAfter, 4) + ' rad',
    angle + ' × 16 → ' + n(m.shaftTarget, 3) + ' rad',
    'The motor starts at ' +
      n(m.shaftBefore, 4) +
      ' rad. Dividing the shaft error by 0.10 s and limiting it to ±38.4 rad/s gives ' +
      n(m.shaftRate, 3) +
      ' rad/s. Integrate for ' +
      n(c.dt * 1000, 2) +
      ' ms.',
    'Pinion and steering rack',
  );
  const reception = stage(
    'Payload',
    mass,
    n(f.cargoBefore * h.capacity, 2) + ' t before · ' + bed,
    'The virtual load sensor measures remaining ore. Discharge begins at 33.6° of lift. This tick ' +
      n(Math.max(0, f.cargoBefore - p.cargo) * h.capacity, 4) +
      ' t passed to the bay. Remaining mass changes the next traction calculation.',
    'Bay totals and truck mass',
    'feedback',
  );
  if (key === 'encoder')
    return [
      stage(
        'Axle force',
        net,
        fr + ' drive − ' + kb + ' brake',
        'Traction minus service brake force, divided by truck mass, sets longitudinal acceleration.',
        'Chassis',
      ),
      stage(
        'Chassis speed',
        out,
        sensor + ' · ' + net,
        'Integrate the net acceleration for this frame, with the stationary latch applied at a stop.',
        'Wheel rotation',
        'motion',
      ),
      stage(
        'Wheel rotation',
        rpm(w.rpm),
        out + ' · r = ' + radius + ' m',
        'Divide linear speed by wheel radius to obtain the angular rate for an ideal rolling wheel.',
        'Encoder pickup',
        'feedback',
      ),
      stage(
        'Encoder counter',
        w.count + ' pulses',
        n(w.turns, 5) + ' turns',
        'The odometer counts complete pulses. The speed channel uses the ideal rate before quantisation.',
        'Distance log',
        'feedback',
      ),
      feedback,
    ];
  if (key === 'steering')
    return [
      nav,
      turn,
      servo,
      stage(
        'Rack + wheels',
        wheel,
        n(m.shaftAfter, 4) + ' rad × 23 mm',
        'Pinion rotation produces ' +
          mm(m.rack) +
          ' of rack travel. Wheel angle equals shaft angle ÷ 16. Residual steering error is ' +
          deg((c.steer - p.steer) * D, 4) +
          '.',
        'Chassis motion',
      ),
      stage(
        'IMU feedback',
        direction,
        dist(f.travel * 10 * sign) + ' travel · ' + wheel,
        'Heading changes by ' +
          delta +
          ' using signed travel × tan(wheel angle) ÷ 3.8 m. The next IMU sample reads the resulting heading.',
        'GPS + IMU · next tick',
        'motion',
      ),
    ];
  if (key === 'drive')
    return [
      stage(
        'Speed sensor',
        sensor,
        rpm(h.beforeWheel.rpm) + ' × ' + radius + ' m',
        'Wheel angular speed in rad/s multiplied by radius gives vehicle speed. Gear ' +
          c.gear +
          ' determines travel direction.',
        'Speed controller',
        'input',
      ),
      demand,
      stage(
        'Twin motors',
        torque,
        pct(c.throttle) + ' throttle · ' + n(v.mass / 1000, 2) + ' t',
        'Per motor, torque = demand fraction × mass × 1.9 × radius ÷ 36. Braking or a raised bed cuts torque. Shaft speed is ' +
          shaft +
          '. Mechanical power equals torque × angular speed.',
        '18∶1 final drive',
      ),
      stage(
        'Final drive',
        fr,
        torque + ' per motor',
        'Two motors × 18 × torque ÷ ' +
          radius +
          ' m gives the wheel force. Subtract ' +
          kb +
          ' braking and divide by mass to get ' +
          net +
          '.',
        'Chassis and encoder',
        'motion',
      ),
      feedback,
    ];
  if (key === 'brakes')
    return [
      stage(
        'Brake request',
        pct(c.brake),
        sensor + ' → ' + speed(c.target, 3),
        c.reason +
          '. A negative speed error asks for deceleration. A stopped truck with a zero target holds full brake.',
        'Hydraulic brake valve',
        d ? 'dock' : 'control',
      ),
      stage(
        'Pressure valve',
        brake,
        pct(c.brake) + ' demand',
        'Pressure = demand fraction × 120 bar. Any brake demand inhibits the traction motors.',
        'Wheel calipers',
      ),
      stage(
        'Calipers',
        n(v.brakeNm, 1) + ' N·m',
        brake + ' · ' + designs[h.kind].axles * 2 + ' brakes',
        'Each brake receives a share of mass × 3.1 × wheel radius, scaled by pressure ÷ 120. Pad movement is magnified.',
        'Brake discs',
      ),
      stage(
        'Brake discs',
        kb,
        n(v.brakeNm, 1) + ' N·m per wheel',
        'Combined torque divided by wheel radius gives braking force. Net acceleration is ' +
          net +
          '. The integrator limits speed to zero when stopped.',
        'Chassis and wheel sensor',
      ),
      feedback,
    ];
  if (key === 'hoist')
    return [
      stage(
        'Lift command',
        mm(b.target),
        n(b.reference * 48, 2) + '° requested · ' + mm(b.before) + ' measured',
        b.permit
          ? 'Dock grant confirmed. Hinge geometry converts the requested angle to stroke. Remaining stroke is ' +
              mm(b.target - b.before) +
              '.'
          : 'Lift inhibited until the truck is stationary, docked and has the bay reservation.',
        'Pump controller',
      ),
      stage(
        'Pump motor',
        pump,
        mm(b.target - b.before) + ' error · ' + (b.permit ? 'enabled' : 'inhibited'),
        'Two 0.012 m² pistons set the volume demand. The pump supplies 1.8 L/rev up to 2,400 rpm. Lowering returns oil by gravity.',
        'Directional valve',
      ),
      stage(
        'Spool valve',
        flow,
        pump + ' · ' + pct(b.valve) + ' spool',
        b.valve > 0
          ? 'The valve feeds both cylinders. Pump speed × 1.8 gives positive oil flow.'
          : b.valve < 0
            ? 'A negative valve command meters oil to the reservoir. The pump is off.'
            : 'The spool is centred and holds the cylinders in place.',
        'Twin lift cylinders',
      ),
      stage(
        'Lift cylinders',
        stroke,
        flow + ' shared by two cylinders',
        'Flow × Δt ÷ (60,000 × 2 × 0.012) adds ' +
          mm(b.stroke - b.before) +
          ' to the stroke. The pivot geometry converts it to ' +
          bed +
          ' of bed angle.',
        'Bed pivot and angle feedback',
      ),
      reception,
    ];
  if (key === 'dock') {
    const on = !!(d || p.docked || b.permit),
      gap = on ? dist(o.y - 32 * Math.sin(o.yaw) - 1152) : 'Off apron';
    return [
      stage(
        'Rear LiDAR',
        n(s.central.rear, 2) + ' m',
        n(f.scanAge * 1000, 1) + ' ms scan age',
        'The rear centre beam checks for obstructions during reverse. A return under 1.60 m requests a stop. The dock reference comes separately from position.',
        'Reverse interlock',
        'dock',
      ),
      stage(
        'Interlock',
        !on ? 'Standby' : d?.blocked ? 'Hold' : p.docked ? 'Docked' : 'Granted',
        on ? gap + ' to mark · ' + n((o.x - 2370) / 10, 3) + ' m lateral' : 'Awaiting bay approach',
        !on
          ? 'Select Trace an example → Reverse into dumping bay to start a loaded truck at the bay.'
          : d?.blocked ||
              'The platform must be reserved. Lateral error must be below 0.50 m and heading error below 4°. The rear reference stops 0.60 m from the target centre.',
        'Gear selection',
        'dock',
      ),
      stage(
        'Gear selection',
        c.gear + ' · ' + speed(c.target, 2),
        sensor + ' measured',
        on
          ? 'Pull forward 5 m, stop, then hold neutral before selecting R. Reverse speed is limited to 1.4 m/s and falls with stopping distance.'
          : 'Current road command · ' + response,
        'Traction and brakes',
        'dock',
      ),
      stage(
        'Chassis',
        speed(p.speed * sign, 3),
        fr + ' drive · ' + kb + ' brake',
        'The controller integrates signed travel. This frame moved ' +
          n(f.travel * sign, 5) +
          ' m. A negative sign means reverse.',
        'Dock position feedback',
        'motion',
      ),
      stage(
        'Dock feedback',
        p.docked ? 'Docked' : on ? dist(p.y - 32 * Math.sin(p.a) - 1152) : 'Standby',
        gap + ' before · ' + out,
        'Lifting requires the truck to stop within the docking tolerance. The hoist checks its permit again each tick.',
        'Hoist interlock',
        'dock',
      ),
    ];
  }
  if (key === 'scan')
    return [
      nav,
      stage(
        'LiDAR',
        n(s.central.front) + ' m',
        n(f.scanAge * 1000, 1) + ' ms since scan',
        'Cyan rays show sampled distances. The rear centre reading is ' +
          n(s.central.rear) +
          ' m. The range sensors update at 20 Hz.',
        'Range fusion',
        'input',
      ),
      stage(
        'Radar',
        n(s.central.radar) + ' m',
        s.compared + ' returns compared',
        'Green rays are radar samples. Perception compares observed ranges with the mapped road. Red marks unexpected forward returns.',
        'Range fusion',
        'perception',
      ),
      stage(
        'Perception',
        o.obstacle ? 'Stop flag' : 'Clear',
        s.candidates + ' candidates · ' + s.quality,
        'A lost scan or in-path obstacle within 20.60 m requests a forward stop. Reversing uses a separate rear clearance check.',
        'Speed and steering logic',
        'perception',
      ),
      stage(
        'Controller',
        c.action,
        sensor + ' · ' + imu,
        response +
          '. Speed target ' +
          speed(c.target) +
          ' and wheel target ' +
          angle +
          ' pass to the actuators.',
        'Traction, braking and steering',
        d ? 'dock' : 'control',
      ),
    ];
  return [
    stage(
      'Load estimate',
      pct(r.load),
      out + ' · ' + mass,
      'The telemetry model estimates engine load from speed, acceleration and payload with repeatable ripple. This branch monitors the truck and supplies no guidance commands.',
      'Engine telemetry',
      'input',
    ),
    stage(
      'Crankshaft',
      rpm(r.rpm),
      pct(r.load) + ' · ' + out,
      'Idle speed plus speed and load terms produces the simulated RPM. The illustrative four-piston crank integrates RPM × Δt ÷ 60 each tick.',
      'Torque estimate',
      'input',
    ),
    stage(
      'Torque estimate',
      n(r.torque, 1) + ' N·m',
      rpm(r.rpm) + ' · ' + pct(r.load),
      'Estimated torque = 9,550 × rated kW × load fraction ÷ RPM. This is an auxiliary reading, separate from traction motor torque.',
      'Telemetry dashboard',
      'input',
    ),
    stage(
      'Fuel flow',
      n(r.flow, 2) + ' L/h',
      pct(r.load),
      'Rated power and load determine the modelled consumption rate. This rate is shown on the telemetry page.',
      'Fuel monitor',
      'input',
    ),
    stage(
      'Condition',
      n(r.coolant, 1) + ' °C',
      n(r.oil, 2) + ' bar oil · ' + n(r.vib, 2) + ' mm/s',
      'Synthetic coolant temperature, oil pressure and vibration channels support condition monitoring. These are parallel estimates.',
      'Maintenance dashboard',
      'input',
    ),
  ];
}
