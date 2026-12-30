import * as T from 'three';
import {
  V,
  pi,
  group,
  solid,
  box,
  cyl,
  profile,
  rod,
  pipe,
  stretch,
  batch,
  sign,
} from './equipment.js';
import { smooth, clamp } from '../../shared/math.js';
const amber = 0xf8ac1e,
  edge = 0xffc54c,
  steel = 0x565856,
  dark = 0x252a2c,
  rubber = 0x161c20,
  glass = 0x23485b,
  chrome = 0xcdd9db;
const ease = (t, a, b) => smooth(clamp((t - a) / (b - a)));
// The two throws share the same station clock as the bed's measured payload.
// Solve the planar linkage to keep the scoop above the selected truck.
export function digPose(wait, loading = true) {
  const t = loading ? Math.max(0, wait - 1) % 3 : 0;
  const swing = ease(t, 0.24, 1.32) - ease(t, 1.92, 2.92);
  const lift = ease(t, 0, 0.69) - ease(t, 2.34, 3);
  const tip = ease(t, 1.03, 1.42) - ease(t, 1.85, 2.22);
  const yaw = -0.16 + (Math.atan2(8.7, -5.55) + 0.16) * swing;
  const height = 2.32 + 3.88 * lift + 0.43 * Math.sin(pi * swing);
  // Keep the tooth edge over the bed as the bucket opens toward the truck.
  const curl = 0.05 - 0.82 * lift + 2.1 * tip;
  const toothOffset = -1.23 * Math.cos(curl) + 1.43 * Math.sin(curl);
  const reach = 7.62 + 2.35 * swing - 0.42 * Math.sin(pi * swing) - tip * toothOffset;
  const dx = reach - 0.76,
    dy = height - 2.57;
  const L = 7.02,
    S = 5.18,
    dist = Math.hypot(dx, dy);
  const boom = Math.atan2(dy, dx) + Math.acos((dist * dist + L * L - S * S) / (2 * dist * L));
  const stick = Math.atan2(dy - L * Math.sin(boom), dx - L * Math.cos(boom));
  const lip = reach + toothOffset;
  return {
    t,
    yaw,
    boom,
    stick,
    tip,
    height,
    reach,
    curl,
    lipX: lip * Math.cos(yaw),
    lipZ: -lip * Math.sin(yaw),
    lipY: height - 1.23 * Math.sin(curl) - 1.43 * Math.cos(curl),
  };
}
export function excavator(parent, point) {
  const root = group(parent),
    base = group(root),
    house = group(root),
    boom = group(house, 0.76, 2.57, 0),
    stick = group(boom, 7.02),
    bucket = group(stick, 5.18);
  root.position.copy(point(1194, 887, 0.03));
  base.rotation.y = -0.08;
  for (const s of [-1, 1]) {
    const z = s * 1.71;
    // Twin crawler frames with sprockets, support rollers and grouser shoes.
    box(base, 0, 0.69, z, 4.54, 1.15, 1.02, rubber, 0.13);
    for (const x of [-2.27, 2.27]) {
      cyl(base, x, 0.69, z, 0.601, 1.01, dark, 'z', 24);
      cyl(base, x, 0.69, z + s * 0.54, 0.48, 0.12, steel);
      cyl(base, x, 0.69, z + s * 0.61, 0.29, 0.08, amber);
      for (let i = 0; i < 10; i++)
        cyl(
          base,
          x + 0.38 * Math.cos((i * pi) / 5),
          0.69 + 0.38 * Math.sin((i * pi) / 5),
          z + s * 0.61,
          0.049,
          0.05,
          rubber,
        );
      for (let i = -4; i <= 4; i++) {
        const a = (i * pi) / 9,
          sign = Math.sign(x);
        const m = box(
          base,
          x + 0.62 * sign * Math.cos(a),
          0.69 + 0.62 * Math.sin(a),
          z,
          0.118,
          0.216,
          1.15,
          0x3d4141,
        );
        m.rotation.z = a * sign;
      }
    }
    for (let i = -7; i <= 7; i++)
      for (const level of [0.085, 1.29]) {
        box(base, i * 0.302, level, z, 0.28, 0.119, 1.16, 0x424749);
        box(base, i * 0.302, level + (level > 0.7 ? 0.083 : -0.06), z, 0.08, 0.058, 1.165, steel);
      }
    for (let j = -3; j <= 3; j++) {
      cyl(base, j * 0.49, 0.5, z + 0.535 * s, 0.213, 0.091, steel);
      cyl(base, j * 0.49, 0.5, z + 0.595 * s, 0.115, 0.039, dark);
    }
    box(base, 0, 0.9, z + 0.527 * s, 3.65, 0.24, 0.11, 0x60615b);
  }
  box(base, 0, 1.08, 0, 3.9, 0.53, 3.6, dark);
  cyl(base, 0, 1.51, 0, 1.65, 0.42, rubber, 'y', 40);
  cyl(base, 0, 1.72, 0, 1.68, 0.12, steel, 'y', 40);
  box(house, -0.61, 1.96, 0, 5.42, 0.43, 4.82, dark, 0.16);
  box(house, -2.42, 2.89, 0, 2.78, 1.84, 4.79, amber, 0.39);
  box(house, -2.55, 2.43, 0, 2.53, 0.37, 4.86, dark, 0.115);
  box(house, -1.6, 3.69, 0, 2.93, 0.54, 4.3, amber, 0.14);
  box(house, -0.21, 2.92, -1.45, 2.22, 1.52, 1.65, amber, 0.08);
  for (const s of [-1, 1]) {
    box(house, -1.87, 3.12, s * 2.37, 1.54, 0.82, 0.14, dark, 0.03);
    for (let i = 0; i < 8; i++)
      box(house, -1.87, 2.81 + i * 0.09, s * 2.463, 1.46, 0.034, 0.06, 0x586268);
    box(house, -2.51, 3.97, s * 1.03, 1.38, 0.07, 1.25, rubber);
    for (let i = 0; i < 9; i++)
      box(house, -3.1 + i * 0.147, 4.021, s * 1.03, 0.064, 0.041, 1.22, steel);
    for (let i = 0; i < 4; i++)
      box(house, -3.59, 2.14 + i * 0.09, s * 1.84, 0.11, 0.062, 0.53, 0xffe3a4);
    for (let j = 0; j < 4; j++)
      rod(
        house,
        [-3.29 + j * 0.73, 3.73, s * 1.94],
        [-3.29 + j * 0.73, 4.72, s * 1.94],
        0.029,
        dark,
      );
    for (const y of [4.28, 4.73])
      rod(house, [-3.32, y, s * 1.94], [-1.05, y, s * 1.94], 0.032, dark);
  }
  cyl(house, -1.31, 4.39, -1.31, 0.119, 1.16, dark, 'y');
  cyl(house, -1.31, 4.12, -1.31, 0.19, 0.65, steel, 'y');
  rod(house, [-1.31, 4.95, -1.31], [-1.57, 5.13, -1.31], 0.12, dark);
  sign(house, 'EX-01', -3.825, 3.2, 0, 2.42, 0.63).rotation.y = -pi / 2;
  // Glazed cab with a sloping windscreen, protective grille and access ladder.
  box(house, 0.8, 2.45, 1.49, 2.47, 0.77, 1.8, amber, 0.09);
  profile(
    house,
    [
      [-0.36, 2.83],
      [2.04, 2.83],
      [1.61, 4.95],
      [-0.36, 4.95],
    ],
    1.68,
    glass,
    1.49,
  );
  box(house, 0.64, 5.04, 1.49, 2.32, 0.18, 1.99, edge, 0.065);
  for (const z of [0.63, 2.35]) {
    for (const x of [-0.36, 0.49]) rod(house, [x, 2.75, z], [x, 5, z], 0.058, dark);
    rod(house, [2.05, 2.75, z], [1.61, 5, z], 0.062, dark);
    for (const y of [3.11, 4.81]) box(house, 0.7, y, z, 2.08, 0.068, 0.064, dark);
  }
  for (let i = 0; i < 6; i++)
    rod(house, [2.09, 2.92, 0.67 + i * 0.325], [1.7, 4.96, 0.67 + i * 0.325], 0.02, steel, 6);
  for (let i = 0; i < 5; i++) box(house, -0.57, 1.11 + i * 0.272, 2.47, 0.69, 0.072, 0.27, steel);
  for (const x of [-0.89, -0.24]) rod(house, [x, 0.92, 2.56], [x, 2.75, 2.56], 0.036, edge);
  for (const z of [1.05, 1.93]) {
    box(house, 1.85, 5.12, z, 0.32, 0.24, 0.36, dark);
    box(house, 2.024, 5.12, z, 0.028, 0.167, 0.25, 0xfff7d8);
  }
  cyl(house, -0.09, 5.24, 1.99, 0.094, 0.23, 0xff8c16, 'y');
  profile(
    boom,
    [
      [-0.24, -0.27],
      [0.28, -0.47],
      [2.67, 0.37],
      [3.2, 0.46],
      [6.88, -0.26],
      [7.25, -0.11],
      [7.22, 0.25],
      [3.61, 1.39],
      [2.76, 1.46],
      [-0.14, 0.36],
    ],
    0.74,
    amber,
  );
  profile(
    stick,
    [
      [-0.92, 0.29],
      [-0.82, -0.31],
      [0.11, -0.44],
      [4.99, -0.25],
      [5.38, 0.05],
      [5.26, 0.26],
      [2.92, 0.36],
      [0.15, 0.49],
    ],
    0.52,
    amber,
  );
  for (const s of [-1, 1]) {
    const plate = sign(boom, 'DIGITAL TWIN', 4.64, 0.62, 0.414 * s, 1.63, 0.387);
    plate.rotation.z = -0.253;
    if (s < 0) plate.rotateY(pi);
    for (const [parent, x, r] of [
      [boom, 0, 0.31],
      [stick, 0, 0.265],
      [bucket, 0, 0.2],
    ]) {
      cyl(parent, x, 0, s * 0.39, r, 0.21, steel);
      cyl(parent, x, 0, s * 0.512, r * 0.56, 0.07, edge);
    }
    for (let j = 0; j < 2; j++)
      pipe(
        boom,
        [
          [0.16, 0.28, s * 0.36],
          [2.85, 1.55, s * (0.16 + j * 0.095)],
          [3.48, 1.5, s * 0.25],
          [5.76, 0.83, s * 0.29],
          [6.92, 0.39, s * 0.28],
        ],
        0.034,
        dark,
      );
    pipe(
      stick,
      [
        [0, 0.35, 0.23 * s],
        [1.13, 0.49, 0.23 * s],
        [3.23, 0.43, 0.23 * s],
        [4.7, 0.28, 0.23 * s],
      ],
      0.032,
      dark,
    );
  }
  // Bucket side cutters, curved back, floor and replaceable teeth.
  const shell = [
    [0.32, 0.14],
    [0.82, -0.42],
    [0.83, -1.09],
    [0.39, -1.7],
    [-0.64, -1.74],
    [-1.24, -1.38],
    [-0.32, -0.54],
    [-0.28, -0.04],
  ];
  for (const s of [-1, 1]) profile(bucket, shell, 0.104, steel, s * 1.19);
  for (let i = 0; i < 5; i++) {
    const [x, y] = shell[i],
      [u, v] = shell[i + 1];
    box(
      bucket,
      (x + u) / 2,
      (y + v) / 2,
      0,
      Math.hypot(u - x, v - y) + 0.085,
      0.148,
      2.37,
      dark,
    ).rotation.z = Math.atan2(v - y, u - x);
  }
  for (let i = -3; i <= 3; i++)
    box(bucket, -1.23, -1.43, i * 0.35, 0.54, 0.159, 0.167, 0x94928b).rotation.z = -0.35;
  // Wear strips and cheek reinforcement on the scoop.
  for (const z of [-0.94, -0.48, 0, 0.48, 0.94]) {
    box(bucket, 0.907, -0.81, z, 0.07, 0.53, 0.079, steel);
    box(bucket, 0.656, -1.45, z, 0.079, 0.746, 0.079, steel).rotation.z = -0.624;
  }
  for (const s of [-1, 1]) {
    profile(
      bucket,
      [
        [-0.23, -0.41],
        [0.24, -0.14],
        [0.49, -0.66],
        [0.28, -1.22],
        [-0.45, -1.48],
        [-0.65, -1.21],
      ],
      0.065,
      dark,
      s * 1.27,
    );
    for (const x of [-0.38, -0.12, 0.14, 0.4])
      cyl(bucket, x, -1.37 + 0.54 * x, s * 1.28, 0.057, 0.12, chrome);
    box(house, -3.64, 2.86, 1.83 * s, 0.18, 0.2, 0.46, 0xa33d20, 0.052);
    for (let i = 0; i < 5; i++)
      box(house, -3.3 + 0.11 * i, 3.21, s * 2.399, 0.065, 0.47, 0.04, dark).rotation.z = -0.4;
  }
  const charge = group(bucket);
  for (let i = 0; i < 23; i++)
    solid(
      charge,
      new T.DodecahedronGeometry(0.25 + 0.045 * Math.cos(i)),
      0x343237,
      0.23 * Math.sin(i * 1.4) - 0.15,
      -1.14 + 0.17 * Math.cos(i * 9),
      0.87 * Math.sin(4 * i),
    );
  const stream = Array.from({ length: 36 }, (_, i) =>
    solid(root, new T.DodecahedronGeometry(0.085 + (i % 5) * 0.025), i % 2 ? 0x4b4746 : 0x2f3033),
  );
  for (const g of [house, base, boom, stick, bucket, charge]) batch(g);
  const joints = [];
  function ram(g, a, m, b) {
    const barrel = cyl(g, 0, 0, 0, 0.136, 1, edge, 'y'),
      shaft = cyl(g, 0, 0, 0, 0.087, 1, chrome, 'y'),
      collar = cyl(g, 0, 0, 0, 0.158, 0.21, dark, 'y');
    const from = V(...a),
      to = V(...b);
    joints.push(() => {
      const end = to.clone().applyQuaternion(m.quaternion).add(m.position);
      const split = from.clone().lerp(end, 0.57);
      stretch(barrel, from, split);
      stretch(shaft, split, end);
      collar.position.copy(split);
      collar.quaternion.copy(barrel.quaternion);
    });
  }
  for (const s of [-1, 1]) ram(house, [1.61, 2.31, s * 0.54], boom, [2.91, 0.57, 0.54 * s]);
  ram(boom, [3.31, 1.47, 0], stick, [-0.81, 0.39, 0]);
  ram(stick, [0.82, 0.48, 0], bucket, [0.47, 0.06, 0]);
  let previous = -1;
  return (truck) => {
    const wait = truck?.wait || 0;
    if (previous === wait) return;
    previous = wait;
    const p = digPose(wait, !!truck);
    house.rotation.y = p.yaw;
    boom.rotation.z = p.boom;
    stick.rotation.z = p.stick - p.boom;
    bucket.rotation.z = p.curl - p.stick;
    for (const drive of joints) drive();
    charge.visible = p.t > 0.18 && p.t < 1.85;
    charge.scale.y = 1 - 0.85 * Math.max(0, Math.min(1, (p.t - 1.35) * 2));
    charge.position.y = -1.48 * (1 - charge.scale.y);
    stream.forEach((piece, i) => {
      piece.visible = p.t > 1.35 && p.t < 1.85;
      if (!piece.visible) return;
      const phase = (p.t - 1.35) * 2;
      const drop = clamp((phase - (i % 13) * 0.046) / 0.43);
      piece.visible = drop > 0 && drop < 1;
      const offset = 0.89 * Math.sin(1.74 * i);
      piece.position.set(
        p.lipX + offset * Math.sin(p.yaw),
        p.lipY - (p.lipY - 2.9) * drop * drop,
        p.lipZ + offset * Math.cos(p.yaw) + 0.14 * Math.sin(6 * i),
      );
    });
  };
}
