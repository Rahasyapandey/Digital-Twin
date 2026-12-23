import { hypot, clamp, mix, atan2 } from '../shared/math.js';

// The dispatcher uses plan coordinates in decimetres. The start,
// loading and dumping points are the endpoints of the named edges.
const width = 1200,
  height = 760;
function curve(x, y, ...cubics) {
  const pts = [{ x, y }];
  for (const [ax, ay, bx, by, cx, cy] of cubics) {
    for (let i = 1; i <= 80; i++) {
      const t = i / 80,
        k = 1 - t;
      pts.push({
        x: k * k * k * x + 3 * k * k * t * ax + 3 * k * t * t * bx + t * t * t * cx,
        y: k * k * k * y + 3 * k * k * t * ay + 3 * k * t * t * by + t * t * t * cy,
      });
    }
    x = cx;
    y = cy;
  }
  return pts;
}
function line(a, b, c, d) {
  return [
    { x: a, y: b },
    { x: c, y: d },
  ];
}
const edges = [
  ['start', 'A', line(235, 574, 369, 574)],
  ['A', 'B', line(369, 574, 768, 574), 'main'],
  [
    'A',
    'B',
    curve(
      369,
      574,
      [464, 574, 413, 367, 536, 367],
      [558, 367, 596, 367, 619, 367],
      [732, 367, 676, 574, 768, 574],
    ),
    'bypass',
  ],
  ['B', 'load', line(768, 574, 962, 574)],
  [
    'load',
    'dump',
    curve(
      962,
      574,
      [1081, 574, 1109, 524, 1109, 414],
      [1109, 280, 1024, 298, 983, 221],
      [956, 160, 910, 145, 812, 145],
      [693, 145, 676, 174, 575, 174],
      [493, 174, 459, 174, 338, 174],
    ),
  ],
  [
    'dump',
    'start',
    curve(
      338,
      174,
      [193, 174, 116, 168, 116, 306],
      [116, 384, 174, 368, 150, 436],
      [123, 513, 125, 574, 235, 574],
    ),
  ],
].map(([from, to, pts, name]) => {
  let len = 0;
  pts.forEach((p, i) => {
    if (i) len += hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
    p.s = len;
  });
  return { from, to, pts, name, len };
});
function sample(edge, s) {
  let { pts } = edge,
    i = 1;
  while (i < pts.length - 1 && pts[i].s < s) i++;
  const a = pts[i - 1],
    b = pts[i],
    t = clamp((s - a.s) / (b.s - a.s));
  return { x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), a: atan2(b.y - a.y, b.x - a.x) };
}

export { width, height, edges, sample };

// Optional service spurs. Only the dispatch layer can reserve one. Their
// endpoints and approach tangents match the corresponding haul road.
function spur(base, name, entry, exit, x, y, bearing) {
  const start = sample(base, entry),
    end = sample(base, exit);
  const handle = (p, d) => [p.x + d * Math.cos(p.a), p.y + d * Math.sin(p.a)];
  const bay = { x, y, a: bearing };
  const incoming = curve(start.x, start.y, [...handle(start, 65), ...handle(bay, -72), x, y]);
  const outgoing = curve(x, y, [...handle(bay, 72), ...handle(end, -65), end.x, end.y]);
  const pts = [
    ...base.pts.filter((p) => p.s < entry),
    ...incoming,
    ...outgoing.slice(1),
    ...base.pts.filter((p) => p.s > exit),
  ].map(({ x, y }) => ({ x, y }));
  let len = 0,
    stop,
    join;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (i) len += hypot(p.x - pts[i - 1].x, p.y - pts[i - 1].y);
    p.s = len;
    if (p.x === x && p.y === y) stop = len;
    if (p.x === end.x && p.y === end.y) join = len;
  }
  return { ...base, base, bay: name, pts, len, entry, exit, stop, join, stand: bay };
}
export const spurs = [
  spur(edges[1], 'South', 12, 387, 569, 646, 0),
  spur(edges[4], 'East', 83, 458, 1032, 384, -2.0),
  spur(edges[4], 'North', 630, 1030, 696, 235, Math.PI),
  spur(edges[5], 'West', 158, 569, 59, 342, Math.PI / 2),
];
