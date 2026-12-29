import { sample } from '../world/route-map.js';
import { D, n, deg } from './trace-values.js';
import { clamp } from '../shared/math.js';
const ink = '#0a151f',
  gray = '#87a7bd',
  cyan = '#5bdafa',
  gold = '#ffc452',
  mint = '#51e4b0',
  red = '#ff826f';
function drawing(canvas) {
  const w = canvas.clientWidth,
    h = canvas.clientHeight,
    ratio = Math.min(devicePixelRatio, 2);
  if (!w || !h) return;
  if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
    canvas.width = Math.round(w * ratio);
    canvas.height = Math.round(h * ratio);
  }
  const g = canvas.getContext('2d');
  g.setTransform(ratio, 0, 0, ratio, 0, 0);
  g.clearRect(0, 0, w, h);
  g.lineCap = g.lineJoin = 'round';
  function path(points, c, t = 1, dash = []) {
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.setLineDash(dash);
    g.lineWidth = t;
    g.strokeStyle = c;
    g.stroke();
    g.setLineDash([]);
  }
  function box(x, y, a, b, col, rad = 2, border) {
    g.beginPath();
    g.roundRect(x, y, a, b, rad);
    g.fillStyle = col;
    g.fill();
    if (border) {
      g.strokeStyle = border;
      g.lineWidth = 1;
      g.stroke();
    }
  }
  function dot(x, y, r, c, edge, weight = 1) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = c;
    g.fill();
    if (edge) {
      g.strokeStyle = edge;
      g.lineWidth = weight;
      g.stroke();
    }
  }
  function label(x, y, s, c, align = 'center', sz = 11) {
    g.font = '600 ' + sz + 'px Inter,sans-serif';
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillStyle = c;
    g.lineWidth = 4;
    g.strokeStyle = ink;
    g.strokeText(s, x, y);
    g.fillText(s, x, y);
  }
  return { g, w, h, dot, label, path, box };
}
// Heading-up view of the recorded road centreline, waypoint and actual sampled returns.
// The truck is a locator glyph. Path width is decorative, never used for collision tests.
export function drawField(canvas, f, scanMode) {
  const draw = drawing(canvas);
  if (!draw) return;
  const { g, w, h, path, dot, label, box } = draw;
  const c = f.control,
    o = c.obs,
    cx = w * 0.5,
    cy = h * (scanMode ? 0.78 : 0.73),
    scale = scanMode ? Math.min(w / 550, h / 455) : Math.min(w / 155, h / 130);
  const cs = Math.cos(o.yaw),
    sn = Math.sin(o.yaw);
  const xy = (x, y) => [
    cx + ((y - o.y) * cs - (x - o.x) * sn) * scale,
    cy - ((x - o.x) * cs + (y - o.y) * sn) * scale,
  ];
  const route = [];
  let remaining = scanMode ? 440 : 180;
  for (let i = 0; i < f.path.length && remaining > 0; i++) {
    const e = f.path[i],
      s = i === 0 ? f.progress : 0,
      stop = e.bay && !f.leaving && !e.pass ? e.stop : e.len;
    const span = Math.min(remaining, stop - s);
    for (let j = i === 0 ? -Math.min(115, s) : 0; j < span; j += 2) {
      const p = sample(e, s + j);
      route.push(xy(p.x, p.y));
    }
    remaining -= Math.max(0, span);
  }
  if (route.length) {
    path(route, '#30485c', Math.max(9, scale * 50));
    path(route, '#1b3040', Math.max(6, scale * 50 - 2));
    path(route, '#5386a2', 1.6, [5, 6]);
  }
  const interval = scanMode ? 100 : 30;
  for (let i = 1; i <= 4; i++) {
    const rad = i * interval * scale;
    if (rad > cy) break;
    dot(cx, cy, rad, 'transparent', '#b0dafa20');
  }
  for (const device of o.evidence.beams) {
    const src = xy(device.src.x, device.src.y),
      points = device.points;
    const color = device.key === 'radar' ? mint : cyan;
    for (let i = 0; i < points.length; i += 3) {
      const [x, y] = xy(points[i], points[i + 1]),
        code = points[i + 2],
        hazard = code === 2 && device.key !== 'rear';
      path([src, [x, y]], hazard ? '#ff806395' : color + (scanMode ? '39' : '20'), 0.85);
      if (code) dot(x, y, hazard ? 2.6 : 1.45, hazard ? red : color);
    }
    dot(...src, 2.6, color, ink);
  }
  path(
    [
      [cx, cy],
      [cx, 8],
    ],
    '#d1e5f18c',
    1.4,
    [3, 4],
  );
  const marker = scanMode ? 0.6 : 1;
  g.save();
  g.translate(cx, cy);
  g.scale(marker, marker);
  box(-10, -19, 20, 36, '#ec9a14', 3, '#ffd88c');
  for (const s of [-1, 1])
    for (const y of [-11, 10]) {
      g.save();
      g.translate(11 * s, y);
      g.rotate(y < 0 ? o.steer : 0);
      box(-2.4, -5, 4.8, 10, ink, 1, gray);
      g.restore();
    }
  box(-9, -14, 18, 6, '#113043');
  box(-8, -4, 16, 19, '#9b6312', 1, gold);
  for (let i = 0; i < 3; i++)
    path(
      [
        [-6, i * 5],
        [6, i * 5],
      ],
      '#e8a535',
    );
  g.restore();
  if (!c.holding) {
    const target = xy(c.goal.x, c.goal.y),
      [x, y] = target;
    path([[cx, cy], target], gold, 2.2);
    dot(x, y, 8, '#ffc45227', gold, 1.5);
    dot(x, y, 3.5, gold, ink);
    const s = x < cx ? -1 : 1;
    const lateral = 10 * c.lookahead * Math.sin(c.error / D);
    const lx = clamp(x + (scanMode ? 32 : 65) * s, 70, w - 70),
      ly = clamp(y - (scanMode ? 42 : 26), 16, cy - 31);
    path(
      [
        [x, y - 8],
        [lx, ly],
      ],
      gold,
      1,
    );
    label(
      lx,
      ly - 1,
      scanMode || Math.abs(lateral) < 0.05
        ? 'Target'
        : 'Target · ' + n(Math.abs(lateral), 1) + ' cm ' + (s < 0 ? 'left' : 'right'),
      gold,
      'center',
      10.5,
    );
  } else label(cx, cy + marker * 20 + 10, 'Holding', gold);
  const d = scanMode ? 100 : 20;
  const ay = h - 13;
  path(
    [
      [12, ay - 4],
      [12, ay],
      [12 + d * scale, ay],
      [12 + d * scale, ay - 4],
    ],
    gray,
  );
  label(12 + d * scale * 0.5, ay - 11, d / 10 + ' m', gray, 'center', 10);
  label(w - 11, h - 14, 'Heading up', gray, 'right', 10);
  label(12, 15, scanMode ? 'Forward scan' : 'Route centreline', gray, 'left', 10);
  const ex = o.evidence.example;
  if (scanMode && ex.hazard) {
    const [x, y] = xy(ex.x, ex.y);
    dot(x, y, 6, 'transparent', red);
    label(clamp(x + 48, 45, w - 44), clamp(y - 13, 12, h - 12), n(ex.distance / 10) + ' m', red);
  }
}
function tire(draw, x, y, a, theta, pressure, ref) {
  const { g, box, path } = draw;
  g.save();
  g.translate(x, y);
  if (ref != null) {
    g.save();
    g.rotate(ref);
    g.setLineDash([4, 3]);
    g.strokeStyle = gold;
    g.lineWidth = 1.6;
    g.strokeRect(-16, -33, 32, 66);
    g.restore();
  }
  g.rotate(a);
  box(-12, -28, 24, 56, '#0a1017', 5, cyan);
  g.save();
  g.beginPath();
  g.rect(-11, -26, 22, 52);
  g.clip();
  for (let i = -5; i <= 5; i++) {
    const q = i * 8 - ((theta * 48) % 8);
    path(
      [
        [-9, q],
        [0, q + 4],
        [9, q],
      ],
      '#42596f',
      2.5,
    );
  }
  g.restore();
  box(-2.5, -18, 5, 36, '#1a303e', 2);
  path(
    [
      [0, -24],
      [0, 23],
    ],
    cyan,
    1.8,
  );
  if (pressure > 0) {
    g.globalAlpha = 0.48 + pressure * 0.52;
    box(x < 0 ? 12 : -17, -11, 5, 22, red, 2);
  }
  g.restore();
}
export function drawMechanism(canvas, f, branch) {
  const draw = drawing(canvas);
  if (!draw) return;
  const { g, w, h, path, dot, box, label } = draw,
    c = f.control,
    v = c.actuation,
    motor = v.servo,
    p = f.after,
    b = f.mechanism.hoist,
    wheel = f.mechanism.wheel;
  g.save();
  g.translate(w / 2, h / 2);
  const z = Math.min((w - 14) / 316, (h - 6) / 168);
  g.scale(z, z);
  function rotor(x, y, r, theta, col) {
    dot(x, y, r + 4, '#193041', '#456277');
    dot(x, y, r, '#0d1824', col, 1.3);
    g.save();
    g.translate(x, y);
    g.rotate(theta);
    for (let i = 0; i < 8; i++) {
      g.rotate(Math.PI / 4);
      path(
        [
          [0, -r + 2],
          [0, -r + 5],
        ],
        '#517186',
        1.5,
      );
    }
    path(
      [
        [0, 0],
        [0, -r + 4],
      ],
      col,
      2.7,
    );
    dot(0, 0, 3, col);
    g.restore();
  }
  if (branch === 'steer') {
    const shift = motor.rack * 88;
    const x = 108;
    box(-x, -7, 2 * x, 14, '#385064', 4, '#527189');
    box(-74, -18, 148, 36, '#1a3243', 7, '#53738a');
    box(-66 + shift, 7, 132, 8, '#a4b9c9', 1);
    for (let i = -8; i < 9; i++) box(i * 6.5 + shift - 2, 4, 4, 5, '#a4b9c9', 0.6);
    for (const s of [-1, 1]) {
      const pivot = [s * 78 + 14 * Math.sin(p.steer), 12 * Math.cos(p.steer)];
      path([[s * 66 + shift, 11], pivot, [s * x, 0]], cyan, 3);
      dot(...pivot, 4, '#1b3546', cyan);
      tire(draw, s * x, 0, p.steer, wheel.turns, 0, c.steer);
    }
    rotor(0, -9, 16, motor.shaftAfter, mint);
    label(
      0,
      -54,
      'Servo  ' + n((motor.shaftRate * 30) / Math.PI, 1, true) + ' rpm',
      mint,
      'center',
      12,
    );
    path(
      [
        [0, -42],
        [0, -31],
      ],
      gray,
      1,
    );
    label(0, 37, 'Rack  ' + n(motor.rack * 1000, 2, true) + ' mm', '#cadce8', 'center', 12);
    path(
      [
        [-131, 64],
        [-115, 64],
      ],
      gold,
      1.8,
      [3, 2],
    );
    label(-110, 65, 'Requested', gold, 'left');
    path(
      [
        [25, 64],
        [42, 64],
      ],
      cyan,
      2,
    );
    label(48, 65, 'Applied', cyan, 'left');
  } else if (branch === 'drive') {
    const count = f.mechanism.kind === 1 ? 3 : 2;
    const offset = count === 3 ? [-47, 0, 47] : [-43, 43];
    for (const s of [-1, 1]) box(s * 25 - 4, -52, 8, 104, '#314959', 1);
    for (const y of offset) {
      box(-54, y - 4, 108, 8, '#7898ae', 2);
      for (const s of [-1, 1]) {
        g.save();
        g.scale(0.67, 0.67);
        tire(draw, s * 88, y / 0.67, y === offset[0] ? p.steer : 0, wheel.turns, c.brake / 100);
        g.restore();
        if (y === offset.at(-1))
          rotor(s * 28, y, 10, wheel.turns * Math.PI * 36, v.motorNm ? mint : gray);
      }
    }
    label(-149, -43, 'Brake', red, 'left', 12);
    label(-149, -25, n(v.brakeBar, 1) + ' bar', '#dce6ef', 'left', 12);
    label(148, 21, 'Rear motors', mint, 'right', 11);
    label(148, 38, n(v.motorNm, 0) + ' N·m', '#dce6ef', 'right', 11);
    label(0, -74, 'Front', gray, 'center', 10);
    rotor(0, 0, 14, wheel.turns * Math.PI * 2, cyan);
  } else {
    g.translate(0, 21);
    g.scale(0.82, 0.82);
    const x = 90,
      y = 23,
      a = (p.bed * 48) / D;
    box(-116, y + 2, 225, 14, '#425767', 4);
    for (const j of [-84, 74]) rotor(j, 48, 19, 0, gray);
    const tip = [x - 103 * Math.cos(a), y - 103 * Math.sin(a)];
    path([[-7, 33], tip], '#b3cfda', 8);
    path(
      [
        [-7, 33],
        [-7 + (tip[0] + 7) * 0.37, 33 + (tip[1] - 33) * 0.37],
      ],
      cyan,
      14,
    );
    g.save();
    g.translate(x, y);
    g.rotate(a);
    box(-154, -13, 161, 14, gold, 2);
    box(-155, -33, 7, 28, gold, 2);
    for (let j = 0; j < 8; j++) box(-145 + j * 19, -11, 13, 8, '#b07b25', 1);
    g.restore();
    dot(x, y, 5, '#132535', gold);
    dot(...tip, 4, '#132535', cyan);
    rotor(-117, -23, 13, p.pumpTurns * Math.PI * 2, mint);
    label(-150, -48, n(b.rpm, 0) + ' rpm', mint, 'left', 12);
    label(150, -58, n(p.bed * 48) + '°', gold, 'right', 14);
    label(-8, 65, n(b.stroke * 1000, 1) + ' mm', cyan, 'center', 12);
  }
  g.restore();
}
