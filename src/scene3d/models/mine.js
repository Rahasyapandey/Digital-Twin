// Deterministic bench mesh and plant equipment. Survey coordinates use dm.
// Three.js uses metres, y up. Adjacent outbound and loaded ramps have
// independent elevations, each flat at its own transfer points.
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
  // A shared height field ensures the truck, route highlight and road match.
  for (const e of [...edges, ...spurs]) {
    for (let s = e.entry || 0; s <= (e.join || e.len) + 2; s += 4) {
      const p = sample(e, s),
        h = elevation(e, s),
        cx = Math.round(p.x / step),
        cy = Math.round(p.y / step);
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
  const nodes = [];
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const x = i * step,
        y = j * step,
        k = j * nx + i,
        d = Math.sqrt(dist[k]);
      const rim = i === 0 || i === nx - 1 || j === 0 || j === ny - 1;
      const onPad =
        (x > 160 && x < 1190 && y >= 1480 && y <= 1800) ||
        (x >= 888 && x < 1460 && y >= 730 && y <= 1030) ||
        (x > 2280 && y > 1000 && y < 1390);
      const exposed = onPad ? 0 : clamp((d - 45) / 28);
      const ripple =
        4 * Math.sin(x * 0.021) +
        4 * Math.sin(y * 0.034) +
        4 * Math.sin((x + y) * 0.044) +
        rand() * 6;
      const shelf = Math.max(0, Math.floor((Math.min(293, d) + ripple - 25) / 36));
      let h = level[k] + (onPad ? 0 : exposed * (shelf * 1.64 + rand() * 0.78));
      if (d > 310) h = -24 + 13 + rand() * 0.6;
      const v = point(x + (rim ? 0 : (rand() - 0.5) * 6), y + (rim ? 0 : (rand() - 0.5) * 6));
      v.y = h - 0.11;
      nodes.push({ v, d, shelf, exposed });
    }
  const colors = [
    0x414a50, 0x635447, 0x756451, 0x635548, 0x927657, 0x716454, 0x80644f, 0xa78a64, 0x907052,
  ];
  function rockface(a, b, c) {
    const n = new T.Vector3()
      .subVectors(b.v, a.v)
      .cross(new T.Vector3().subVectors(c.v, a.v))
      .normalize();
    if (n.y < 0) n.negate();
    const lum = Math.max(0.22, 0.61 * n.y + 0.24 * n.z - 0.37 * n.x + 0.31);
    const layer = Math.min(8, Math.round((a.shelf + b.shelf + c.shelf) / 3));
    let color = paint(a.exposed < 0.01 ? 0x514d48 : colors[layer], lum * (0.84 + rand() * 0.29));
    if (n.y < 0.69) color.multiplyScalar(0.63);
    if (a.v.y < -12) color.lerp(paint(0x22282c), 0.21);
    tri(a.v, b.v, c.v, color);
  }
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
  function strip(p, q, l, r, h, hex, gain = 1) {
    quad(lateral(p, l, h), lateral(p, r, h), lateral(q, r, h), lateral(q, l, h), paint(hex, gain));
  }
  const roads = [...edges, ...spurs];
  for (const e of roads) {
    const end = e.join || e.len;
    for (let s = e.entry || 0; s < end; s += 18) {
      const p = sample(e, s),
        q = sample(e, Math.min(end, s + 18)),
        z = e.bay ? 0.065 : 0.014;
      strip(p, q, -40, 40, z, 0x706557, 0.92 + rand() * 0.12);
      strip(p, q, -32, 32, z + 0.027, e.bay ? 0x66605a : 0x575b5e, 0.96 + rand() * 0.075);
      for (const side of [-1, 1]) {
        strip(p, q, 30 * side, 32 * side, z + 0.051, e.bay ? 0xe8b55d : 0xb9b4a2);
        strip(p, q, 8 * side, 13 * side, z + 0.046, 0x484c4e);
      }
      if ((s - (e.entry || 0)) % 144 === 36) {
        const apex = sample(e, s + 15);
        for (const side of [-1, 1])
          tri(
            lateral(p, 12 * side, z + 0.071),
            lateral(apex, 0, z + 0.071),
            lateral(p, 5 * side, z + 0.071),
            paint(0xe3dfc9),
          );
      }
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
    const pts = [],
      n = 14;
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n,
        rr = r * (0.8 + 0.24 * rand());
      pts.push(
        new T.Vector3(
          (x + rr * Math.cos(a) - width / 2) / 10,
          base,
          (y + rr * Math.sin(a) - height / 2) / 10,
        ),
      );
    }
    const peak = new T.Vector3((x - width / 2) / 10, base + h, (y - height / 2) / 10);
    for (let i = 0; i < n; i++)
      tri(pts[i], pts[(i + 1) % n], peak, paint(color, 0.65 + 0.65 * rand()));
  }
  for (const e of roads) {
    for (let s = (e.entry || 0) + 50; s < (e.join || e.len) - 45; s += 93) {
      if (e === edges[0] || e.bay) continue;
      const p = sample(e, s);
      const side = e === edges[3] ? -1 : 1;
      const x = p.x - 36 * side * Math.sin(p.a),
        y = p.y + 36 * side * Math.cos(p.a);
      box(x, y, 0, 4, 4, 1.1, 0x20252a);
      box(x, y, 0.72, 4.4, 4.4, 0.29, 0xffc142);
    }
  }
  // Workshop running lane with seven striped pads and a continuous service shed.
  pad(671, 1590, 889, 143, 0.135, 0x626566);
  for (let i = 0; i < 7; i++) {
    const x = stops.start.x + i * slotPitch;
    for (const s of [-1, 1]) {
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
  // Tip station, hopper rails and belt to a stockpile.
  pad(2398, 1190, 184, 237, 0.1, 0x585f66);
  for (const x of [2330, 2410]) {
    for (let i = 0; i < 12; i++)
      box(x, 1080 + i * 17, 0, 7, 16, 0.66, i % 2 ? 0xffbd2d : 0x181f24, 0);
  }
  box(2472, 1200, 0, 83, 112, 5.4, 0x535864, 0);
  box(2472, 1200, 5.4, 100, 121, 0.6, 0xf4aa20, 0);
  box(2472, 1200, 6, 86, 106, 0.12, 0x18222a, 0);
  for (let k = 0; k < 9; k++) box(2472, 1156 + k * 11, 6.16, 86, 2, 0.18, 0x687881, 0);
  box(2487, 1327, 2.5, 37, 152, 0.8, 0x262f38, 0);
  for (let k = 0; k < 7; k++) box(2487, 1260 + k * 20, 3.32, 38, 3, 0.21, 0xe9a533, 0);
  for (const k of [-1, 0, 1]) pile(2470 + k * 35, 1450 + k * 23, 72, 6 + rand() * 2, 0, 0x31373d);
  // Blasted ore beside the excavation face.
  for (let i = 0; i < 55; i++)
    pile(1275 + rand() * 120, 875 + rand() * 107, 16 + rand() * 30, 2 + rand() * 4, -24, 0x33383e);
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(P, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(C, 3));
  group.add(new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })));
  return { group, point };
}
