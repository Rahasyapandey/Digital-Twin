import * as T from 'three';
import { group, box, cyl, rod, pipe, sign, batch, solid, pi } from './equipment.js';
import { stops } from '../../world/route-map.js';
const beam = 0x354554,
  blue = 0x2c657c,
  pale = 0xaabbae,
  deck = 0x697b81,
  gold = 0xffb72d,
  coal = 0x23272c,
  mud = 0x895b40,
  mist = 0xe3e6df;
// The pad is east of the live lane. Discharge crosses a flush inlet grating.
// The two outlets represent dry solids only. Water is a visual cue.
export function washery(parent, point) {
  const root = group(parent),
    g = group(root);
  root.position.copy(point(stops.plant.x, stops.plant.y));
  box(g, 19, -0.44, -2, 32, 0.94, 37, 0xada599);
  box(g, 0, 0.122, -3.8, 5.4, 0.04, 2.85, coal);
  for (let i = -10; i <= 10; i++) box(g, i * 0.245, 0.164, -3.8, 0.075, 0.055, 2.85, deck);
  for (const s of [-1, 1]) {
    box(g, s * 2.8, 0.135, -1, 0.12, 0.044, 18, mist);
    for (let i = 0; i < 12; i++)
      box(g, s * 3.28, 0.225, -9 + i * 0.94, 0.42, 0.43, 0.93, i % 2 ? gold : coal);
    box(g, 0, 0.165, -3.8 + s * 1.43, 5.4, 0.05, 0.14, gold);
  }
  function rail(x, y, z, len, turn = 0) {
    const r = group(g, x, y, z);
    r.rotation.y = turn;
    for (const h of [0.51, 1]) box(r, 0, h, 0, len, 0.061, 0.061, gold);
    const count = Math.ceil(len / 1.6);
    for (let i = 0; i <= count; i++) box(r, len * (i / count - 0.5), 0.5, 0, 0.07, 1, 0.07, gold);
    batch(r);
  }
  // Steel framing, wash screen, corrugated cladding, inspection galleries.
  for (const x of [14.3, 21.7])
    for (const z of [-10, -3]) {
      box(g, x, 0.3, z, 1.08, 0.65, 1.08, 0x8c8983);
      box(g, x, 5.8, z, 0.44, 11, 0.44, beam);
      for (const y of [1.1, 4.55, 9.05]) rod(g, [x, y, z], [36 - x, y + 3, z], 0.091, deck);
    }
  for (const y of [4.4, 9.1, 12.4]) {
    box(g, 18, y, -6.5, 9, 0.34, 8.35, beam);
    for (const x of [13.65, 22.35]) box(g, x, y, -6.5, 0.18, 0.24, 8.5, gold);
    rail(18, y + 0.13, -2.41, 8.9);
    rail(22.45, y + 0.13, -6.5, 8.1, pi / 2);
  }
  box(g, 18, 10.72, -6.5, 7.7, 3.16, 7.25, blue);
  for (let i = 0; i < 24; i++) {
    box(g, 14.26 + i * 0.324, 10.77, -2.84, 0.063, 3.16, 0.07, 0x437b91);
    box(g, 14.1, 10.77, -10 + i * 0.304, 0.085, 3.16, 0.069, 0x437b91);
  }
  box(g, 18, 11.07, -2.7, 6.99, 1.53, 0.21, 0x172b3a);
  sign(g, 'COAL WASH', 18, 11.07, -2.578, 6.87, 1.47);
  for (let i = 0; i < 3; i++) {
    const x = 15.7 + i * 2.32;
    cyl(g, x, 13, -7, 0.79, 1.18, pale, 'y');
    cyl(g, x, 13.64, -7, 0.89, 0.18, deck, 'y');
    cyl(g, x, 6.7, -6.8, 1.1, 2.35, blue, 'y');
    cyl(g, x, 4.91, -6.8, 1.1, 1.3, pale, 'y', 16, 0.28);
    pipe(
      g,
      [
        [x, 7.8, -6.8],
        [x, 8.57, -6.8],
        [x, 8.56, -4],
        [x, 8.6, -3.36],
        [x, 6.15, -3.34],
        [x, 5.05, -4],
      ],
      0.128,
      gold,
    );
  }
  // Thickener and service tanks.
  for (const x of [25.7, 31]) {
    const z = -12;
    cyl(g, x, 4.28, z, 2.23, 8.5, pale, 'y', 36);
    cyl(g, x, 8.81, z, 0.6, 0.57, deck, 'y', 36, 2.24);
    for (const h of [0.45, 2.8, 5.25, 7.8]) cyl(g, x, h, z, 2.29, 0.17, blue, 'y', 36);
    pipe(
      g,
      [
        [x, 9.07, z],
        [x, 9.83, z],
        [x, 9.85, -9.11],
        [x, 8.4, -9.02],
        [x, 2.1, -9.02],
        [x, 0.97, -8.9],
        [20, 0.98, -6.91],
      ],
      0.132,
      blue,
    );
  }
  const basin = [11, 2.4, 7.5];
  cyl(g, 11, 1.13, 7.5, 4.79, 2.22, blue, 'y', 48);
  cyl(g, 11, 2.24, 7.5, 4.59, 0.09, 0x40959d, 'y', 48);
  for (let i = 0; i < 24; i++) {
    const a = (i * pi) / 12;
    rail(11 + 4.72 * Math.sin(a), 2.26, 7.5 + 4.72 * Math.cos(a), 1.25, a);
  }
  const rake = group(root, ...basin);
  box(rake, 0, 0.31, 0, 9.46, 0.27, 0.44, pale);
  cyl(rake, 0, 0.38, 0, 0.6, 1.06, beam, 'y');
  pipe(
    g,
    [
      [11, 2.5, 4.8],
      [11, 3.8, 4.8],
      [11, 3.97, 1.55],
      [15.33, 3.96, -0.5],
      [15.4, 3.4, -4.9],
    ],
    0.19,
    blue,
  );
  // The inlet belt and both product belts have different slopes.
  const belts = [];
  function conveyor(a, b, color) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2],
      len = Math.hypot(dx, dy, dz);
    const belt = group(g, ...a);
    belt.rotation.order = 'YXZ';
    belt.rotation.y = Math.atan2(dx, dz);
    belt.rotation.x = -Math.asin(dy / len);
    box(belt, 0, -0.16, len / 2, 1.54, 0.3, len, coal);
    for (const s of [-1, 1]) {
      box(belt, s * 0.87, -0.28, len / 2, 0.16, 0.61, len, deck);
      box(belt, s * 0.87, 0.055, len / 2, 0.22, 0.12, len, gold);
      for (let i = 0.42; i < len; i += 1.66) box(belt, s * 0.87, -0.72, i, 0.125, 0.7, 0.139, beam);
    }
    for (let i = 0.32; i < len; i += 1.66) cyl(belt, 0, -0.59, i, 0.22, 1.76, beam, 'x', 12);
    for (const k of [0.36, 0.79]) {
      const x = a[0] + dx * k,
        y = a[1] + dy * k - 0.67,
        z = a[2] + dz * k;
      if (y > 0) box(g, x, y / 2, z, 0.34, y, 0.34, beam);
    }
    batch(belt);
    const chunks = Array.from({ length: 24 }, (_, i) =>
      solid(
        belt,
        new T.DodecahedronGeometry(0.15 + (i % 3) * 0.042),
        color,
        ((i % 3) - 1) * 0.41,
        0.15,
        0,
      ),
    );
    belts.push({ len, chunks });
  }
  conveyor([3.24, 0.73, -3.8], [15.2, 8.27, -5.4], coal);
  conveyor([20.55, 3.56, -5.05], [28.3, 6.03, 3.71], coal);
  conveyor([18.2, 3.35, -4.55], [20.8, 4.58, 9.4], mud);
  for (let i = 0; i < 19; i++) box(g, 13, 0.28 + i * 0.23, -10 + i * 0.34, 1.28, 0.18, 0.39, deck);
  for (const x of [12.38, 13.62]) rod(g, [x, 1.21, -10], [x, 5.45, -3.73], 0.055, gold);
  batch(g);
  const heaps = [
    [28.3, 3.71, coal, 'Clean coal'],
    [20.8, 9.4, mud, 'Rejects'],
  ].map(([x, z, c, label]) => {
    const pile = group(root, x, 0.06, z);
    for (let i = 0; i < 65; i++) {
      const a = i * 2.4,
        r = 3.6 * Math.sqrt(i / 65);
      const m = solid(
        pile,
        new T.DodecahedronGeometry(0.83 + (i % 5) * 0.067),
        c,
        r * Math.cos(a),
        3.45 - 0.87 * r,
        r * Math.sin(a),
      );
      m.rotation.set(i, i * 0.17, 0);
    }
    batch(pile);
    for (const s of [-1, 1]) box(root, x + s * 1.56, 0.67, z + 4.93, 0.092, 1.34, 0.1, deck);
    sign(root, label.toUpperCase(), x, 1.49, z + 4.94, 4.56, 1);
    return pile;
  });
  const outlets = heaps.map((pile, j) =>
    Array.from({ length: 13 }, (_, i) =>
      solid(root, new T.DodecahedronGeometry(0.1 + 0.025 * (i % 3)), j ? mud : coal),
    ),
  );
  const stream = Array.from({ length: 23 }, () =>
    solid(root, new T.DodecahedronGeometry(0.235), coal),
  );
  return (f) => {
    const p = f.plant;
    const r = f.assets
      .find((a) => a.run.truck.target === 'plant' && a.run.truck.docked)
      ?.frames.at(-1);
    stream.forEach((m, i) => {
      m.visible = !!r && r.after.cargo < r.cargoBefore;
      const t = (i * 0.179 + f.ticks / 23) % 1;
      m.position.set(
        1.15 * Math.sin(i * 7),
        0.28 + 2.1 * (1 - t * t),
        -3.1 - 0.73 * t + 0.31 * Math.cos(i),
      );
    });
    rake.rotation.y = p.processed * 0.23;
    for (const { len, chunks } of belts)
      chunks.forEach((m, i) => {
        m.visible = p.rate > 0;
        m.position.z = ((i * len) / chunks.length + p.processed * 1.52) % len;
      });
    heaps.forEach((heap, i) => {
      const mass = i ? p.reject : p.clean;
      heap.visible = mass > 0;
      heap.scale.setScalar(Math.min(i ? 0.84 : 1, Math.cbrt(mass / 105)));
      outlets[i].forEach((m, k) => {
        m.visible = p.rate > 0;
        const q = (k * 0.23 + f.ticks / 47) % 1;
        const y = i ? 4.58 : 6.03;
        m.position.set(
          heap.position.x + 0.38 * Math.cos(6 * k),
          y - (y - heap.scale.y * 4) * q * q,
          heap.position.z + 0.32 * Math.sin(k * 7),
        );
      });
    });
  };
}
