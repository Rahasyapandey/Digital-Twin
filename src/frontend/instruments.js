import { red, gold, mint, muted, ivory, cyan } from './colors.js';
import { titles, station } from '../world/scenarios.js';
import { round, tau, sin, PI, cos, floor } from '../shared/math.js';

export function panel(truck, draw) {
  const { g, local, rect, seg, label, stroke, path, fill, circle, done } = draw;
  const t = truck;
  local(1200, 0);
  rect(0, 0, 360, 760, '#101a20');
  seg(0, 0, 0, 760, '#314047', 2);
  const col = t.block ? red : t.state === 'loading' || t.cargo ? gold : mint;
  label('TRUCK  01', 23, 29, 15, muted, 700);
  label(
    t.quality === 'Lost' ? 'OFFLINE' : t.quality === 'Dust' ? 'LOW VISIBILITY' : 'ONLINE',
    337,
    29,
    14,
    t.quality === 'Lost' ? red : t.quality === 'Dust' ? gold : mint,
    700,
    'right',
  );
  label(titles[t.state], 22, 68, 30, col, 700);
  label(
    t.state === 'complete' ? 'Back at start' : 'Target   /   ' + station[t.target],
    23,
    104,
    18,
    ivory,
    500,
  );
  const guide = (y) => seg(22, y, 338, y, '#2b3a42');
  guide(130);
  for (const [x, str, value] of [
    [23, 'SPEED', (t.v * 0.36).toFixed(1) + ' km/h'],
    [201, 'PAYLOAD', round(t.cargo * 100) + '%'],
  ]) {
    label(str, x, 158, 14, muted);
    label(value, x, 192, 25, ivory, 600);
  }
  rect(201, 211, 133, 4, '#334449', 2);
  if (t.cargo > 0.01) rect(201, 211, 133 * t.cargo, 4, gold, 1);
  guide(235);
  label('SENSOR VIEW', 23, 262, 15, ivory, 700);
  label('Top view', 337, 262, 14, muted, 500, 'right');
  const cx = 177,
    cy = 421,
    scale = 0.46;
  rect(22, 284, 316, 205, '#091317', 9);
  g.save();
  g.beginPath();
  g.rect(22, 284, 316, 205);
  g.clip();
  for (let i = 1; i <= 3; i++) {
    g.beginPath();
    g.arc(cx, cy, 46 * i, 0, tau);
    stroke('#244046', 1);
    label(i * 10 + ' m', cx + 8, cy - 46 * i + 9, 12, '#8aa7ad', 500);
  }
  for (let i = -3; i <= 3; i++)
    seg(cx, cy, cx + 158 * sin((i * PI) / 6), cy - 158 * cos((i * PI) / 6), '#24383e', 1);
  for (let s of t.scans) {
    const dir = s.key === 'rear' ? -1 : 1,
      c = s.key === 'radar' ? gold : dir > 0 ? mint : cyan;
    const pt = s.rays.map((r) => ({ x: cx + r.side * dir * scale, y: cy - r.ahead * dir * scale }));
    path([{ x: cx, y: cy }, ...pt], true);
    fill(c + '0e');
    s.rays.forEach((r, i) => {
      if (r.hit) circle(pt[i].x, pt[i].y, r.hazard ? 2.8 : 1.5, r.hazard ? red : c);
    });
  }
  path(
    [
      [cx, cy - 10],
      [cx + 7, cy + 7],
      [cx, cy + 4],
      [cx - 7, cy + 7],
    ],
    true,
  );
  fill(ivory);
  if (t.quality === 'Lost') label('Sensor stream paused', cx, 363, 17, red, 700, 'center');
  done();
  for (const [x, c, t] of [
    [28, mint, 'Front'],
    [120, cyan, 'Rear'],
    [211, gold, 'Radar'],
  ]) {
    circle(x, 506, 4, c);
    label(t, x + 11, 507, 15, muted, 500);
  }
  const nearest = (v) =>
    t.quality === 'Lost' ? 'No data' : v === null ? 'Clear' : (v / 10).toFixed(1) + ' m';
  const row = (s, value, y, color = ivory) => {
    label(s, 23, y, 16, muted, 500);
    label(value, 337, y, 16, color, 600, 'right', true);
  };
  row(
    'Front LiDAR',
    t.quality === 'Dust' && t.front === null ? '8 m limit' : nearest(t.front),
    541,
    t.front !== null || t.quality === 'Lost' ? red : ivory,
  );
  row('Rear LiDAR', nearest(t.rear), 570);
  row('Front radar', nearest(t.radar), 599, t.radar !== null ? red : ivory);
  guide(621);
  row('IMU yaw rate', ((-t.yawRate * 180) / PI).toFixed(1) + '°/s', 647);
  row('Acceleration', (t.acc / 10).toFixed(1) + ' m/s²', 678);
  row('Bed angle', round(t.bed * 48) + '°', 709);
  row('Wheel speed', (t.v / 10).toFixed(1) + ' m/s', 738);
  done();
}
export function clock(t) {
  return [floor(t / 60), floor(t % 60)].map((n) => ('0' + n).slice(-2)).join(':');
}
