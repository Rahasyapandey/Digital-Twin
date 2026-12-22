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
export const faults = {
  tire: {
    name: 'Tyre leak',
    icon: 'circle-dot',
    key: 'fl',
    rate: 0.019,
    warn: 0.16,
    stop: 0.32,
    desc: 'Pressure drops and tyre heat rises. Speed is limited before the truck stops.',
    service: 'Inspect the selected tyre and simulate a wheel replacement.',
  },
  heat: {
    name: 'Cooling failure',
    icon: 'thermometer',
    key: 'coolant',
    rate: 1.95,
    warn: 13,
    stop: 32,
    desc: 'Coolant and oil heat up. Available engine power falls, then travel stops.',
    service: 'Inspect the cooling circuit and restore coolant flow.',
  },
  pump: {
    name: 'Hydraulic leak',
    icon: 'droplets',
    key: 'hyd',
    rate: 7,
    warn: 45,
    stop: 110,
    desc: 'Line pressure falls. The hoist slows, then loading and tipping are inhibited.',
    service: 'Inspect the hydraulic line and pump. Restore pressure before lifting.',
  },
  brakes: {
    name: 'Brake overheating',
    icon: 'disc-3',
    key: 'brake',
    rate: 8,
    warn: 55,
    stop: 132,
    desc: 'Disc temperature rises. Estimated stopping distance grows and a hold follows.',
    service: 'Inspect brake cooling and disc condition.',
  },
  bearing: {
    name: 'Bearing wear',
    icon: 'activity',
    key: 'vib',
    rate: 0.42,
    warn: 3,
    stop: 7,
    desc: 'Vibration and hub temperature rise. Driveline protection slows and stops travel.',
    service: 'Inspect the driven axle and replace the simulated bearing.',
  },
  radar: {
    name: 'Radar outage',
    icon: 'radar',
    key: 'radar',
    desc: 'Front radar drops offline. LiDAR takes over at reduced speed. Dual loss stops travel.',
    service: 'Run a radar link check and restore the sensor.',
  },
  dust: {
    name: 'LiDAR obscured',
    icon: 'cloud-fog',
    key: 'visibility',
    desc: 'Front LiDAR range falls to 8.2 m. Radar provides redundancy at reduced speed.',
    service: 'Clean the simulated LiDAR window and check returns.',
  },
};
const catalog = {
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
  drive: 'In transit',
  brake: 'Braking',
  blocked: 'Blocked',
  replan: 'Bypass',
  align: 'Aligning',
  ready: 'Ready to load',
  loading: 'Loading',
  tip: 'Unloading',
  lower: 'Lowering bed',
  complete: 'Returned',
};
export const locations = { start: 'Start bay', load: 'Loading bay', dump: 'Crusher' };
export function format(c, v) {
  return Number.isFinite(v) ? v.toFixed(c.digits) : 'Offline';
}
export const clock = (t) =>
  [Math.floor(t / 3600), Math.floor(t / 60) % 60, Math.floor(t) % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
