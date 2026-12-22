import { edges } from '../world/route-map.js';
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
export function chart(canvas, a, id, small = false, projected = null, tint = cyan) {
  const [g, w, h] = prepare(canvas);
  if (!g) return;
  const f = a.issues.find((f) => f.key === id),
    color = f ? (f.level === 2 ? red : gold) : tint;
  const points = a.history.slice(-151);
  const finite = points.map((h) => h.values[id]).filter(Number.isFinite);
  const projection = projected && projected.eta > 0 && f;
  let lo = Math.min(...finite),
    hi = Math.max(...finite);
  if (!finite.length) {
    lo = 0;
    hi = 1;
  }
  if (projection) {
    lo = Math.min(lo, f.threshold);
    hi = Math.max(hi, f.threshold);
  }
  const pad = Math.max(0.05, Math.abs(hi) * 0.008, (hi - lo) * 0.17);
  hi += pad;
  lo -= pad;
  const left = small ? 1 : 47,
    top = small ? 1 : 9,
    bottom = h - (small ? 1 : 23),
    right = w - (small ? 2 : 15);
  const total = 30 + (projection ? Math.max(8, projected.eta) : 0);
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
      g.fillText(val.toFixed(hi - lo < 0.6 ? 2 : hi - lo > 30 ? 0 : 1), left - 9, y);
    }
    g.textAlign = 'center';
    for (let i = -30; i <= 0; i += w < 420 ? 10 : 5) {
      const x = X(a.now + i);
      g.fillText(i === 0 ? 'Now' : i + 's', x, h - 7);
    }
    if (f && f.start >= a.now - 30) {
      const x = X(f.start);
      g.setLineDash([3, 4]);
      line(g, x, top, x, bottom, gold);
      g.setLineDash([]);
      g.fillStyle = gold;
      g.textAlign = x > right - 55 ? 'right' : 'left';
      g.fillText('Fault', x + (g.textAlign === 'right' ? -5 : 5), top + 6);
    }
    if (projection) {
      const x = X(a.now + projected.eta),
        y = Y(f.threshold);
      g.setLineDash([5, 4]);
      line(g, X(a.now), Y(projected.last), x, y, gold, 2);
      line(g, left, y, right, y, red);
      g.setLineDash([]);
      dot(g, x, y, 3, red);
      g.textAlign = 'right';
      g.fillStyle = red;
      g.fillText('Limit', right - 6, y + (y > h / 2 ? -9 : 10));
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
}
export function map(canvas, fleet, index) {
  const [g, w, h] = prepare(canvas);
  if (!g) return;
  const z = Math.min((w - 15) / 1100, (h - 19) / 540),
    X = (x) => w / 2 + (x - 608) * z,
    Y = (y) => h / 2 + (y - 362) * z;
  g.font = '600 9px Inter,sans-serif';
  for (const [thick, c] of [
    [11, '#394c5d'],
    [7, '#1b2834'],
    [1, '#62869b'],
  ]) {
    for (const e of edges) {
      g.lineWidth = thick;
      g.strokeStyle = c;
      g.beginPath();
      for (const p of e.pts) g.lineTo(X(p.x), Y(p.y));
      g.stroke();
    }
  }
  g.fillStyle = '#afbfcd';
  g.textAlign = 'center';
  g.fillText('Crusher', X(340), Y(174) - 11);
  g.fillText('Load', X(962), Y(574) + 17);
  for (const [x, y] of [
    [338, 174],
    [962, 574],
  ])
    g.fillRect(X(x) - 3, Y(y) - 3, 6, 6);
  if (fleet.rock) dot(g, X(531), Y(574), 4, red);
  for (const a of fleet.assets) {
    const p = a.run.truck.pose,
      x = X(p.x),
      y = Y(p.y),
      sel = a.index === index;
    const c = a.level === 2 ? red : sel ? gold : cyan;
    if (sel) dot(g, x, y, 11, c + '48');
    dot(g, x, y, sel ? 6 : 5, '#0c1723');
    dot(g, x, y, sel ? 4.5 : 3.5, c);
  }
}
