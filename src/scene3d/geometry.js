import { hypot, randGen, cos, sin, abs, tau, PI } from '../shared/math.js';

// World axes use the plan's horizontal coordinates and a vertical height in decimetres.
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, v) => [a[0] * v, a[1] * v, a[2] * v];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => mul(a, 1 / (hypot(...a) || 1));
const blend = (a, b, t) => add(a, mul(sub(b, a), t));
const paint = [1, 0.61, 0.076],
  trim = [1, 0.79, 0.23],
  iron = [0.29, 0.34, 0.36],
  steel = [0.58, 0.63, 0.66],
  tire = [0.085, 0.092, 0.104],
  rubber = [0.14, 0.155, 0.16],
  carbon = [0.114, 0.13, 0.14],
  black = [0.05, 0.064, 0.073],
  glass = [0.09, 0.24, 0.31],
  bone = [0.87, 0.87, 0.79],
  beam = [1, 0.88, 0.55],
  teal = [0.19, 0.94, 0.82],
  amber = [1, 0.63, 0.12],
  coral = [1, 0.23, 0.11],
  blue = [0.34, 0.73, 1];
let mesh = [],
  rd = randGen(1702);
const identity = ([x, y, z]) => [x, y, z];
function place(x, y, z, yaw = 0, pitch = 0, parent = identity) {
  const c = cos(yaw),
    s = sin(yaw),
    k = cos(pitch),
    l = sin(pitch);
  return ([u, v, w]) => {
    const f = k * u - l * w;
    return parent([x + c * f - s * v, y + s * f + c * v, z + k * w + l * u]);
  };
}
function tri(a, b, c, color, type = 0) {
  const n = unit(cross(sub(b, a), sub(c, a)));
  const light =
    type >= 4 && type !== 6 ? 1 : 0.62 + 0.3 * abs(n[2]) + 0.22 * dot(n, [-0.55, -0.75, 0.37]);
  const [r, g1, bl] = mul(color, light);
  for (const p of [a, b, c]) mesh.push(p[0], p[1], p[2], r, g1, bl, type);
}
function quad(a, b, c, d, color, type = 0) {
  tri(a, b, c, color, type);
  tri(c, d, a, color, type);
}
function cuboid(f, x, y, z, w, d, h, color, type = 0) {
  const X = w * 0.5,
    Y = d * 0.5,
    Z = h * 0.5;
  const corners = [
    [x - X, y - Y],
    [x + X, y - Y],
    [x + X, y + Y],
    [x - X, y + Y],
  ];
  const lo = corners.map((p) => f([...p, z - Z])),
    hi = corners.map((p) => f([...p, z + Z]));
  quad(...hi, color, type);
  quad(...lo, color, type);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    quad(lo[i], lo[j], hi[j], hi[i], color, type);
  }
}
function rod(f, a, b, r, col, n = 8, type = 0, r2 = r) {
  const u = f(a),
    v = f(b),
    axis = unit(sub(v, u)),
    e = unit(cross(axis, abs(axis[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1])),
    k = cross(axis, e);
  let x, y;
  for (let i = 0; i <= n; i++) {
    const l = (i * tau) / n,
      o = add(mul(e, cos(l)), mul(k, sin(l)));
    const p = add(u, mul(o, r)),
      q = add(v, mul(o, r2));
    if (i) {
      quad(x, p, q, y, col, type);
      tri(v, y, q, col, type);
      tri(u, p, x, col, type);
    }
    x = p;
    y = q;
  }
}
function chunk(f, x, y, z, r, h, col, sides = 7) {
  const rim = [],
    top = [];
  for (let i = 0; i < sides; i++) {
    const a = (i * tau) / sides,
      v = (0.74 + rd() * 0.35) * r;
    rim.push(f([x + cos(a) * v, y + sin(a) * v, z]));
    top.push(f([x + cos(a) * v * 0.72, y + sin(a) * v * 0.65, z + h * (0.52 + rd() * 0.4)]));
  }
  const cap = f([x + r * 0.15, y, z + h]);
  for (let i = 0; i < sides; i++) {
    const j = (i + 1) % sides;
    quad(rim[i], rim[j], top[j], top[i], col);
    tri(top[i], top[j], cap, mul(col, 1 + rd() * 0.4));
  }
}
const box = (...args) => cuboid(identity, ...args);
function stripe(f, x, y, w, d, col, z = 0.19) {
  quad(
    f([x - w / 2, y - d / 2, z]),
    f([x + w / 2, y - d / 2, z]),
    f([x + w / 2, y + d / 2, z]),
    f([x - w / 2, y + d / 2, z]),
    col,
    0,
  );
}
function rail(f, a, b, r = 0.6, col = trim) {
  rod(f, a, b, r, col, 5);
}
function ring(f, x, y, z, r, col, type = 4) {
  for (let i = 0; i < 24; i++) {
    const a = (i * PI) / 12,
      b = ((i + 1) * PI) / 12;
    const pt = (a, k) => f([x + cos(a) * k, y + sin(a) * k, z]);
    quad(pt(a, r), pt(a, r + 1), pt(b, r + 1), pt(b, r), col, type);
  }
}

// Keep procedural mesh assembly local to the rendering layer.
function resetMesh(seed) {
  mesh = [];
  rd = randGen(seed);
}
function meshData() {
  return new Float32Array(mesh);
}
function vertexCount() {
  return mesh.length / 7;
}

export {
  add,
  sub,
  mul,
  cross,
  dot,
  blend,
  paint,
  trim,
  iron,
  steel,
  tire,
  rubber,
  carbon,
  black,
  glass,
  beam,
  teal,
  amber,
  coral,
  blue,
  rd,
  identity,
  place,
  tri,
  quad,
  cuboid,
  rod,
  chunk,
  box,
  stripe,
  rail,
  ring,
  resetMesh,
  meshData,
  vertexCount,
};
