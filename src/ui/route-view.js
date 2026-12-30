import { sites } from '../world/obstacles.js';
import { edges, spurs, width, height } from '../world/route-map.js';

// A plan view uses the same directed edges and captured, integrated pose as the 3D view.
export function drawRoute(canvas, f) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const g = canvas.getContext('2d'),
    scale = Math.min((w - 20) / width, (h - 12) / height);
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  const X = (x) => w / 2 + (x - width / 2) * scale,
    Y = (y) => h / 2 + (y - height / 2) * scale;
  g.lineJoin = 'round';
  g.lineCap = 'round';
  const stroke = (pts, color, width, dash = []) => {
    if (!pts.length) return;
    g.beginPath();
    g.setLineDash(dash);
    g.strokeStyle = color;
    g.lineWidth = width;
    pts.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p.x), Y(p.y)));
    g.stroke();
    g.setLineDash([]);
  };
  const dot = (p, r, c) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(X(p.x), Y(p.y), r, 0, Math.PI * 2);
    g.fill();
  };
  const label = (x, y, text, c = '#c7d8e7') => {
    g.font = '600 ' + (w < 395 ? 9 : 10) + 'px Inter, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 3;
    g.strokeStyle = '#0c151f';
    g.strokeText(text, x, y);
    g.fillStyle = c;
    g.fillText(text, x, y);
  };
  const roads = [...edges, ...spurs];
  for (const [size, col] of [
    [7, '#314758'],
    [5, '#1c2e40'],
    [1, '#547087'],
  ]) {
    for (const e of roads) stroke(e.pts, col, size, size === 1 ? [3, 4] : []);
  }
  if (f.closed) stroke(edges[2].pts, '#ef786c', 2, [5, 5]);
  for (const segment of f.path) {
    const e =
      f.rerouted && segment.name === 'main' && !segment.pass
        ? f.pass === 'South'
          ? spurs[0]
          : edges[2]
        : segment;
    if (f.unavailable && e.from === 'A') break;
    const end = e.bay && !f.leaving && !f.pass ? e.stop : e.len;
    stroke(
      e.pts.filter((p) => p.s <= end),
      '#42daba',
      3,
    );
    if (e.bay && !f.leaving && !f.pass) break;
  }
  for (const e of spurs) dot(e.stand, 3, f.target === e.bay.toLowerCase() ? '#ffbf37' : '#86a2b9');
  for (const [idx, first, name, offset] of [
    [0, true, 'Workshop', -12],

    [3, false, 'Excavation', 14],
    [6, false, 'Dumping bay', -13],
    [7, false, 'Wash plant', 16],
  ]) {
    const p = edges[idx].pts.at(first ? 0 : -1);
    dot(p, 4, '#0c151f');
    dot(p, 2.5, '#d7e6f1');
    label(X(p.x), Y(p.y) + offset, name);
  }
  label(X(1480), Y(1474) - 10, 'Bypass', f.closed ? '#ff776c' : '#9eafc1');
  label(X(1480), Y(1660) + 12, 'South road', f.rock ? '#ff9387' : '#9eafc1');
  for (const id of f.rocks) {
    const r = sites[id];
    dot(r, 7, '#ff776c');
    label(X(r.x), Y(r.y), '×', '#fff');
  }
  const o = f.control.obs,
    p = f.after;
  const goal = f.control.goal;
  const ray = o.evidence.example;
  stroke([o, ray], ray.hazard ? '#ff8976' : '#5598b8', 1.5, [3, 3]);
  dot(ray, 2, ray.hazard ? '#ff776c' : '#70bede');
  g.save();
  g.translate(X(p.x), Y(p.y));
  g.rotate(p.a);
  g.scale(0.67, 0.67);
  g.shadowBlur = 10;
  g.shadowColor = '#ffb935';
  g.fillStyle = '#ffbf37';
  g.strokeStyle = '#151310';
  g.lineWidth = 1.5;
  g.beginPath();
  g.roundRect(-10, -6, 20, 12, 2);
  g.fill();
  g.stroke();
  g.shadowBlur = 0;
  g.fillStyle = '#775120';
  g.fillRect(-8, -4, 10, 8);
  g.fillStyle = '#182331';
  g.fillRect(5, -4, 2, 8);
  g.fillStyle = '#fff2c8';
  g.beginPath();
  g.moveTo(12, -4);
  g.lineTo(18, 0);
  g.lineTo(12, 4);
  g.fill();
  g.restore();
  if (!f.control.holding && !f.control.dock) {
    dot(goal, 4, '#0c151f');
    dot(goal, 2.6, '#77dfff');
  }
}
