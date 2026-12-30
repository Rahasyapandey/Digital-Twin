import { hypot, clamp, mix, atan2 } from '../shared/math.js';

// The dispatcher uses plan coordinates in decimetres. The start,
// loading and dumping points are the endpoints of the named edges.
const width = 2600,
  height = 2020;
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
// A drive-through workshop, a split at the rim and two separate spiral lanes.
// The loaded route doubles back around the face on the OUTSIDE of the ramp.
export const stops = {
  start: { x: 300, y: 1580 },
  load: { x: 1130, y: 800 },
  dump: { x: 2370, y: 1190 },
  plant: { x: 2535, y: 1430 },
};
export const slotPitch = 124;
const edges = [
  ['start', 'A', line(300, 1580, 1280, 1580)],
  ['A', 'B', line(1280, 1580, 1679, 1580), 'main'],
  [
    'A',
    'B',
    curve(
      1280,
      1580,
      [1362, 1580, 1368, 1474, 1455, 1474],
      [1474, 1474, 1492, 1474, 1510, 1474],
      [1604, 1474, 1597, 1580, 1679, 1580],
    ),
    'bypass',
  ],
  [
    'B',
    'load',
    curve(
      1679,
      1580,
      [1840, 1580, 1890, 1510, 2010, 1470],
      [2190, 1410, 2210, 1310, 2210, 1110],
      [2210, 934, 2255, 925, 2230, 720],
      [2205, 515, 2020, 500, 1905, 418],
      [1750, 307, 1665, 342, 1450, 342],
      [1210, 342, 1185, 300, 920, 300],
      [767, 300, 685, 374, 585, 422],
      [431, 496, 398, 578, 398, 769],
      [398, 908, 478, 961, 576, 1035],
      [725, 1146, 759, 1186, 990, 1186],
      [1165, 1186, 1210, 1142, 1395, 1142],
      [1545, 1142, 1740, 1178, 1740, 984],
      [1740, 889, 1645, 794, 1522, 794],
      [1332, 794, 1320, 800, 1130, 800],
    ),
  ],
  [
    'load',
    'split',
    curve(
      1130,
      800,
      [1000, 800, 1000, 620, 1130, 620],
      [1335, 620, 1364, 598, 1530, 598],
      [1775, 598, 1935, 706, 1935, 900],
      [1935, 1145, 1887, 1314, 1640, 1314],
      [1392, 1314, 1210, 1340, 961, 1340],
      [684, 1340, 645, 1280, 453, 1154],
      [249, 1020, 213, 972, 213, 754],
      [213, 505, 303, 376, 486, 286],
      [659, 201, 690, 136, 928, 136],
      [1111, 136, 1258, 166, 1433, 166],
      [1721, 166, 1820, 132, 2025, 303],
      [2165, 420, 2374, 418, 2405, 692],
    ),
  ],
  // A separate westbound yard road is used only at shift end or on explicit orders.
  [
    'yard',
    'start',
    curve(1436, 1840, [1060, 1840, 727, 1840, 300, 1840], [106, 1840, 106, 1580, 300, 1580]),
  ],
  ['split', 'dump', curve(2405, 692, [2428, 887, 2370, 946, 2370, 1190])],
  [
    'split',
    'plant',
    curve(2405, 692, [2428, 875, 2535, 857, 2535, 1090], [2535, 1200, 2535, 1320, 2535, 1430]),
  ],
  ['dump', 'merge', curve(2370, 1190, [2370, 1515, 2194, 1545, 2000, 1708])],
  [
    'plant',
    'merge',
    curve(2535, 1430, [2535, 1520, 2547, 1652, 2449, 1702], [2322, 1767, 2110, 1618, 2000, 1708]),
  ],
  ['merge', 'yard', curve(2000, 1708, [1811, 1867, 1714, 1840, 1436, 1840])],
  // Empty trucks turn directly back to the rim junction, clear of the workshop.
  [
    'yard',
    'A',
    curve(1436, 1840, [1292, 1840, 1174, 1835, 1174, 1704], [1174, 1626, 1207, 1580, 1280, 1580]),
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
  let hi = pts.length - 1;
  while (i < hi) {
    const mid = (i + hi) >> 1;
    if (pts[mid].s < s) i = mid + 1;
    else hi = mid;
  }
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
// Locate each turnout from its surveyed centre. Offsets face the outside wall.
function turnout(name, x, y, dx, dy) {
  const base = edges[4];
  const nearest = base.pts.reduce((a, b) =>
    hypot(b.x - x, b.y - y) < hypot(a.x - x, a.y - y) ? b : a,
  );
  const p = sample(base, nearest.s);
  return spur(base, name, nearest.s - 197, nearest.s + 197, p.x + dx, p.y + dy, p.a);
}
export const spurs = [
  spur(edges[1], 'South', 12, 387, 1480, 1661, 0),
  turnout('East', 1935, 968, 94, 0),
  turnout('West', 213, 757, -96, 0),
  turnout('North', 1180, 152, 0, -86),
];
// Both the preview and the dispatch view use these survey distances.
export const roadLength = (e) => Math.round(e.len) / 10;
