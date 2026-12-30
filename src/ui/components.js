import { designs, lifts } from '../control/mechanisms.js';
import { wheels } from '../engine/catalog.js';
const n = (v, d = 1) =>
  Number.isFinite(v) ? (Math.abs(v) < 0.5 * 10 ** -d ? 0 : v).toFixed(d) : '—';
const deg = (r) => (r * 180) / Math.PI,
  angle = (r) => n(deg(r), 2) + '°',
  speed = (v) => n(v * 0.36, 2) + ' km/h',
  pc = (x) => n(x) + '%';
export const modules = {
  steer: ['Steering motor', 'steer', 'actuator', 'Steering'],
  drive: ['Traction motors', 'speed', 'actuator', 'Traction'],
  brake: ['Service brakes', 'Brake', 'actuator', 'Brakes'],
  pump: ['Pump motor', 'activity', 'actuator', 'Pump'],
  valve: ['Control valve', 'control', 'actuator', 'Valve'],
  lift: ['Lift cylinders', 'go', 'actuator', 'Cylinders'],
  bed: ['Dump bed', 'payload', 'actuator', 'Dump bed'],
  wheel: ['Wheel encoder', 'tire', 'feedback', 'Encoder'],
  engine: ['Engine', 'fuel', 'input', 'Engine'],
  gps: ['GPS receiver', 'locate', 'input', 'GPS'],
  imu: ['IMU', 'rotate', 'input', 'IMU'],
  lidar: ['LiDAR', 'focus', 'input', 'LiDAR'],
  radar: ['Radar', 'signal', 'input', 'Radar'],
  perception: ['Perception', 'search', 'perception', 'Perception'],
  controller: ['Controller', 'control', 'control', 'Controller'],
  chassis: ['Chassis', 'truck', 'motion', 'Chassis'],
  payload: ['Payload sensor', 'payload', 'input', 'Payload'],
};
export const labels = Object.fromEntries(Object.entries(modules).map(([k, v]) => [k, v[3]]));
export function readings(f) {
  const { after: p, control: c, mechanism: h, readings: r } = f,
    b = h.hoist,
    s = c.obs.evidence;
  return {
    steer: angle(p.steer),
    drive: pc(c.throttle),
    brake: pc(c.brake),
    pump: n(b.rpm, 0) + ' rpm',
    valve: b.valve > 0 ? 'Extend' : b.valve < 0 ? 'Return' : 'Closed',
    lift: n(b.stroke * 1000, 0) + ' mm',
    bed: n(48 * p.bed) + '°',
    wheel: n(h.wheel.rpm) + ' rpm',
    engine: n(r.rpm, 0) + ' rpm',
    gps: 'Fix',
    imu: n(c.obs.heading) + '°',
    lidar: n(s.central.front) + ' m',
    radar: n(s.central.radar) + ' m',
    perception: c.obs.obstacle ? 'Blocked' : 'Clear',
    controller: c.action,
    chassis: speed(p.speed),
    payload: n(r.payload) + ' t',
  };
}
export function describe(f, key, wheel) {
  const { after: p, control: c, mechanism: h, readings: r } = f,
    b = h.hoist,
    w = h.wheel,
    d = designs[h.kind],
    o = c.obs,
    v = c.actuation,
    s = o.evidence,
    delta = p.steer - o.steer;
  const turn =
    delta > 0.0000001 ? 'Servo moving right' : delta < -0.0000001 ? 'Servo moving left' : 'Holding';
  const dir = b.flow > 0 ? 'Raising' : b.flow < 0 ? 'Lowering' : p.bed ? 'Holding' : 'At rest';
  const pressure = n(v.brakeBar) + ' bar',
    stroke = n(b.stroke * 1000) + ' mm';
  const axles = d.axles * 2;
  const front = wheel[0] === 'f',
    driven = wheel[0] === 'r';
  const coord = (q) => n(q.x / 10, 2) + ', ' + n(q.y / 10, 2) + ' m';
  const status = readings(f);
  switch (key) {
    case 'steer':
      return [
        turn,
        [
          'Sensor input',
          angle(o.steer),
          'Previous wheel angle. The IMU reads ' + n(o.heading, 2) + '° heading.',
        ],
        [
          'Software command',
          angle(c.steer),
          c.holding
            ? 'The truck is holding. Guidance requests centred wheels.'
            : 'Pure pursuit uses a ' +
              n(c.error, 2) +
              '° heading error and a ' +
              n(c.lookahead / 10, 2) +
              ' m lookahead.',
        ],
        [
          'Motor response',
          angle(delta) + ' / step',
          'The servo uses a 0.10 s time constant. Its speed is limited to 2.4 rad/s.',
        ],
        [
          'Wheel feedback',
          angle(p.steer),
          'Both front wheels receive this angle. Remaining error is ' +
            angle(c.steer - p.steer) +
            '.',
        ],
      ];
    case 'drive':
      return [
        v.motorNm ? 'Driving' : v.brake ? 'Inhibited' : p.speed ? 'Coasting' : 'Idle',
        [
          'Wheel encoder',
          speed(o.speed),
          'Guidance requests ' + speed(c.target) + ' based on ' + c.limiting.toLowerCase() + '.',
        ],
        [
          'Throttle command',
          pc(c.throttle),
          v.brake
            ? 'Brakes take priority. Both traction motors receive zero drive.'
            : 'The controller scales the speed error into a throttle demand.',
        ],
        [
          'Rear motors',
          n(v.motorNm) + ' N·m each',
          'Two ideal motors, 18 to 1 gearing. Combined tractive force is ' +
            n(v.tractiveN / 1000, 2) +
            ' kN.',
        ],
        [
          'Shaft feedback',
          n(w.shaft) + ' rpm',
          'Truck speed is ' + speed(p.speed) + '. Model mass is ' + n(v.mass / 1000) + ' t.',
        ],
      ];
    case 'brake':
      return [
        v.brake ? (o.speed ? 'Braking' : 'Holding') : 'Released',
        ['Speed input', speed(o.speed), c.reason + '. Target speed is ' + speed(c.target) + '.'],
        [
          'Brake command',
          pc(c.brake),
          v.brake
            ? 'The controller cuts drive power. Brake lights are on.'
            : 'Brake pressure is released. The drive channel is available.',
        ],
        [
          'Brake valve',
          pressure,
          'Pressure requests ' + n(v.brakeNm, 0) + ' N·m per wheel across ' + axles + ' brakes.',
        ],
        [
          'Speed feedback',
          speed(p.speed),
          'Measured acceleration is ' +
            n(p.acc / 10, 2) +
            ' m/s². ' +
            (p.speed === 0
              ? 'A holding demand cannot reverse the truck.'
              : 'The encoder reads this speed next.'),
        ],
      ];
    case 'pump':
      return [
        b.rpm ? 'Pumping' : b.flow < 0 ? 'Return flow' : 'Off',
        [
          'Hoist permission',
          b.permit ? 'Enabled' : 'Inhibited',
          'The controller permits lift only when stopped at the unloading point.',
        ],
        [
          'Flow request',
          n(Math.max(0, b.flow)) + ' L/min',
          'Target bed angle is ' +
            n(b.reference * 48, 2) +
            '°. The controller uses the previous stroke.',
        ],
        [
          'Pump motor',
          status.pump,
          'The model displaces 1.8 L per revolution with a 2,400 rpm ceiling.',
        ],
        [
          'Oil delivered',
          n((Math.max(0, b.flow) * c.dt) / 60, 3) + ' L / step',
          b.flow < 0
            ? 'Gravity lowers the bed. Return oil goes to the tank.'
            : 'The two cylinders share the supply equally.',
        ],
      ];
    case 'valve':
      return [
        status.valve,
        [
          'Previous stroke',
          n(b.before * 1000) + ' mm',
          'Each cylinder feeds its extension back to the valve controller.',
        ],
        [
          'Requested stroke',
          n(b.target * 1000) + ' mm',
          'Target minus previous position determines the direction of flow.',
        ],
        [
          'Valve opening',
          pc(b.valve),
          'Positive opens the supply. Negative meters return oil. Zero closes both ports.',
        ],
        [
          'Signed oil flow',
          n(b.flow) + ' L/min',
          'The valve limits flow to 4,320 L/min in either direction.',
        ],
      ];
    case 'lift':
      return [
        dir,
        [
          'Valve flow',
          n(b.flow) + ' L/min',
          'Oil is split evenly between the left and right lift cylinders.',
        ],
        [
          'Stroke requested',
          n(b.target * 1000, 2) + ' mm',
          'The bed linkage converts the requested angle into a piston position.',
        ],
        [
          'Piston movement',
          n((b.stroke - b.before) * 1000, 3) + ' mm',
          'Each piston has 0.012 m² area. Flow × step time ÷ combined area sets travel.',
        ],
        [
          'Left and right',
          stroke + ' each',
          'Maximum stroke is ' +
            n(lifts[h.kind].max * 1000, 0) +
            ' mm. The hinge now reads ' +
            status.bed +
            '.',
        ],
      ];
    case 'bed':
      return [
        dir,
        [
          'Load before step',
          n(f.cargoBefore * h.capacity, 2) + ' t',
          b.permit
            ? 'The truck is stopped at the dumping bay. The unloading sequence is active.'
            : 'The hoist is locked outside the unloading sequence.',
        ],
        [
          'Bed command',
          n(b.reference * 48, 2) + '°',
          'The controller schedules a 2 s lift, a 1.3 s hold and a 1.7 s descent.',
        ],
        [
          'Cylinder response',
          stroke,
          'The measured ram length determines bed rotation about the rear hinge.',
        ],
        [
          'Angle feedback',
          n(p.bed * 48, 2) + '°',
          'Remaining payload is ' +
            n(r.payload, 2) +
            ' t. Drive stays inhibited while the bed is raised.',
        ],
      ];
    case 'wheel':
      return [
        w.rpm ? 'Rotating' : 'Stopped',
        [
          wheels[wheel],
          n(d.radius, 2) + ' m radius',
          front
            ? 'Front axle with steering and service brake.'
            : driven
              ? 'Rear axle with traction and service brake.'
              : 'Middle axle with a service brake.',
        ],
        [
          'Pulse counter',
          w.count + ' pulses',
          '2,048 pulses per revolution. This step adds ' +
            (w.count - h.beforeWheel.count) +
            ' pulses.',
        ],
        [
          'Wheel rotation',
          n(w.rpm, 2) + ' rpm',
          'This no-slip model uses a common rolling speed for all wheels.',
        ],
        [
          'Encoder feedback',
          speed(p.speed),
          'The controller reads ideal wheel speed. Pulse counts illustrate quantisation.',
        ],
      ];
    case 'engine':
      return [
        'Telemetry',
        [
          'Load estimate',
          pc(r.load),
          'Synthetic engine load combines speed, payload and acceleration.',
        ],
        [
          'Engine speed',
          status.engine,
          'This auxiliary channel models a running engine, including idle speed.',
        ],
        [
          'Shaft estimate',
          n(r.torque, 0) + ' N·m',
          'This engine estimate is distinct from the traction motor torque.',
        ],
        [
          'Fuel rate',
          n(r.flow, 2) + ' L/h',
          'The fleet fuel estimate updates at 5 Hz. Engine telemetry does not set steering or speed.',
        ],
      ];
    case 'gps':
      return [
        'Simulated fix',
        ['Map position', coord(o), 'Coordinates increase east and south on the map.'],
        [
          'Latitude',
          n(o.gps.lat, 7) + '° N',
          'The simulator converts the map position into geographic coordinates.',
        ],
        [
          'Longitude',
          n(o.gps.lon, 7) + '° E',
          'Guidance converts the fix back to the local frame.',
        ],
        ['Next position', coord(p), 'The integrated pose supplies the next simulated GPS reading.'],
      ];
    case 'imu':
      return [
        'Measuring',
        ['Heading', n(o.heading, 3) + '°', 'The compass heading increases clockwise from north.'],
        [
          'Waypoint bearing',
          n(c.bearing, 3) + '°',
          'The controller wraps the angular difference to ±180°.',
        ],
        [
          'Heading error',
          n(c.error, 3) + '°',
          'A positive error steers right. A negative error steers left.',
        ],
        [
          'New heading',
          n(r.heading, 3) + '°',
          'Filtered yaw rate is ' +
            n(r.yaw, 2) +
            '°/s. Acceleration is ' +
            n(p.acc / 10, 2) +
            ' m/s².',
        ],
      ];
    case 'lidar':
    case 'radar': {
      const radar = key === 'radar';
      return [
        f.scanAge < 1e-7 ? 'New scan' : 'Retained scan',
        [
          'Range scan',
          radar ? '29 rays' : '97 + 49 rays',
          radar
            ? 'Forward radar spans 42° and reaches 30 m.'
            : 'The front LiDAR covers 130° and the rear LiDAR covers 114°.',
        ],
        [
          'Centre beams',
          status[key],
          'Minimum of the five central rays. Scan age is ' + n(f.scanAge * 1000, 2) + ' ms.',
        ],
        [
          radar ? 'Forward candidates' : 'Rear centre',
          radar ? s.candidates + ' combined' : n(s.central.rear, 2) + ' m',
          radar
            ? 'Forward radar and LiDAR returns are compared with a wall-only map.'
            : 'Rear LiDAR is monitored. The two forward sensors inform obstacle braking.',
        ],
        [
          'Perception',
          o.obstacle ? 'Stop request' : 'No stop request',
          s.inPath
            ? 'A candidate overlaps the selected path.'
            : 'The forward scans have no unexpected return on the selected path.',
        ],
      ];
    }
    case 'perception':
      return [
        status.perception,
        [
          'Forward samples',
          s.compared + ' rays',
          'The detector compares measured and expected distances.',
        ],
        [
          'Candidates',
          String(s.candidates),
          'A hit must be over 0.50 m early and within 1.70 m of the centre line.',
        ],
        [
          'Nearest return',
          s.range === null ? 'None' : n(s.range / 10, 2) + ' m',
          'The model checks the next 24.5 m of the planned route for overlap.',
        ],
        [
          'Decision',
          o.obstacle ? 'Brake' : 'Clear',
          'An on-path detection with a candidate closer than 20.6 m or a lost scan requests braking.',
        ],
      ];
    case 'controller':
      return [
        c.action,
        [
          'Vehicle state',
          speed(o.speed),
          'Input heading is ' + n(o.heading, 2) + '°. Previous steering is ' + angle(o.steer) + '.',
        ],
        [
          'Speed constraint',
          c.limiting,
          'Speed target is ' + speed(c.target) + '. ' + c.reason + '.',
        ],
        ['Command', angle(c.steer), 'Throttle ' + pc(c.throttle) + ' · brake ' + pc(c.brake) + '.'],
        [
          'Response',
          speed(p.speed),
          'Measured wheel angle is ' + angle(p.steer) + '. The next step reads both values.',
        ],
      ];
    case 'chassis':
      return [
        c.action,
        [
          'Control inputs',
          angle(p.steer),
          'The virtual wheelbase is 3.80 m. Applied speed is ' + speed(p.speed) + '.',
        ],
        [
          'Travel',
          n(f.travel * 1000, 2) + ' mm',
          'Speed × 16.67 ms gives this step’s forward distance.',
        ],
        [
          'Yaw rate',
          n(r.yaw, 2) + '°/s',
          'The bicycle model integrates the change in heading before updating position.',
        ],
        ['New position', coord(p), 'Heading is ' + n(r.heading, 2) + '° at the end of this step.'],
      ];
    case 'payload':
      return [
        p.cargo > f.cargoBefore ? 'Loading' : p.cargo < f.cargoBefore ? 'Discharging' : 'Stable',
        [
          'Nominal capacity',
          n(h.rated, 1) + ' t',
          'Target payload for a full loading cycle is ' + n(h.capacity, 2) + ' t.',
        ],
        [
          'Before',
          n(f.cargoBefore * h.capacity, 2) + ' t',
          'The excavator transfers material in two simulated bucket cycles.',
        ],
        [
          'Mass change',
          n((p.cargo - f.cargoBefore) * h.capacity * 1000, 1) + ' kg',
          'The unloading sequence releases the payload as the bed tips.',
        ],
        [
          'Payload feedback',
          n(r.payload, 2) + ' t',
          'The truck is using ' + pc(r.util) + ' of its rated capacity.',
        ],
      ];
  }
}
