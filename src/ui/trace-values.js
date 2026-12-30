// Format only saved samples. Nothing here chooses a route, writes the truck or advances time.
import { designs } from '../control/mechanisms.js';
export const D = 180 / Math.PI;
export const n = (v, p = 2, sign = false) =>
  !Number.isFinite(v)
    ? '—'
    : (sign && v >= 0.5 * 10 ** -p ? '+' : '') +
      (Math.abs(v) < 0.5 * 10 ** -p ? 0 : v).toFixed(p).replace('-', '−');
export const deg = (v, p = 2) => n(v, p, true) + '°',
  speed = (v, p = 2) => n(v * 0.36, p) + ' km/h';
const m = (v, p = 2) => n(v / 10, p) + ' m';
const bar = (v) => n(v, 1) + ' bar';
const rpm = (v) => n(v, 1) + ' rpm';
const pct = (v) => n(v, 1) + '%';
const bearing = (v) => n(v, 3) + '°';
const mm = (v) => n(v * 1000, 2) + ' mm';
export const axis = (v) => (v > 0 ? 'right' : 'left');
export const heading = (p) => (450 + p.a * D) % 360;
export function activeBranch(f, choice) {
  if (f.control.dock) return 'drive';
  if (choice !== 'auto') return choice;
  if (f.mechanism.hoist.permit) return 'lift';
  if (f.control.holding || f.control.target === 0) return 'drive';
  return 'steer';
}
function turnReason(c) {
  if (c.holding)
    return c.reason + '. The steering reference returns to centre while the truck holds.';
  if (c.turn === 'Straight')
    return Math.abs(c.error) < 0.0005
      ? 'The target is straight ahead. The controller requests centred wheels.'
      : 'The target is slightly ' +
          axis(c.error) +
          '. The request is below the 2.005° turn threshold, so the controller labels this correction Straight.';
  return (
    (c.error > 0 ? 'Positive' : 'Negative') +
    ' error puts the target ' +
    n(Math.abs(c.error), 3) +
    '° to the ' +
    axis(c.error) +
    '. The requested wheel angle crosses the 2.005° turn threshold.'
  );
}
export function describeFrame(f, stage, mode) {
  const c = f.control,
    o = c.obs,
    s = o.evidence,
    v = c.actuation,
    h = f.mechanism,
    b = h.hoist,
    w = h.wheel,
    p = f.after,
    r = s.example;
  const motor = v.servo,
    dt = c.dt;
  const drive = mode === 'drive',
    lift = mode === 'lift';
  const result = (title, why, rows, proof) => ({ title, why, rows, proof });
  if (c.dock) {
    const d = c.dock;
    return [
      result(
        'Read apron sensors',
        'GPS gives the rear position relative to the bay. Rear LiDAR measures obstacles independently.',
        [
          ['Rear beam', m(d.rear)],
          ['Rear reference', m(d.referenceGap)],
          ['Lateral error', m(d.lateral)],
          ['Heading error', deg(d.skew * D)],
        ],
        'dock',
      ),
      result(
        'Check apron clearance',
        d.blocked ||
          'The controller checks the reservation, alignment and travel direction before enabling motion.',
        [
          ['Reservation', d.granted ? 'Granted' : 'Waiting'],
          ['Aligned', d.aligned ? 'Yes' : 'No'],
          ['Scan', s.quality],
          ['Reverse minimum', '1.60 m'],
        ],
        'dock',
      ),
      result(
        c.reason,
        'A stop precedes reverse. The speed target falls with distance to the selected mark.',
        [
          ['Gear', c.gear],
          ['Remaining', m(d.remaining)],
          ['Target', speed(c.target)],
          ['Applied brake', pct(c.brake)],
        ],
        'dock',
      ),
      result(
        'Apply signed travel',
        'The motors supply wheel force. Reverse changes the sign of integrated travel.',
        [
          ['Force', n(v.tractiveN / 1000) + ' kN'],
          ['Brake', bar(v.brakeBar)],
          ['Movement', mm(f.travel * (c.gear === 'R' ? -1 : 1))],
        ],
        'actuator',
      ),
      result(
        'Check the docking mark',
        'The controller requires a complete stop and a rear reference within 15 mm of the 0.60 m mark.',
        [
          ['Rear reference', m(p.y - 32 * Math.sin(p.a) - 1152, 4)],
          ['Speed', speed(p.speed)],
          ['Docked', p.docked ? 'Yes' : 'No'],
        ],
        'dock',
      ),
    ][stage];
  }
  const close = Boolean(o.obstacle);
  const speedCause =
    c.holding || o.noRoute
      ? c.reason + '.'
      : close
        ? s.quality === 'Lost'
          ? 'The scan was lost. The controller requests a stop.'
          : 'An unexpected return overlaps the planned path. The nearest forward candidate is ' +
            m(s.range) +
            ' away, inside the 20.60 m stop threshold.'
        : c.limiting + ' sets the lowest speed limit. ' + c.reason + '.';
  const forcing = c.holding || o.noRoute || close;
  const stop = c.target === 0 && o.speed === 0;
  const dir = b.flow > 0 ? 'Raising' : b.flow < 0 ? 'Lowering' : p.bed ? 'Holding' : 'Bed down';
  if (stage === 0) {
    if (lift)
      return result(
        'Read the hoist sensors',
        'The unloading sequence needs a truck stopped at the dumping bay. The controller uses the measured stroke from the previous step.',
        [
          [
            'Station',
            f.target === 'dump' && !f.path.length
              ? 'Dumping bay'
              : f.target === 'dump'
                ? 'En route'
                : 'Away from bay',
          ],
          ['Encoder speed', speed(o.speed)],
          ['Previous bed angle', bearing(f.bedBefore * 48)],
          ['Previous stroke', mm(b.before)],
          ['Load before step', n(f.cargoBefore * h.capacity) + ' t'],
        ],
        'input',
      );
    if (drive)
      return result(
        'Measure speed and range',
        'The encoder supplies wheel speed. The forward LiDAR and radar cast rays into the mine. Each scan is retained between 20 Hz samples.',
        [
          ['Encoder · angular speed', n(o.chassis.wheelRate, 4) + ' rad/s'],
          [
            'Radius × angular speed',
            n(o.chassis.radius) +
              ' × ' +
              n(o.chassis.wheelRate, 4) +
              ' = ' +
              n(o.speed / 10, 4) +
              ' m/s',
          ],
          ['LiDAR / radar · centre', n(s.central.front) + ' / ' + n(s.central.radar) + ' m'],
          ['Scan age', n(f.scanAge * 1000) + ' ms'],
          ['Forward beams tested', String(s.compared)],
        ],
        'input',
      );
    return result(
      'Locate the truck',
      'GPS converts the simulated position to latitude and longitude. Guidance converts this fix back to map coordinates. The IMU supplies yaw.',
      [
        ['GPS latitude', n(o.gps.lat, 7) + '° N'],
        ['GPS longitude', n(o.gps.lon, 7) + '° E'],
        ['East / south', n(o.x / 10, 3) + ' / ' + m(o.y, 3)],
        ['IMU heading', bearing(o.heading)],
        ['Wheel angle sensor', deg(o.steer * D, 3)],
      ],
      'input',
    );
  }
  if (stage === 1) {
    if (lift)
      return result(
        'Check lift permission',
        b.permit
          ? 'The truck is stationary at its unloading point. A timed angle reference sets the desired position.'
          : 'The hoist is idle. Lift is enabled only during the unloading sequence.',
        [
          ['Speed = 0', o.speed === 0 ? 'Yes' : 'No'],
          ['Route complete', f.path.length ? 'No' : 'Yes'],
          ['Dump command', b.permit ? 'Enabled' : 'Inactive'],
          ['Time into sequence', b.permit ? n(f.wait + dt, 3) + ' s' : '—'],
          ['Angle reference', bearing(48 * b.reference)],
        ],
        'actuator',
      );
    if (drive)
      return result(
        close ? 'Why a stop was requested' : 'Check the road ahead',
        'A candidate must hit inside ±1.70 m and arrive over 0.50 m before the mapped wall. The truck checks path overlap separately from range.',
        [
          [
            r.key === 'radar' ? 'Radar beam #' + r.index : 'LiDAR beam #' + r.index,
            m(r.distance, 3) + (r.hit ? ' hit' : ' limit'),
          ],
          ['Wall or range limit', m(r.expected, 3)],
          ['Early by / lateral offset', m(r.expected - r.distance, 3) + ' / ' + m(r.side, 3)],
          ['Candidates / path overlap', s.candidates + ' / ' + (s.inPath ? 'Yes' : 'No')],
          [
            'Nearest forward candidate',
            s.range === null
              ? 'None'
              : m(s.range, 3) + ' ' + (s.range < 206 ? '<' : '≥') + ' 20.60 m',
          ],
        ],
        'perception',
      );
    return result(
      c.holding ? 'Hold position' : 'Find the target ahead',
      c.holding
        ? c.reason + '. No waypoint is being pursued.'
        : 'The route planner supplies a path. Guidance samples it ahead of the truck, then measures the straight-line distance to that point.',
      [
        ['Speed from encoder', n(o.speed / 10, 3) + ' m/s'],
        [
          'Path preview',
          c.holding ? 'Inactive' : '3.20 + 0.14 × ' + n(o.speed / 10, 3) + ' = ' + m(c.preview, 3),
        ],
        ['Target east / south', c.holding ? '—' : n(c.goal.x / 10, 3) + ' / ' + m(c.goal.y, 3)],
        ['Δ east / south', n(c.dx / 10, 3, true) + ' / ' + n(c.dy / 10, 3, true) + ' m'],
        ['Distance √(ΔE² + ΔS²)', m(c.lookahead, 4)],
        ['Bearing from north', c.holding ? '—' : 'atan2(ΔE, −ΔS) = ' + bearing(c.bearing)],
      ],
      'control',
    );
  }
  if (stage === 2) {
    if (lift)
      return result(
        dir + ' · lift command',
        b.permit
          ? 'The hinge geometry converts the angle target to a stroke. The controller asks for enough oil to close the gap in one step.'
          : 'The pump is off. Select Dump cycle to inspect the stroke calculation.',
        [
          ['Bed request', bearing(b.reference * 48)],
          ['Target − previous stroke', mm(b.target - b.before)],
          ['Combined piston area', '2 × 0.012 m²'],
          ['Flow limit', '±4,320 L/min'],
          ['Valve command', pct(b.valve)],
          ['Net flow', n(b.flow, 2) + ' L/min'],
        ],
        'actuator',
      );
    if (drive) {
      const limits = Object.entries(c.limits).map(([k, x]) => [
        k + (c.limiting === k ? ' · lowest' : ''),
        Number.isFinite(x) ? speed(x) : 'No leader',
      ]);
      return result(
        stop
          ? 'Why hold the brake?'
          : c.brake > 0
            ? 'Why brake?'
            : c.throttle > 0
              ? 'Why accelerate?'
              : 'Why maintain speed?',
        speedCause + (stop ? ' Holding pressure keeps the truck at rest.' : ''),
        [
          ...(forcing
            ? [
                ['Override', c.limiting + ' → 0 km/h'],
                ['Speed before', speed(o.speed, 3)],
              ]
            : limits),
          ['Target − speed', n((c.target - o.speed) / 10, 4, true) + ' m/s'],
          ['Speed gap ÷ Δt, limited', n(c.effort / 10, 3, true) + ' m/s²'],
          ['Throttle / brake', pct(c.throttle) + ' / ' + pct(c.brake)],
        ],
        'control',
      );
    }
    return result(
      c.holding
        ? 'Why centre the wheels?'
        : c.turn === 'Straight'
          ? 'Why straight?'
          : 'Why turn ' + c.turn.toLowerCase() + '?',
      turnReason(c),
      c.holding
        ? [
            ['Vehicle speed', speed(o.speed)],
            ['Wheel angle before', deg(o.steer * D, 3)],
            ['Turn calculation', 'Inactive during hold'],
            ['Steering command', '0.00°'],
            ['Brake command', pct(c.brake)],
          ]
        : [
            ['Bearing − IMU', bearing(c.bearing) + ' − ' + bearing(o.heading)],
            ['Wrapped error α', deg(c.error, 3)],
            ['Target distance d', m(c.lookahead, 3)],
            ['Pure pursuit · L = 3.80 m', 'atan2(2L sin α, d)'],
            [
              'Substitute values',
              'atan2(' + n(7.6 * Math.sin(c.error / D), 4) + ', ' + n(c.lookahead / 10, 4) + ')',
            ],
            [
              'Request · ±49.27° limit',
              (c.rawSteer !== c.steer ? deg(c.rawSteer * D, 3) + ' → ' : '') + deg(c.steer * D, 3),
            ],
          ],
      'control',
    );
  }
  if (stage === 3) {
    if (lift)
      return result(
        'Move both cylinders',
        b.flow < 0
          ? 'The valve returns oil to the tank. The pump stays off during gravity lowering.'
          : 'The pump supplies 1.8 litres per revolution. Flow over the step changes both cylinder lengths and rotates the bed.',
        [
          ['Pump motor', rpm(b.rpm)],
          ['Valve opening', pct(b.valve)],
          ['Volume · flow × Δt ÷ 60', n((b.flow * dt) / 60, 5, true) + ' L'],
          ['Travel · volume ÷ area', mm(b.stroke - b.before)],
          ['Stroke per side', mm(b.stroke)],
          ['Actual bed angle', bearing(p.bed * 48)],
        ],
        'actuator',
      );
    if (drive)
      return result(
        v.brake ? 'Apply brake pressure' : 'Drive the rear wheels',
        v.brake
          ? 'Brake demand overrides traction. Each percent requests 1.2 bar. Pressure produces torque on all ' +
              designs[h.kind].axles * 2 +
              ' wheels.'
          : 'Two rear motors share tractive effort through 18 to 1 gearing. Their combined force changes speed for this frame.',
        [
          ['Throttle / brake', pct(c.throttle) + ' / ' + pct(c.brake)],
          ['Motor torque · each', n(v.motorNm) + ' N·m'],
          ['Brake valve', bar(v.brakeBar)],
          ['Brake torque · each', n(v.brakeNm) + ' N·m'],
          ['Drive − brake force', n(v.tractiveN, 1) + ' − ' + n(v.brakeN, 1) + ' N'],
          ['Net force ÷ ' + n(v.mass, 0) + ' kg', n((v.drive - v.braking) / 10, 3, true) + ' m/s²'],
        ],
        'actuator',
      );
    return result(
      'Move the steering rack',
      'A 16 to 1 servo responds to the angle error over a 0.10 s time constant. The rate is limited to ±38.4 rad/s at the motor.',
      [
        ['Target − wheel angle', deg(c.steer * D, 3) + ' − (' + deg(o.steer * D, 3) + ')'],
        ['Motor error · gap × 16', n(motor.shaftTarget - motor.shaftBefore, 5, true) + ' rad'],
        ['Error ÷ 0.10 s, limited', n(motor.shaftRate, 4, true) + ' rad/s'],
        ['Shaft rotation · rate × Δt', deg((motor.shaftAfter - motor.shaftBefore) * D, 4)],
        ['Wheel step · shaft ÷ 16', deg(v.change * D, 4)],
        ['Applied to front wheels', deg(p.steer * D, 4)],
      ],
      'actuator',
    );
  }
  const turnDelta = (c.deltaYaw || 0) * D;
  if (lift)
    return result(
      'Measure the bed position',
      'The next lift calculation reads this new stroke. Propulsion stays inhibited while the bed is up.',
      [
        ['Previous angle', bearing(f.bedBefore * 48)],
        ['Measured stroke', mm(b.stroke)],
        ['New angle', bearing(p.bed * 48)],
        ['Payload remaining', n(p.cargo * h.capacity) + ' t'],
        ['Traction per motor', n(v.motorNm) + ' N·m'],
      ],
      'feedback',
    );
  if (drive)
    return result(
      'Read the resulting speed',
      f.stopLatch
        ? 'The station boundary latches speed to zero after the last movement.'
        : 'The model integrates net acceleration over one step and floors speed at zero. The encoder reads the resulting wheel rate.',
      [
        ['Speed before', speed(o.speed, 4)],
        ['Acceleration × Δt', n(((v.drive - v.braking) * dt) / 10, 5, true) + ' m/s'],
        ['New speed', speed(p.speed, 4)],
        ['Wheel rotation', rpm(w.rpm)],
        ['Encoder total', w.count + ' pulses'],
        ['Travel', n(f.travel * 1000, 3) + ' mm'],
      ],
      'feedback',
    );
  return result(
    'Integrate the turn',
    'The measured wheel angle and distance determine the change in heading. The map supplies the target. The motion model computes the new position.',
    [
      ['Travel · speed × Δt', n(f.travel * 1000, 3) + ' mm'],
      ['Applied wheel angle δ', deg(p.steer * D, 4)],
      ['Δ yaw · travel × tan δ ÷ L', deg(turnDelta, 6)],
      ['Midpoint heading', bearing((o.heading + turnDelta / 2 + 360) % 360)],
      ['New east / south', n(p.x / 10, 4) + ' / ' + m(p.y, 4)],
      ['New heading', bearing(heading(p))],
    ],
    'motion',
  );
}
