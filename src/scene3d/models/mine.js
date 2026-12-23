import {
  resetMesh,
  rd,
  mul,
  quad,
  tri,
  blend,
  place,
  stripe,
  chunk,
  iron,
  cuboid,
  carbon,
  paint,
  black,
  beam,
  rod,
  identity,
  trim,
  box,
  steel,
  meshData,
} from '../geometry.js';
import { max, min, tau, cos, sin } from '../../shared/math.js';
import { edges, sample, spurs } from '../../world/route-map.js';

export function buildMine(roadAt) {
  const lamps = [];
  resetMesh(3492);
  // Form a continuous rock face along the footprint used for sensor ray casting.
  const cell = 7,
    rows = [];
  for (let y = -77; y < 850; y += cell) {
    const row = [];
    for (let x = -77; x < 1280; x += cell) {
      const fx = x + (rd() - 0.5) * 3,
        fy = y + (rd() - 0.5) * 3;
      const rock = !roadAt(fx, fy);
      row.push([fx, fy, rock ? 67 + rd() * 12 : -0.35]);
    }
    if (rows.length) {
      const prev = rows[rows.length - 1];
      for (let i = 1; i < row.length; i++) {
        const a = prev[i - 1],
          b = prev[i],
          c = row[i],
          d = row[i - 1];
        if (max(a[2], b[2], c[2], d[2]) < 0) continue;
        const color = mul([0.29, 0.32, 0.34], 0.78 + 0.3 * rd());
        if (min(a[2], b[2], c[2], d[2]) > 0) {
          quad(a, b, c, d, mul(color, 0.54), 2);
          continue;
        }
        for (const [u, v, w] of [
          [a, b, c],
          [a, c, d],
        ]) {
          const high = [u, v, w].filter((p) => p[2] > 0),
            low = [u, v, w].filter((p) => p[2] <= 0);
          if (!high.length) continue;
          if (!low.length) {
            tri(u, v, w, mul(color, 0.54), 2);
            continue;
          }
          const single = high.length === 1 ? high[0] : low[0],
            pair = high.length === 1 ? low : high;
          let first = single,
            second = single;
          for (let j = 1; j <= 5; j++) {
            const level = (p) => {
              let q = blend(single, p, j / 5);
              if (j < 5) {
                q[0] += (rd() - 0.5) * 4;
                q[1] += (rd() - 0.5) * 4;
              }
              return q;
            };
            const m = level(pair[0]),
              n = level(pair[1]);
            quad(first, second, n, m, mul(color, 0.8 + 0.45 * rd()), 2);
            first = m;
            second = n;
          }
        }
      }
    }
    rows.push(row);
  }
  // A continuous inner backing hides the seams between chipped rock facets.
  for (let j = 1; j < rows.length; j++)
    for (let i = 1; i < rows[j].length; i++) {
      const q = [rows[j - 1][i - 1], rows[j - 1][i], rows[j][i], rows[j][i - 1]];
      if (q.some((p) => p[2] > 0) && q.some((p) => p[2] < 0)) quad(...q, [0.16, 0.175, 0.19], 2);
    }
  for (let y = 0; y < 760; y += 20)
    for (let x = 0; x < 1200; x += 20)
      quad([x, y, 0], [x + 20, y, 0], [x + 20, y + 20, 0], [x, y + 20, 0], [0.49, 0.46, 0.409], 1);
  for (const e of edges) {
    for (let s = 0; s < e.len - 2; s += 6) {
      const p = sample(e, s),
        f = place(p.x, p.y, 0, p.a);
      if (s % 24 === 0) stripe(f, 0, 0, 10, 1.1, [0.84, 0.8, 0.62]);
      for (let side of [-1, 1]) {
        stripe(f, 0, side * 14, 6.1, 4, [0.347, 0.33, 0.306], 0.11);

        if (roadAt(...f([0, side * 67, 0]))) continue;
        for (let i = 0; i < 2; i++)
          chunk(f, rd() * 6, side * (45 + rd() * 11), 0, 1 + rd() * 4, 2 + rd() * 4, iron, 5);
      }
    }
    for (let s = 12; s < e.len - 3; s += 80) {
      const p = sample(e, s),
        f = place(p.x, p.y, 0, p.a);
      for (let side of [-1, 1]) {
        if (roadAt(...f([0, side * 70, 0]))) continue;
        cuboid(f, 0, side * 50, 28, 4.6, 4.5, 56, iron, 6);
        cuboid(f, 0, side * 50, 4, 6.6, 7, 8, carbon, 6);
        for (let iz of [8, 16]) cuboid(f, 0, side * 50, iz, 5.1, 5.2, 3, paint, 6);
        const light = f([0, side * 44, 34]);
        cuboid(f, 0, side * 46, 34, 10, 6, 4, black, 6);
        cuboid(f, 0, side * 43, 34, 8, 2, 2.6, beam, 7);
        lamps.push(light);
        rod(f, [0, side * 49, 54], [0, side * 34, 65], 3, iron, 6, 3);
      }
      cuboid(f, 0, 0, 65, 4, 70, 4, iron, 3);
    }
  }
  for (const e of spurs) {
    for (let s = e.entry; s < e.join; s += 18) {
      const p = sample(e, s);
      stripe(place(p.x, p.y, 0, p.a), 0, 0, 8, 1.6, [0.47, 0.8, 0.85]);
    }
    const { x, y, a } = e.stand;
    for (const side of [-1, 1]) stripe(place(x, y, 0, a), 0, side * 24, 83, 2, paint);
  }
  // Overhead rock texture and utility supports are visible from the cab.
  quad([-200, -200, 71], [1400, -200, 71], [1400, 950, 71], [-200, 950, 71], [0.3, 0.32, 0.34], 3);
  for (const [x, y] of [
    [235, 574],
    [962, 574],
    [338, 174],
  ]) {
    for (const direction of [-1, 1]) {
      for (const side of [-1, 1]) {
        stripe(identity, x + direction * 43, y + side * 20, 2, 12, trim);
        stripe(identity, x + direction * 36, y + side * 26, 16, 2, trim);
      }
    }
  }
  for (const [x, y] of [
    [832, 617],
    [1025, 614],
    [1025, 492],
    [245, 140],
    [428, 141],
  ]) {
    box(x, y, 26, 2, 2, 52, steel, 6);
    box(x, y, 51, 11, 4, 5, carbon, 6);
    box(x, y + 2.2, 51, 10, 1, 3, beam, 7);
    lamps.push([x, y, 51]);
  }
  for (let i = 0; i < 115; i++) {
    const a = rd() * tau,
      r = rd() ** 0.5;
    chunk(
      identity,
      808 + cos(a) * 54 * r,
      670 + sin(a) * 39 * r,
      0,
      7 + rd() * 10,
      5 + (1 - r) * 23 + rd() * 8,
      mul(carbon, 0.65 + rd() * 0.65),
    );
  }
  // Hopper sits behind the truck at the unloading stop, connected to a belt.
  box(405, 174, 5, 67, 47, 10, iron);
  box(404, 174, 10.1, 60, 40, 1, black);
  for (let i = 0; i < 12; i++) box(375 + i * 5, 174, 10.6, 1.2, 40, 1, steel);
  for (let s of [-1, 1]) {
    box(405, 174 + s * 23, 10, 68, 3, 6, paint);
    for (let i = 0; i < 7; i++) box(375 + i * 10, 174 + s * 23, 10.7, 5, 3.2, 6, carbon);
  }
  for (let y = 43; y < 154; y += 12) {
    box(410, y, 5, 21, 12, 3, carbon);
    box(410, y, 6.5, 22, 1, 1, steel);
  }
  for (let x of [398, 422]) box(x, 98, 7, 1.4, 112, 4, paint);
  return { landscape: meshData(), lamps };
}
