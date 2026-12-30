import { edges, spurs } from '../world/route-map.js';
const cyan = '#4bd5fa',
  gold = '#ffbd32',
  red = '#ff755e';
function prepare(canvas) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return [];
  const scale = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(w * scale) || canvas.height !== Math.round(h * scale)) {
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
  }
  const g = canvas.getContext('2d');
  g.setTransform(scale, 0, 0, scale, 0, 0);
  g.clearRect(0, 0, w, h);
  g.lineJoin = g.lineCap = 'round';
  return [g, w, h];
}
function line(g, x1, y1, x2, y2, c, width = 1) {
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.strokeStyle = c;
  g.lineWidth = width;
  g.stroke();
}
function dot(g, x, y, r, c) {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}
export function chart(canvas, a, id, small = false, tint = cyan) {
  const [g, w, h] = prepare(canvas);
  if (!g) return;
  const color = tint;
  const ref = !small && { steer: 'steerRef', speed: 'speedRef' }[id];
  const points = a.history.slice(-151);
  const finite = points.map((h) => h.values[id]).filter(Number.isFinite);
  if (ref) finite.push(...points.map((h) => h.values[ref]));
  let lo = Math.min(...finite),
    hi = Math.max(...finite);
  if (!finite.length) {
    lo = 0;
    hi = 1;
  }
  const gps = /^(gps|goal)(Lat|Lon)$/.test(id);
  const pad = gps
    ? Math.max(0.000002, (hi - lo) * 0.17)
    : Math.max(0.05, Math.abs(hi) * 0.008, (hi - lo) * 0.17);
  hi += pad;
  lo -= pad;
  const left = small ? 1 : gps ? 68 : 47,
    top = small ? 1 : 9,
    bottom = h - (small ? 1 : 23),
    right = w - (small ? 2 : 15);
  const total = 30;
  const X = (t) => left + ((right - left) * (t - a.now + 30)) / total,
    Y = (v) => bottom - ((bottom - top) * (v - lo)) / (hi - lo);
  if (!small) {
    g.font = '10px Inter, sans-serif';
    g.textAlign = 'right';
    g.textBaseline = 'middle';
    g.fillStyle = '#91a4b9';
    for (const fraction of [0, 0.5, 1]) {
      const val = lo + (hi - lo) * fraction,
        y = Y(val);
      line(g, left, y, right, y, '#2a3645');
      g.fillText(val.toFixed(gps ? 6 : hi - lo < 0.6 ? 2 : hi - lo > 30 ? 0 : 1), left - 9, y);
    }
    g.textAlign = 'center';
    for (let i = -30; i <= 0; i += w < 420 ? 10 : 5) {
      const x = X(a.now + i);
      g.fillText(i === 0 ? 'Now' : i + 's', x, h - 7);
    }
  }
  const gradient = g.createLinearGradient(0, 0, 0, bottom);
  gradient.addColorStop(0, color + '46');
  gradient.addColorStop(1, color + '02');
  let path = [];
  function trace() {
    if (!path.length) return;
    g.beginPath();
    for (const [x, y] of path) g.lineTo(x, y);
    g.strokeStyle = color;
    g.lineWidth = small ? 1.4 : 2;
    g.stroke();
    const last = path.at(-1);
    g.lineTo(last[0], bottom);
    g.lineTo(path[0][0], bottom);
    g.closePath();
    g.fillStyle = gradient;
    g.fill();
    path = [];
  }
  for (const s of points) {
    const v = s.values[id];
    if (Number.isFinite(v)) path.push([X(s.time), Y(v)]);
    else trace();
  }
  if (!small && path.length) {
    const [x, y] = path.at(-1);
    dot(g, x, y, 6, color + '40');
    dot(g, x, y, 3, color);
  }
  trace();
  if (ref) {
    g.beginPath();
    g.setLineDash([5, 4]);
    g.strokeStyle = gold;
    g.lineWidth = 1.6;
    for (const pt of points) g.lineTo(X(pt.time), Y(pt.values[ref]));
    g.stroke();
    g.setLineDash([]);
  }
}
export function map(canvas, fleet, index) {
  const [g, w, h] = prepare(canvas);
  if (!g) return;
  const z = Math.min((w - 15) / 2600, (h - 19) / 2020),
    X = (x) => w / 2 + (x - 1300) * z,
    Y = (y) => h / 2 + (y - 1010) * z;
  g.font = '600 9px Inter,sans-serif';
  for (const [thick, c] of [
    [11, '#394c5d'],
    [7, '#1b2834'],
    [1, '#62869b'],
  ]) {
    for (const e of [...spurs, ...edges]) {
      g.lineWidth = thick;
      g.strokeStyle = c;
      g.beginPath();
      for (const p of e.pts) g.lineTo(X(p.x), Y(p.y));
      g.stroke();
    }
  }
  g.fillStyle = '#afbfcd';
  g.textAlign = 'center';
  g.fillText('Wash', X(2360), Y(1430) + 9);
  g.fillText('Tip', X(2370), Y(1190) - 11);
  g.fillText('Dig', X(1130), Y(800) + 17);
  for (const [x, y] of [
    [2370, 1190],
    [2535, 1430],
    [1130, 800],
  ])
    g.fillRect(X(x) - 3, Y(y) - 3, 6, 6);
  for (const [x, y] of fleet.points) dot(g, X(x), Y(y), 4, red);
  for (const a of fleet.assets) {
    const p = a.run.truck.pose,
      x = X(p.x),
      y = Y(p.y),
      sel = a.index === index;
    const c = a.run.truck.parked ? red : sel ? gold : cyan;
    if (sel) dot(g, x, y, 11, c + '48');
    dot(g, x, y, sel ? 6 : 5, '#0c1723');
    dot(g, x, y, sel ? 4.5 : 3.5, c);
  }
}
