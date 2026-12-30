export const profiles = [
  {
    id: 'HT-01',
    name: 'Rigid haul truck',
    cap: 90,
    color: 0xffad13,
    axles: 2,
    psi: 104,
    max: 52,
    power: 820,
    fill: 0.93,
  },
  {
    id: 'HT-02',
    name: 'Articulated hauler',
    cap: 45,
    color: 0xf56221,
    axles: 3,
    psi: 88,
    max: 48,
    power: 410,
    fill: 0.86,
  },
  {
    id: 'HT-03',
    name: 'Low-profile dumper',
    cap: 32,
    color: 0xdce3ec,
    axles: 2,
    psi: 94,
    max: 45,
    power: 325,
    fill: 0.91,
  },
];
profiles.forEach((p, i) => (p.kind = i));
for (const [i, kind, color] of [
  [4, 0, 0x41baae],
  [5, 1, 0x45a1ee],
  [6, 2, 0xe78442],
  [7, 0, 0xd6d052],
]) {
  profiles.push({ ...profiles[kind], id: 'HT-0' + i, color });
}
export const wheels = {
  fl: 'Front left',
  fr: 'Front right',
  ml: 'Middle left',
  mr: 'Middle right',
  rl: 'Rear left',
  rr: 'Rear right',
};
export function wheelIds(p) {
  return Object.keys(wheels).filter((k) => p.axles === 3 || k[0] !== 'm');
}
const catalog = {
  GPS: [
    ['gpsLat', 'GPS latitude', '° N', 6],
    ['gpsLon', 'GPS longitude', '° E', 6],
    ['goalLat', 'Destination latitude', '° N', 6],
    ['goalLon', 'Destination longitude', '° E', 6],
  ],
  Control: [
    ['speedRef', 'Target speed', 'km/h'],
    ['steerRef', 'Commanded steering', '°'],
    ['throttle', 'Throttle command', '%'],
    ['brakeCmd', 'Brake command', '%'],
    ['bearing', 'Waypoint bearing', '°'],
    ['error', 'Bearing error', '°'],
    ['track', 'Cross-track error', 'm', 2],
    ['gap', 'Lead truck gap', 'm'],
    ['remaining', 'Distance to planned stop', 'm'],
    ['blocked', 'Path blocked', 'flag', 0],
    ['imu', 'IMU input heading', '°'],
    ['encoder', 'Speed input', 'km/h'],
  ],
  Motion: [
    ['speed', 'Ground speed', 'km/h'],
    ['wheel', 'Wheel speed', 'rpm', 0],
    ['accel', 'Acceleration', 'm/s²', 2],
    ['yaw', 'Yaw rate', '°/s'],
    ['heading', 'Heading', '°'],
    ['steer', 'Steering angle', '°'],
    ['distance', 'Trip distance', 'm'],
    ['stopDist', 'Stop estimate', 'm'],
  ],
  Powertrain: [
    ['rpm', 'Engine speed', 'rpm', 0],
    ['load', 'Engine load', '%'],
    ['coolant', 'Coolant temperature', '°C'],
    ['oil', 'Oil pressure', 'bar', 2],
    ['oilT', 'Oil temperature', '°C'],
    ['exhaust', 'Exhaust temperature', '°C'],
    ['fuel', 'Fuel level', '%', 2],
    ['flow', 'Fuel rate', 'L/h'],
    ['battery', 'Bus voltage', 'V', 2],
    ['torque', 'Shaft torque', 'N·m', 0],
  ],
  Chassis: [
    ['brake', 'Brake temperature', '°C'],
    ['brakeP', 'Brake pressure', 'bar'],
    ['vib', 'Axle vibration', 'mm/s', 2],
    ['hub', 'Hub temperature', '°C'],
    ['suspension', 'Suspension pressure', 'bar'],
  ],
  Payload: [
    ['payload', 'Payload', 't'],
    ['util', 'Capacity used', '%'],
    ['bed', 'Bed angle', '°'],
    ['hyd', 'Hydraulic pressure', 'bar'],
    ['hydT', 'Hydraulic temperature', '°C'],
    ['lift', 'Cylinder travel', 'mm', 0],
  ],
  Perception: [
    ['radar', 'Radar signal', 'dB'],
    ['radarD', 'Front radar clearance', 'm'],
    ['visibility', 'LiDAR range limit', 'm'],
    ['lidar', 'Front LiDAR clearance', 'm'],
    ['rear', 'Rear LiDAR clearance', 'm'],
    ['returns', 'LiDAR returns', 'rays', 0],
  ],
};
export function channels(p) {
  const list = Object.entries(catalog).flatMap(([group, rows]) =>
    rows.map(([id, name, unit, digits = 1]) => ({ id, name, unit, digits, group })),
  );
  for (const id of wheelIds(p))
    for (const temp of [false, true])
      list.push({
        id: id + (temp ? 'T' : ''),
        name: wheels[id] + ' tyre ' + (temp ? 'temperature' : 'pressure'),
        unit: temp ? '°C' : 'psi',
        group: 'Tyres',
        digits: 1,
      });
  return list;
}
export const phase = {
  workshop: 'Workshop',
  held: 'Holding',
  parking: 'Pulling off',
  parked: 'Parked',
  merge: 'Merging',
  drive: 'In transit',
  brake: 'Braking',
  blocked: 'Blocked',
  replan: 'Bypass',
  align: 'Aligning',
  ready: 'Ready to load',
  loading: 'Loading',
  dumpBay: 'Bay approach',
  select: 'Selecting reverse',
  reverse: 'Reversing',
  docked: 'Bay aligned',
  dumpHold: 'Bay hold',
  tip: 'Unloading',
  lower: 'Lowering bed',
  complete: 'Returned',
  offDuty: 'Off shift',
};
export const locations = {
  start: 'Workshop',
  merge: 'Return junction',
  A: 'Rim entry',
  B: 'Rim exit',
  load: 'Excavation',
  dump: 'Dumping bay',
  plant: 'Coal wash plant',
  north: 'North bay',
  east: 'East bay',
  south: 'South bay',
  west: 'West bay',
};
export function format(c, v) {
  return Number.isFinite(v) ? v.toFixed(c.digits) : c.id === 'gap' ? 'Clear' : 'Offline';
}
export const clock = (t) =>
  [Math.floor(t / 3600), Math.floor(t / 60) % 60, Math.floor(t) % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
