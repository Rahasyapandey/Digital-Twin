// Deterministic bench mesh and bay equipment. Survey coordinates use dm.
// Three.js uses metres, y up. Adjacent outbound and loaded ramps have
// independent elevations, each flat at its own transfer points.
import { surface } from '../../view/finish.js';
import * as T from 'three';
import { edges, spurs, sample, width, height, slotPitch, stops } from '../../world/route-map.js';
const clamp = (v) => Math.max(0, Math.min(1, v));
export function elevation(e, s) {
  if (e.base) {
    if (s >= e.join) s = e.exit + s - e.join;
    else if (s > e.entry) s = e.entry + ((s - e.entry) * (e.exit - e.entry)) / (e.join - e.entry);
    e = e.base;
  }
  if (e === edges[3]) return -24 * clamp((s - 130) / (e.len - 600));
  if (e === edges[4]) return -24 + 24 * clamp((s - 620) / (e.len - 1110));
  return 0;
}
export function buildMine() {
  const group = new T.Group(),
    step = 10,
    nx = width / step + 1,
    ny = height / step + 1;
  const dist = new Float32Array(nx * ny).fill(1e8),
    level = new Float32Array(nx * ny);
  let seed = 72471;
  function rand() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const roads = [...edges, ...spurs];
  const centreline = [];
  // A shared height field ensures the truck, route highlight and road match.
  for (const e of roads) {
    for (let s = e.entry || 0; s <= (e.join || e.len) + 2; s += 4) {
      const p = sample(e, s),
        h = elevation(e, s),
        cx = Math.round(p.x / step),
        cy = Math.round(p.y / step);
      centreline.push(p);
      for (let y = Math.max(0, cy - 31); y <= Math.min(ny - 1, cy + 31); y++) {
        const r = (y * step - p.y) ** 2;
        for (let x = Math.max(0, cx - 31); x <= Math.min(nx - 1, cx + 31); x++) {
          const i = y * nx + x,
            rd = r + (x * step - p.x) ** 2;
          if (rd < dist[i]) {
            dist[i] = rd;
            level[i] = h;
          }
        }
      }
    }
  }
  function roadHeight(x, y) {
    const u = Math.min(nx - 1.001, Math.max(0, x / step)),
      v = Math.min(ny - 1.001, Math.max(0, y / step)),
      i = Math.floor(v) * nx + Math.floor(u),
      fx = u % 1,
      fy = v % 1;
    return (
      (level[i] * (1 - fx) + level[i + 1] * fx) * (1 - fy) +
      (level[i + nx] * (1 - fx) + level[i + nx + 1] * fx) * fy
    );
  }
  const point = (x, y, h = 0) =>
    new T.Vector3((x - width / 2) / 10, roadHeight(x, y) + h, (y - height / 2) / 10);
  const P = [],
    C = [];
  const paint = (hex, f = 1) => new T.Color(hex).multiplyScalar(f);
  function tri(a, b, c, color) {
    P.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) C.push(color.r, color.g, color.b);
  }
  function quad(a, b, c, d, col) {
    tri(a, b, c, col);
    tri(c, d, a, col);
  }
  function pad(x, y, w, h, z, col) {
    const p = (a, b) => point(x + (a * w) / 2, y + (b * h) / 2, z);
    quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), paint(col));
  }
  // A relaxed surface spans the switchbacks. The surveyed road profiles and
  // work pads are the fixed boundaries. No decorative terrace changes a lane.
  const nodes = [],
    pinned = new Uint8Array(level.length);
  const boundary = (x, y) =>
    Math.pow(Math.pow(Math.abs(x / 132), 3.15) + Math.pow(Math.abs(y / 100), 3.15), 1 / 3.15);
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i,
        x = i * step,
        y = j * step,
        d = Math.sqrt(dist[k]);
      const pad =
        (x > 150 && x < 1180 && y >= 1480 && y <= 1900) ||
        (x >= 887 && x <= 1525 && y >= 731 && y <= 1040) ||
        (x >= 2280 && y > 1000 && y < 1390) ||
        (x >= 2440 && y > 900 && y < 1590);
      if (d <= 45 || pad) {
        pinned[k] = 1;
        if (pad && d > 45) level[k] = y < 1050 && x < 1600 ? -24 : 0;
      } else {
        const radius = boundary(x / 10 - width / 20, y / 10 - height / 20);
        level[k] = -24 * clamp((1 - radius) * 1.66);
        if (i === 0 || j === 0 || i === nx - 1 || j === ny - 1) {
          pinned[k] = 1;
          level[k] = 0;
        }
      }
    }
  for (let pass = 0; pass < 110; pass++) {
    for (let j = 1; j < ny - 1; j++)
      for (let i = 1; i < nx - 1; i++) {
        const k = j * nx + i;
        if (!pinned[k])
          level[k] = (level[k - 1] + level[k + 1] + level[k - nx] + level[k + nx]) * 0.25;
      }
  }
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i,
        x = i * step,
        y = j * step,
        d = Math.sqrt(dist[k]);
      const fixed = pinned[k] || !i || !j || i === nx - 1 || j === ny - 1;
      const rx = rand() - 0.5,
        rz = rand() - 0.5;
      const v = point(x + (fixed ? 0 : rx * 5), y + (fixed ? 0 : rz * 5));
      const exposed = pinned[k] ? 0 : clamp((d - 46) / 28);
      const natural = 0.34 * Math.sin(x * 0.03) + 0.24 * Math.cos(y * 0.019) + rand() * 0.24;
      const stratum = Math.round((level[k] + natural) / 3);
      const relief = 0.78 * (3 * stratum - level[k]) + 0.18 * natural + rand() * 0.14;
      v.y = level[k] + exposed * relief - 0.105;
      nodes.push({ v, exposed, shelf: Math.min(8, Math.abs(stratum)) });
    }
  const colors = [
    0xb7ab9c, 0xbaae9e, 0xa69e94, 0xb5a89b, 0xb0a49b, 0xaaa39a, 0xb2a8a0, 0xb1a79c, 0xc7b9ab,
  ];
  function rockface(a, b, c) {
    const n = new T.Vector3()
      .subVectors(b.v, a.v)
      .cross(new T.Vector3().subVectors(c.v, a.v))
      .normalize();
    if (n.y < 0) n.negate();
    const t = a.shelf,
      crag = n.y < 0.73;
    const lum = (0.93 + 0.12 * rand()) * (crag ? 0.77 + 0.28 * n.z - 0.12 * n.x : 1);
    const clr = crag
      ? [0x786e69, 0x887c72, 0x736e6c, 0x817974][t % 4]
      : a.exposed < 0.05
        ? 0xc2b5a4
        : colors[t];
    tri(a.v, b.v, c.v, paint(clr, lum));
  }
  // Start the outer benches at the actual perimeter of the terrain grid.
  // A fixed-height skirt inside the grid can cut across the descending roads.
  // Use a multiple of eight so every corner is a segment endpoint.
  const segments = 288;
  const rim = Array.from({ length: segments }, (_, i) => {
    const t = (i * 2 * Math.PI) / segments;
    const cs = Math.cos(t),
      sn = Math.sin(t);
    const scale = Math.max(Math.abs(cs), Math.abs(sn));
    const col = Math.round(((cs / scale + 1) * (nx - 1)) / 2);
    const row = Math.round(((sn / scale + 1) * (ny - 1)) / 2);
    // Circumscribe the grid with a rounded bench. Even at a corner the
    // dominant component has magnitude >= 1, before the outward offset.
    const r = (2 / (cs ** 6 + sn ** 6)) ** (1 / 6);
    const plant = 52 * Math.max(0, Math.cos(t - 0.4)) ** 9;
    return { index: row * nx + col, t, dx: cs * r, dz: sn * r, plant };
  });
  let lastRing;
  function ring(offset, y, color, rock = 0) {
    const next = rim.map(({ t, dx, dz, plant }) => {
      const irregular =
        2.4 * Math.sin(t * 5 + 0.1 * y) +
        1.5 * Math.cos(t * 7) +
        0.64 * Math.sin(t * 21) +
        rand() * 0.7;
      const distance = Math.max(1, offset + irregular) + plant;
      return new T.Vector3(
        dx * (width / 20 + distance),
        y + rand() * (rock ? 0.55 : 0.16),
        dz * (height / 20 + distance),
      );
    });
    for (let i = 0; i < segments; i++) {
      const j = (i + 1) % segments;
      const c = paint(
        color,
        (rock ? 0.79 + 0.38 * rand() : 0.98 + 0.04 * rand()) *
          (1 + 0.13 * Math.sin((5.1 * i) / segments)),
      );
      if (lastRing) {
        quad(lastRing[i], lastRing[j], next[j], next[i], c);
      } else {
        // Join each one-metre edge to the coarser perimeter without cracks.
        const first = rim[i].index,
          last = rim[j].index;
        const stride = Math.sign(last - first) * (Math.abs(last - first) < nx ? 1 : nx);
        for (let k = first; k !== last; k += stride)
          tri(nodes[k].v, nodes[k + stride].v, next[i], c);
        tri(nodes[last].v, next[j], next[i], c);
      }
    }
    lastRing = next;
  }
  ring(3, -0.42, 0xc5b7a9);
  for (let i = 0; i < 8; i++) {
    const h = i * 6.2,
      base = 3 + i * 12;
    ring(base + 1.1, h + 0.66, 0x92847b, 1);
    ring(base + 2.8, h + 3.26, 0x6c6564, 1);
    ring(base + 3.1, h + 3.76, 0x534f53, 1);
    ring(base + 4.3, h + 5.94, [0x89817e, 0x777475, 0x827871][i % 3], 1);
    ring(base + 5.1, h + 6.15, 0xaba094);
    ring(base + 6.7, h + 6.2, 0xcbc1b4);
    ring(base + 11.3, h + 6.2, 0xb9ae9f);
    ring(base + 12, h + 6.2, 0xafa393);
  }
  ring(650, 53, 0xab9f90);
  for (let j = 0; j < ny - 1; j++)
    for (let i = 0; i < nx - 1; i++) {
      const q = j * nx + i;
      rockface(nodes[q], nodes[q + nx], nodes[q + 1]);
      rockface(nodes[q + nx], nodes[q + nx + 1], nodes[q + 1]);
    }
  // Road ribbons, shoulders, wheel tracks and directional markings.
  function lateral(p, d, h) {
    return point(p.x - d * Math.sin(p.a), p.y + d * Math.cos(p.a), h);
  }
  // Lay shoulders, paint and wheel tracks side by side. Stacking wide
  // quads drawn at different slopes makes them cut through one another.
  const crossSection = [-40, -32, -30, -13, -8, 0, 8, 13, 30, 32, 40];
  for (const e of roads) {
    const end = e.join || e.len;
    const z = e.bay ? 0.092 : 0.041;
    const row = (p) => crossSection.map((d) => lateral(p, d, z));
    const line = paint(e.bay ? 0xe8b55d : 0xece2cd),
      track = paint(0xc5b8a7);
    let p = sample(e, e.entry || 0),
      previous = row(p);
    for (let s = e.entry || 0; s < end; s += 18) {
      const q = sample(e, Math.min(end, s + 18)),
        next = row(q);
      const shoulder = paint(0xada08e, 0.98 + rand() * 0.04);
      const lane = paint(e.bay ? 0xd6c2a5 : 0xdfd3bf, 0.986 + rand() * 0.026);
      const bands = [shoulder, line, lane, track, lane, lane, track, lane, line, shoulder];
      for (let i = 0; i < bands.length; i++)
        quad(previous[i], previous[i + 1], next[i + 1], next[i], bands[i]);
      if ((s - (e.entry || 0)) % 144 === 36) {
        const apex = sample(e, s + 15);
        for (const side of [-1, 1])
          tri(
            lateral(p, 12 * side, z + 0.044),
            lateral(apex, 0, z + 0.044),
            lateral(p, 5 * side, z + 0.044),
            paint(0xe3dfc9),
          );
      }
      p = q;
      previous = next;
    }
  }
  // Batch all static equipment into a single vertex-colour buffer.
  function box(x, y, z, w, d, h, hex, base = roadHeight(x, y)) {
    const v = (a, b, c) =>
      new T.Vector3((x + a * w - width / 2) / 10, base + z + c * h, (y + b * d - height / 2) / 10);
    const p = [
      [-0.5, -0.5],
      [0.5, -0.5],
      [0.5, 0.5],
      [-0.5, 0.5],
    ];
    for (let i = 0; i < 4; i++) {
      const a = p[i],
        b = p[(i + 1) % 4];
      quad(v(...a, 0), v(...b, 0), v(...b, 1), v(...a, 1), paint(hex, [0.44, 0.57, 0.81, 0.64][i]));
    }
    quad(...p.map((a) => v(...a, 1)), paint(hex, 1.1));
  }
  function pile(x, y, r, h, base, color) {
    // Stepped angular rock clusters with an offset crown and scattered chips.
    const n = 10,
      o = new T.Vector3((x - width / 2) / 10, base, (y - height / 2) / 10);
    let previous;
    const skew = rand() - 0.5;
    for (const [radius, z] of [
      [1, -0.05],
      [0.75, 0.4],
      [0.36, 0.82],
      [0, 1],
    ]) {
      const pts = Array.from({ length: n }, (_, i) => {
        const a = (i * 2 * Math.PI) / n,
          rr = r * 0.1 * radius * (0.65 + 0.52 * rand());
        return o
          .clone()
          .add(
            new T.Vector3(
              rr * Math.cos(a) + skew * z,
              h * (z + 0.16 * radius * rand()),
              rr * Math.sin(a) + 0.54 * z,
            ),
          );
      });
      if (previous)
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          tri(previous[i], previous[j], pts[i], paint(color, 0.61 + 0.68 * rand()));
          tri(pts[i], previous[j], pts[j], paint(color, 0.62 + 0.66 * rand()));
        }
      previous = pts;
    }
  }
  // At junctions a post on one shoulder can stand in another lane.
  // Include the post's half-diagonal as well as the 32 dm lane half-width.
  const inLane = (x, y, radius) =>
    centreline.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < (32 + radius) ** 2);
  for (const e of roads) {
    for (let s = (e.entry || 0) + 50; s < (e.join || e.len) - 45; s += 93) {
      if (e === edges[0] || e.bay) continue;
      const p = sample(e, s);
      const side = e === edges[3] ? -1 : 1;
      const x = p.x - 36 * side * Math.sin(p.a),
        y = p.y + 36 * side * Math.cos(p.a);
      if (inLane(x, y, 3.2)) continue;
      box(x, y, 0, 4, 4, 1.1, 0x20252a);
      box(x, y, 0.72, 4.4, 4.4, 0.29, 0xffc142);
    }
  }
  // Workshop running lane with seven striped pads and a continuous service shed.
  pad(671, 1840, 889, 106, 0.11, 0x948e84);
  pad(671, 1590, 889, 143, 0.135, 0x9c9893);
  for (let i = 0; i < 7; i++) {
    const x = stops.start.x + i * slotPitch;
    for (const s of [-1, 1]) {
      pad(x + 55 * s, 1840, 2.7, 88, 0.166, 0xf7c955);
      pad(x, 1840 + 44 * s, 110, 2.7, 0.166, 0xf7c955);
      pad(x + 54 * s, 1580, 2.4, 96, 0.166, 0xf0b62b);
      pad(x, 1580 + 48 * s, 108, 2.4, 0.166, 0xf4bf45);
    }
    box(x, 1695, 0, 121, 93, 6.6, 0x314552, 0);
    box(x, 1646, 0.2, 96, 4, 5.4, 0x263544, 0);
    box(x, 1640, 5.55, 103, 8, 0.44, 0xffc13d, 0);
    box(x, 1695, 6.63, 123, 104, 0.39, 0x738b96, 0);
    for (let k = -2; k <= 2; k++) box(x + k * 23, 1695, 7.05, 2, 102, 0.11, 0x95a8b0, 0);
    box(x, 1680, 7.1, 60, 14, 0.26, 0x253a42, 0);
    box(x, 1720, 7.1, 71, 7, 0.15, 0xfeb02b, 0);
    box(x + 58, 1649, 0, 6, 10, 6.65, 0xf5a929, 0);
  }
  for (const x of [226, 1118]) {
    box(x, 1635, 0, 6, 6, 9, 0x293944, 0);
    box(x, 1635, 9, 23, 8, 0.6, 0xfef7d9, 0);
  }
  // Drill pad, crawler tracks, mast, head, stairs and surveyed drill collars.
  const padBase = -24;
  box(1445, 922, 0, 114, 175, 0.18, 0xab9e8e, padBase);
  for (const x of [1413, 1477]) {
    box(x, 920, 0.18, 13, 75, 1.16, 0x19262f, padBase);
    for (let k = 0; k < 11; k++) box(x, 887 + k * 6.5, 1.31, 15, 4, 0.22, 0x4f626b, padBase);
  }
  box(1445, 920, 1.48, 72, 68, 1.68, 0xe39321, padBase);
  box(1454, 914, 3.12, 26, 37, 1.83, 0x214658, padBase);
  box(1454, 914, 4.96, 29, 40, 0.24, 0xffb830, padBase);
  for (let i = 0; i < 6; i++) box(1422 + i * 3.1, 954, 1.92, 1.55, 1.2, 0.93, 0x21262c, padBase);
  for (const x of [1434, 1456]) box(x, 957, 0.2, 3, 6, 16.2, 0xffb31e, padBase);
  for (let i = 0; i < 14; i++) box(1445, 957, 1.1 + i * 1.12, 24, 5, 0.13, 0xfbc154, padBase);
  box(1445, 964, 0.16, 3, 3, 14, 0xcad0d4, padBase);
  box(1445, 964, 10.8, 13, 9, 2.2, 0xcb5822, padBase);
  for (let k = 0; k < 7; k++) box(1398 + k * 15, 990, 0.19, 7, 7, 0.12, 0x1f2830, padBase);
  // Perimeter chevrons follow the loaded ring outside the usable lane.
  for (let i = 0; i < 21; i++) {
    const p = sample(edges[4], 1930 + 85 * i),
      x = p.x + 53 * Math.sin(p.a),
      y = p.y - 53 * Math.cos(p.a);
    if (inLane(x, y, 4)) continue;
    box(x, y, 0, 4, 4, 1.75, 0x263343);
    box(x, y, 1.5, 5, 6, 0.44, 0xffb427);
  }
  // Open dumping bay. The painted target is on the ground, clear of the tyre paths.
  pad(2398, 1190, 184, 237, 0.1, 0xa69988);
  for (const x of [2330, 2410]) {
    for (let i = 0; i < 12; i++)
      box(x, 1080 + i * 17, 0, 7, 16, 0.56, i % 2 ? 0xffb032 : 0x181f24, 0);
    pad(x + (x < 2370 ? 10 : -10), 1173, 1.6, 191, 0.17, 0xf3e3b2);
  }
  for (const y of [1141, 1163]) pad(2370, y, 54, 1.8, 0.19, 0xffbb33);
  for (let k = 0; k < 5; k++) pad(2347 + k * 11.5, 1152, 5, 1.8, 0.19, 0xffdc50);
  for (let i = 0; i < 2; i++) {
    box(2443, 1117 + 106 * i, 0, 4, 4, 5.5, 0x364255, 0);
    box(2443, 1117 + 106 * i, 5.45, 19, 5, 0.6, 0xfaf3ca, 0);
  }
  for (const x of [2331, 2409]) {
    box(x, 1154, 0, 3, 3, 3.3, 0x536772, 0);
    box(x, 1154, 3.26, 6, 6, 0.74, 0x232f39, 0);
  }
  for (let i = 0; i < 18; i++)
    pile(2460 + rand() * 12, 1055 + rand() * 274, 16 + rand() * 8, 2 + rand() * 4, 0, 0x51483e);
  // Blasted ore beside the excavation face.
  for (let i = 0; i < 55; i++)
    pile(1275 + rand() * 120, 875 + rand() * 107, 16 + rand() * 30, 2 + rand() * 4, -24, 0x615955);

  // Sump, support cabins and floodlights on the lower working floor.
  const oval = (cx, cy, rx, ry, z, hex) => {
    const pool = (a) =>
      new T.Vector3(
        (cx + Math.cos(a) * rx - width / 2) / 10,
        z,
        (cy + Math.sin(a) * ry - height / 2) / 10,
      );
    for (let i = 0; i < 52; i++)
      tri(
        pool((i * Math.PI) / 26),
        pool(((i + 1) * Math.PI) / 26),
        new T.Vector3((cx - width / 2) / 10, z, (cy - height / 2) / 10),
        paint(hex),
      );
  };
  for (const [rx, ry, h, col] of [
    [88, 50, 0.08, 0x908379],
    [81, 44, 0.2, 0xe6d7bd],
    [72, 35, 0.23, 0x67b4bd],
    [64, 29, 0.26, 0x458c96],
  ])
    oval(1010, 965, rx, ry, -24 + h, col);
  for (let i = 0; i < 3; i++) {
    const x = 930 + i * 43;
    box(x, 865, 0.1, 41, 57, 2.9, 0xd9d4c2, -24);
    box(x, 865, 3, 44, 60, 0.26, 0x3284a1, -24);
    box(x, 895, 1.05, 31, 3, 1.29, 0x264661, -24);
    box(x, 897, 1.05, 1.5, 2, 1.29, 0xfbf3ea, -24);
  }
  for (const [x, y] of [
    [918, 912],
    [1518, 955],
    [1243, 1020],
    [1100, 1010],
    [1354, 837],
  ]) {
    box(x, y, 0, 9, 9, 0.52, 0x50493e, -24);
    box(x, y, 0.52, 1.4, 1.4, 6.12, 0x425464, -24);
    box(x, y, 6.64, 17, 4, 0.42, 0x414953, -24);
    box(x, y + 2, 6.57, 16, 2, 0.32, 0xffedcc, -24);
  }
  for (let i = 0; i < 12; i++) {
    const side = i % 2 ? 1 : -1;
    const p = point(1445 - side * 10, 961, 1.35 + i * 1.12),
      q = point(1445 + side * 10, 961, 2.47 + i * 1.12);
    const v = new T.Vector3(0, 0.12, 0);
    quad(p, q, q.clone().add(v), p.clone().add(v), paint(0x9b691c));
  }
  for (let i = 0; i < 25; i++) {
    const x = 1070 + rand() * 175,
      y = 970 + rand() * 57;
    pile(x, y, 4 + rand() * 8, 0.25 + 0.78 * rand(), -24, 0x857667);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  const uv = new Float32Array((P.length / 3) * 2);
  for (let i = 0, j = 0; i < P.length; i += 3) {
    uv[j++] = (P[i] + 0.38 * P[i + 1]) * 0.32;
    uv[j++] = (P[i + 2] + 0.57 * P[i + 1]) * 0.32;
  }
  geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
  geo.computeVertexNormals();
  const rock = new T.MeshStandardMaterial({
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.98,
    metalness: 0.025,
    ...surface('rock'),
  });
  rock.color.setScalar(0.88);
  const ground = new T.Mesh(geo, rock);
  ground.receiveShadow = true;
  ground.castShadow = true;
  group.add(ground);
  return { group, point };
}
