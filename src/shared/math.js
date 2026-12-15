const PI = Math.PI,
  tau = 2 * PI,
  { sin, cos, atan2, hypot, abs, min, max, round, floor, sqrt } = Math;
const clamp = (v, l = 0, h = 1) => Math.max(l, Math.min(h, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const toRad = (a) => (a * PI) / 180;
const angle = (a) => atan2(sin(a), cos(a));

function randGen(n) {
  return () => (n = (Math.imul(1664525, n) + 1013904223) >>> 0) / 4294967296;
}

export {
  PI,
  tau,
  sin,
  cos,
  atan2,
  hypot,
  abs,
  min,
  max,
  round,
  floor,
  sqrt,
  clamp,
  mix,
  smooth,
  toRad,
  angle,
  randGen,
};
