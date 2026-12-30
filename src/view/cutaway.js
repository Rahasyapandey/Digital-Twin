// The body and chassis are separate depth-tested passes. This makes the glass
// shell work on both WebGL and the bundled CPU rasterizer.
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { vehicle } from './vehicle.js';
import { software } from './fallback.js';
import { designs, pins, maxBed, reduction } from '../control/mechanisms.js';
import { profiles } from '../engine/catalog.js';
const V = (...p) => new T.Vector3(...p),
  pi = Math.PI,
  up = V(0, 1, 0);
const steel = 0xb5cadd,
  graphite = 0x203447,
  iron = 0x526c87,
  copper = 0xff8731,
  teal = 0x30e1bf,
  blue = 0x36c8ff,
  red = 0xff6042;
function link(mesh, a, b) {
  const delta = b.clone().sub(a);
  mesh.position.copy(a).lerp(b, 0.5);
  mesh.scale.y = delta.length();
  mesh.quaternion.setFromUnitVectors(up, delta.normalize());
}
function unit(p) {
  const shell = vehicle(p),
    skin = shell.root,
    parts = new T.Group(),
    floor = new T.Group(),
    wheels = [],
    hoists = [],
    motors = [],
    tray = new T.Group();
  const d = designs[p.kind],
    r = d.radius,
    art = p.axles === 3,
    front = art ? -2.6 : -2.18,
    back = art ? 2.6 : 2.05;
  const materials = new Map(),
    spares = [];
  function mesh(g, geo, color, x, y, z) {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({
          color,
          metalness: 0.27,
          roughness: 0.39,
          emissive: [blue, teal, copper, red].includes(color) ? color : 0,
          emissiveIntensity: 0.38,
        }),
      );
    const obj = new T.Mesh(geo, materials.get(color));
    obj.position.set(x, y, z);
    g.add(obj);
    return obj;
  }
  function box(g, x, y, z, w, h, l, color) {
    return mesh(g, new T.BoxGeometry(w, h, l), color, x, y, z);
  }
  function cyl(g, x, y, z, R, h, color, axis = 'z', n = 24) {
    const m = mesh(g, new T.CylinderGeometry(R, R, h, n), color, x, y, z);
    if (axis === 'z') m.rotation.x = pi / 2;
    if (axis === 'x') m.rotation.z = pi / 2;
    return m;
  }
  function bar(g, a, b, R, col) {
    const m = cyl(g, 0, 0, 0, R, 1, col, 'y', 9);
    link(m, V(...a), V(...b));
    return m;
  }
  function cable(nodes, col, R = 0.039) {
    const curve = new T.CatmullRomCurve3(
      nodes.map((p) => V(...p)),
      false,
      'centripetal',
    );
    mesh(parts, new T.TubeGeometry(curve, 24, R, 8, false), col, 0, 0, 0);
  }
  function group(g, x, y, z) {
    const k = new T.Group();
    k.position.set(x, y, z);
    g.add(k);
    return k;
  }
  // Combine fixed parts while keeping independently driven shafts, wheel hubs,
  // tie rods, pistons and brake pads accessible to the frame update.
  function batch(g) {
    const by = new Map();
    for (const m of [...g.children]) {
      if (!m.isMesh || spares.includes(m)) continue;
      m.updateMatrix();
      const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
      geo.applyMatrix4(m.matrix);
      geo.deleteAttribute('uv');
      if (!by.has(m.material)) by.set(m.material, []);
      by.get(m.material).push(geo);
      g.remove(m);
    }
    for (const [mat, list] of by) g.add(new T.Mesh(mergeGeometries(list), mat));
  }
  const tinted = [];
  skin.traverse((m) => {
    if (!m.isMesh) return;
    const base = m.material;
    const l = base.color.getHSL({}).l;
    const tire = Object.values(shell.wheels).includes(m.parent);
    const pale = new T.MeshStandardMaterial({
      color: tire
        ? l < 0.12
          ? 0x36536b
          : 0xacc7db
        : base.color.getHex() === p.color
          ? 0xb2e1fc
          : l < 0.11
            ? 0x577992
            : 0xd0ebf9,
      metalness: 0.24,
      roughness: 0.36,
    });
    tinted.push({ m, base, pale });
  });
  const bodyLines = [];
  function edge(g, pts) {
    for (let i = 1; i < pts.length; i++) bodyLines.push([g, V(...pts[i - 1]), V(...pts[i])]);
  }
  const len = art ? 4.46 : 4.98;
  const wide = art ? 1.46 : p.kind === 2 ? 1.42 : 1.64;
  const ht = p.kind === 2 ? 0.77 : art ? 1.08 : 1.27;
  for (const s of [-1, 1]) {
    edge(shell.bed, [
      [0.25, ht, s * wide],
      [-len, ht, s * wide],
      [-len, 0.07, s * wide],
      [0.2, 0.07, s * wide],
    ]);
    edge(skin, [
      [-3.58, 1.02, s * 1.7],
      [-3.58, 1.45, s * 1.7],
      [-1.39, 1.45, s * 1.7],
    ]);
    box(parts, 0, r + 0.38, s * 0.71, 6.18, 0.24, 0.17, iron);
    box(parts, 0.17, r + 0.26, s * 0.73, 6, 0.052, 0.21, steel);
  }
  for (const axle of art ? [front, 0.82, back] : [front, back]) {
    cyl(parts, axle, r, 0, 0.16, 3.04, iron);
    cyl(parts, axle, r, 0, 0.32, 0.76, graphite);
    for (const s of [-1, 1]) {
      const side = group(parts, axle, r, s * 1.4),
        rotor = group(side, 0, 0, 0);
      cyl(rotor, 0, 0, 0, r * 0.7, 0.39, graphite);
      cyl(rotor, 0, 0, s * 0.21, r * 0.625, 0.109, steel, 'z', 40);
      cyl(rotor, 0, 0, s * 0.28, r * 0.43, 0.151, iron);
      cyl(rotor, 0, 0, s * 0.379, r * 0.28, 0.067, graphite);
      cyl(rotor, 0, 0, s * 0.423, r * 0.17, 0.04, teal);
      for (let i = 0; i < 18; i++) {
        const a = (i * pi) / 9,
          point = (dist) => [r * dist * Math.cos(a), r * dist * Math.sin(a)];
        cyl(rotor, ...point(0.54), s * 0.27, 0.035, 0.018, graphite, 'z', 7);
        if (!(i % 2)) cyl(rotor, ...point(0.36), s * 0.38, 0.046, 0.081, steel, 'z', 6);
      }
      const pad = box(side, 0, 0.46 * r, s * 0.33, 0.48, 0.32, 0.28, red);
      box(side, 0, 0.6 * r, s * 0.15, 0.52, 0.18, 0.52, red);
      box(rotor, r * 0.49, 0, 0.287 * s, 0.18, 0.051, 0.04, copper);
      batch(rotor);
      wheels.push({ side, rotor, front: axle === front, pad, s });
      const top = [axle + 0.34, r + 0.89, s * 0.96],
        bot = [axle, r, s * 1.23];
      bar(parts, bot, top, 0.092, steel);
      for (let i = 0; i < 6; i++)
        cyl(
          parts,
          axle + 0.17 + i * 0.028,
          r + 0.44 + i * 0.072,
          s * (1.1 - i * 0.022),
          0.16,
          0.052,
          i % 2 ? steel : graphite,
          'y',
        );
    }
  }
  // Rear traction motor pair and reduction housings.
  for (const s of [-1, 1]) {
    const x = back - 0.96,
      z = 0.364 * s;
    const motor = group(parts, x, r, z);
    cyl(motor, 0, 0, 0, 0.23, 1.08, graphite, 'x');
    for (let i = 0; i < 14; i++) {
      const a = (2 * pi * i) / 14;
      box(
        motor,
        0,
        0.244 * Math.cos(a),
        0.244 * Math.sin(a),
        0.72,
        0.053,
        0.083,
        i % 3 ? copper : steel,
      ).rotation.x = a;
    }
    batch(motor);
    motors.push(motor);
    for (const dx of [-0.43, 0.43]) {
      cyl(parts, x + dx, r, z, 0.309, 0.12, steel, 'x');
      cyl(parts, x + dx + 0.07, r, z, 0.29, 0.025, graphite, 'x');
    }
    cyl(parts, back - 0.27, r, z, 0.154, 0.69, steel, 'x');
    for (let i = 0; i < 3; i++)
      cyl(parts, back - 0.23, r, s * (0.63 + i * 0.07), 0.32, 0.041, iron);
  }
  // Steering motor, rack, hydraulic valve body and electronic controller.
  const rack = box(parts, front + 0.41, r, 0, 0.132, 0.15, 2.77, steel);
  spares.push(rack);
  const servo = group(parts, front + 0.38, r + 0.28, 0);
  cyl(servo, 0, 0, 0, 0.218, 0.46, iron, 'x');
  for (let i = -2; i <= 2; i++) box(servo, 0.237, 0.052 * i, 0, 0.036, 0.018, 0.302, copper);
  const cpu = [-1.28, r + 1.15, 0.34];
  box(parts, -1.28, r + 0.88, 0, 1.43, 0.38, 1.55, graphite);
  box(parts, -1.28, r + 1.092, 0, 1.36, 0.063, 1.48, 0x128277);
  box(parts, -1.28, r + 1.151, 0.14, 0.64, 0.08, 0.68, steel);
  for (let i = -4; i <= 4; i++)
    box(parts, -1.28 + i * 0.067, r + 1.22, 0.14, 0.032, 0.11, 0.61, iron);
  for (const x of [-1.76, -0.8])
    for (let i = 0; i < 6; i++)
      box(parts, x, r + 1.15, -0.52 + i * 0.19, 0.18, 0.08, 0.112, i === 0 ? teal : graphite);
  box(parts, -0.28, r + 0.57, 0, 0.58, 0.46, 1.63, iron);
  for (let i = 0; i < 6; i++)
    cyl(parts, -0.28, r + 0.86, -0.68 + i * 0.27, 0.094, 0.28, i % 2 ? steel : copper, 'y');
  const pump = group(parts, 0.46, r + 0.54, 0);
  cyl(pump, 0, 0, 0, 0.285, 0.94, iron);
  for (let i = -2; i <= 2; i++) cyl(pump, 0, 0, i * 0.14, 0.308, 0.065, i === 0 ? copper : steel);
  box(pump, 0.301, 0, 0.04, 0.058, 0.05, 0.59, copper);
  tray.position.set(pins.hingeX, d.pivot, 0);
  parts.add(tray);
  for (const s of [-1, 1]) {
    box(tray, -2.18, 0, s * pins.z, 4.32, 0.097, 0.135, iron);
    cyl(tray, -pins.arm, 0, s * pins.z, 0.14, 0.26, steel);
    const foot = V(pins.footX, pins.footY, s * pins.z);
    const outer = cyl(parts, 0, 0, 0, 0.164, 1, 0xf39a24, 'y'),
      shaft = cyl(parts, 0, 0, 0, 0.097, 1, steel, 'y');
    spares.push(outer, shaft);
    hoists.push({ foot, s, outer, shaft });
    cable(
      [
        [-1.4, r + 1, s * 0.64],
        [-0.79, r + 0.87, s * 0.79],
        [-0.43, r + 0.64, s * 0.96],
        [0.12, r + 0.41, s * 0.94],
        [0.5, r + 0.2, s * 0.73],
        [back - 0.9, r + 0.09, s * 0.61],
      ],
      copper,
      0.061,
    );
    cable(
      [
        [-0.28, r + 0.74, s * 0.62],
        [0.21, r + 0.5, s * 1.1],
        [0.88, 1.1, s * 1.13],
      ],
      blue,
    );
    cable(
      [
        [-0.28, r + 0.74, s * 0.62],
        [-0.62, r + 0.65, s * 1.19],
        [front + 0.4, r + 0.62, s * 1.1],
        [front, r + 0.54, s * 1.4],
      ],
      red,
    );
    cable(
      [
        [-0.28, r + 0.69, s * 0.62],
        [0.2, r + 0.64, s * 0.84],
        [back - 0.17, r + 0.65, s * 1.26],
        [back, r + 0.54, s * 1.39],
      ],
      red,
    );
    cable(
      [
        [-3.73, 1.28, s * 0.66],
        [-3.1, 1.37, s * 0.88],
        [-2.74, 1.55, s * 0.9],
        [-1.6, r + 1, s * 0.7],
      ],
      blue,
    );
  }
  // Inertial unit in the cab and load pins underneath the tray.
  box(parts, -2.19, r + 1.27, 0.34, 0.37, 0.17, 0.26, teal);
  for (const side of [-1, 1]) {
    for (const x of [0.3, 2.31]) cyl(parts, x, d.pivot - 0.125, side * 0.89, 0.13, 0.2, blue, 'y');
  }
  const lidar = shell.spots.find((s) => s.id === 'visibility').pos.toArray();
  const radar = [art ? -3.99 : -3.72, 1.26, 0];
  box(parts, ...radar, 0.19, 0.25, 1.5, graphite);
  for (let i = -2; i <= 2; i++)
    box(parts, radar[0] - 0.101, 1.26, i * 0.261, 0.06, 0.105, 0.198, blue);
  cyl(parts, ...lidar, 0.207, 0.19, blue, 'y');
  cable([lidar, [lidar[0], lidar[1] - 0.42, 0], [-2.03, r + 1.44, 0], cpu], blue);
  const rear = [3.47, 1.28, 0];
  box(parts, ...rear, 0.16, 0.14, 1.25, blue);
  cable(
    [rear, [3.1, r + 0.3, -0.41], [2, r + 0.34, -0.85], [-0.64, r + 0.42, -0.89], cpu],
    teal,
    0.039,
  );
  batch(parts);
  const rock = group(floor, -6.47, 0, 0.02);
  const chunk = mesh(rock, new T.DodecahedronGeometry(0.64, 0), 0xac7855, 0, 0.38, 0);
  chunk.scale.set(1.1, 0.9, 1.3);
  for (let k = 0; k < 7; k++)
    mesh(
      rock,
      new T.DodecahedronGeometry(0.14 + k * 0.019),
      k % 2 ? 0x846757 : 0x987361,
      0.68 * Math.sin(k * 5),
      0.135,
      0.81 * Math.cos(k * 5),
    );
  function update(f, clear) {
    const p = f.after,
      c = f.control,
      h = f.mechanism,
      v = c.actuation;
    const turn = (p.roll ?? p.odo ?? 0) / 10 / r;
    shell.update({ ...p, control: c });
    for (const { m, base, pale } of tinted) m.material = clear ? pale : base;
    for (const w of wheels) {
      w.side.rotation.y = w.front ? -p.steer : 0;
      w.rotor.rotation.z = turn;
      w.pad.position.z = w.s * (0.45 - (0.131 * v.brakeBar) / 120);
      w.pad.material = materials.get(v.brakeBar ? red : iron);
    }
    rack.position.z = v.servo.rack;
    servo.rotation.x = v.servo.shaftAfter;
    motors.forEach((m) => (m.rotation.x = turn * reduction));
    pump.rotation.z = (p.pumpTurns || 0) * 2 * pi;
    tray.rotation.z = -p.bed * maxBed;
    for (const { s, foot, outer, shaft } of hoists) {
      const top = V(-pins.arm, 0, s * pins.z)
        .applyQuaternion(tray.quaternion)
        .add(tray.position);
      link(outer, foot, foot.clone().lerp(top, Math.min(0.84, 0.78 / foot.distanceTo(top))));
      link(shaft, foot, top);
    }
    return { cpu, radar, lidar, rear, back, front, r, rock };
  }
  return { skin, parts, floor, bodyLines, update };
}
export function cutaway(canvas, glass) {
  const buffer = document.createElement('canvas');
  const gl =
    new URLSearchParams(location.search).get('render') !== 'software' &&
    buffer.getContext('webgl2', { alpha: true, antialias: true });
  const render = gl
    ? new T.WebGLRenderer({ canvas: buffer, context: gl, antialias: true, alpha: true })
    : software(buffer);
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(31, 1, 0.1, 140),
    cache = new Map();
  const main = canvas.getContext('2d'),
    ink = glass.getContext('2d');
  scene.add(new T.HemisphereLight(0xe6f5ff, 0x869ab0, 1.8));
  for (const [x, y, z, tint, power] of [
    [-5, 7, 2, 0xffeed8, 2.54],
    [4, 5, -4, 0x9ad8ff, 2.12],
    [0, 1, 6, 0xe3f6ff, 0.72],
  ]) {
    const light = new T.DirectionalLight(tint, power);
    light.position.set(x, y, z);
    scene.add(light);
  }
  let f,
    trace,
    model,
    w,
    h,
    yaw = -0.69,
    pitch = 0.38,
    zoom = 1,
    drag,
    mode = 'glass',
    lines = [],
    labels = [],
    last = -1,
    phase = -1;
  const pixel = Math.min(gl ? 1.6 : 1.2, window.devicePixelRatio || 1);
  const project = (pt) => {
    const p = pt.clone().project(cam);
    return [((p.x + 1) * w) / 2, ((1 - p.y) * h) / 2];
  };
  const pt = (...coords) => project(V(...coords));
  function stroke(ctx, pts, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.stroke();
  }
  function paint() {
    if (!f || !canvas.clientWidth) return;
    if (w !== canvas.clientWidth || h !== canvas.clientHeight) {
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      for (const cv of [canvas, glass]) {
        cv.width = Math.round(w * pixel);
        cv.height = Math.round(h * pixel);
      }
      for (const ctx of [main, ink]) ctx.setTransform(pixel, 0, 0, pixel, 0, 0);
      render.setSize(canvas.width, canvas.height, false);
    }
    const hazard =
      f.control.obs.evidence.example.hazard && !f.control.dock && !f.mechanism.hoist.permit;
    const { r, cpu, radar, lidar, rear, front, back, rock } = model.update(f, mode === 'glass');
    const { skin, parts, floor } = model;
    const raised = f.after.bed;
    const example = f.control.obs.evidence.example;
    // Scale the same ray that triggered perception. Keep the modelled gap in the HUD.
    const gap = hazard ? Math.min(2.62, Math.max(0, example.ahead * 0.011)) : 0;
    rock.position.set(radar[0] - gap - 0.42, 0, -example.side * 0.011);
    const center = V(hazard ? -1.1 : 0, 1.55 + 1.92 * raised, 0);
    const dist = Math.max(((hazard ? 23.4 : 19.8) * h) / w, 16.15 + raised * 7.2) * zoom;
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    cam.position.setFromSphericalCoords(dist, pi / 2 - pitch, yaw).add(center);
    cam.lookAt(center);
    cam.updateMatrixWorld();
    main.clearRect(0, 0, w, h);
    main.save();
    const o = pt(0, 0, 0);
    for (const [x, z, radius] of [
      [0, 0, 4.5],
      [front, 1.32, 1.36],
      [back, 1.32, 1.36],
      [front, -1.32, 1.36],
      [back, -1.32, 1.36],
      ...(hazard ? [[rock.position.x, rock.position.z, 1.3]] : []),
    ]) {
      const [a, b] = pt(x, 0, z);
      main.save();
      main.translate(a, b);
      main.scale(1, 0.17 + 0.19 * Math.sin(pitch));
      const R = (h * radius) / (dist * 0.56),
        g = main.createRadialGradient(0, 0, 0, 0, 0, R);
      g.addColorStop(0, '#010813ad');
      g.addColorStop(1, '#01081300');
      main.fillStyle = g;
      main.fillRect(-R, -R, R * 2, R * 2);
      main.restore();
    }
    main.restore();
    const travel = ((f.after.roll || 0) / 10) % 1;
    for (let i = -6; i < 7; i++)
      stroke(
        main,
        [pt(i + travel, -0.01, -2.98), pt(i + travel + 0.4, -0.01, -2.98)],
        '#9cc7e653',
        1.8,
      );
    for (const z of [-2.4, 2.4])
      stroke(main, [pt(-10, -0.01, z), pt(10, -0.01, z)], '#82bde428', 1);
    const obs = f.control.obs,
      e = obs.evidence,
      reverse = !!f.control.dock,
      lift = !!f.mechanism.hoist.permit;
    const eye = reverse ? rear : radar;
    const loading = trace.mode === 'load';
    const origin = pt(...eye);
    const sample = e.beams.find((b) => b.key === (reverse ? 'rear' : e.example.key));
    if (!loading && !lift && sample) {
      const { points, src } = sample;
      for (let i = 0; i < points.length; i += 6) {
        const dx = points[i] - src.x,
          dy = points[i + 1] - src.y,
          cos = Math.cos(obs.yaw),
          sin = Math.sin(obs.yaw);
        const ax = -(dx * cos + dy * sin) / 10,
          bx = (dx * sin - dy * cos) / 10;
        const scale =
          points[i + 2] === 2
            ? Math.min(0.11, 2.62 / Math.max(0.01, Math.hypot(ax, bx)))
            : Math.min(1, 3.47 / Math.max(0.01, Math.hypot(ax, bx)));
        const target = pt(eye[0] + ax * scale, 0.66, eye[2] + bx * scale);
        stroke(
          main,
          [origin, target],
          points[i + 2] === 2 ? '#ff916a96' : '#63dcff56',
          points[i + 2] === 2 ? 1.7 : 1,
        );
        main.fillStyle = points[i + 2] === 2 ? '#ffb362' : '#6adaff96';
        main.fillRect(target[0] - 1, target[1] - 1, 2.3, 2.3);
      }
    }
    function pass(body, gear, env, alpha) {
      skin.visible = body;
      parts.visible = gear;
      floor.visible = env;
      render.render(scene, cam);
      main.globalAlpha = alpha;
      main.drawImage(buffer, 0, 0, w, h);
      main.globalAlpha = 1;
    }
    rock.visible = !!hazard;
    if (mode === 'solid') pass(true, false, true, 1);
    else {
      pass(false, true, true, 1);
      if (mode === 'glass') {
        pass(true, false, false, 0.37);
        for (const [group, a, b] of model.bodyLines)
          stroke(
            main,
            [project(group.localToWorld(a.clone())), project(group.localToWorld(b.clone()))],
            '#b6e6ff5c',
            0.88,
          );
      }
    }
    const steer = trace.mode === 'steering',
      brake = !lift && !steer && f.control.brake > 0;
    const side = Math.cos(yaw) > 0 ? 1 : -1;
    const from = lift
      ? [0.82, 1.35, side * 1.12]
      : loading
        ? [0.3, designs[f.mechanism.kind].pivot - 0.125, side * 0.89]
        : hazard || reverse
          ? eye
          : steer
            ? [-2.19, r + 1.27, 0.34]
            : [back, r, -side * 1.78];
    const device = lift
      ? [0.46, r + 0.54, 0]
      : steer
        ? [front + 0.4, r + 0.28, 0]
        : brake
          ? [front, r + 0.5, side * 1.7]
          : [back - 0.97, r, side * 0.38];
    const sensor = lift
      ? [
          pins.hingeX - pins.arm * Math.cos(raised * maxBed),
          designs[f.mechanism.kind].pivot + pins.arm * Math.sin(raised * maxBed),
          side * 1.12,
        ]
      : steer
        ? [front, r, side * 1.78]
        : [back, r, side * 1.78];
    const locations = [
      from,
      [-2.41, r + 1.2, 0.06],
      [-1.8, r + 1.14, -0.36],
      [-1.16, r + 1.19, -0.44],
      cpu,
      device,
      sensor,
    ];
    const path = (...ls) => ls.map((l) => pt(...l));
    const inpt = hazard
      ? [rock.position.x + 0.36, 0.72, rock.position.z]
      : reverse
        ? [5.96, 0.55, 0.1]
        : lift
          ? sensor
          : loading
            ? [0.34, 3.21, side * 0.51]
            : steer
              ? lidar
              : [back, r + 0.47, -side * 1.66];
    const lineA =
      lift || reverse || loading || (!steer && !hazard)
        ? [from, [from[0], r + 0.56, -0.85], [-0.52, r + 0.6, -0.85], [-2.41, r + 1.2, 0.06]]
        : [from, [from[0], r + 1.2, 0.1], locations[1]];
    lines = [
      [path(inpt, from), '#65e6ff'],
      [path(...lineA), '#66dfff'],
      [path(locations[1], locations[2]), '#66dfff'],
      [path(locations[2], locations[3]), '#63d9ff'],
      [path(locations[3], cpu), '#ffca54'],
      [
        path(
          cpu,
          [-0.79, r + 0.9, side * 0.72],
          [-0.28, r + 0.67, side * 1.01],
          [device[0], r + 0.58, side * 1.13],
          device,
        ),
        brake ? '#ff895b' : '#ffbf43',
      ],
      [path(device, [device[0], r + 0.27, side * 0.94], sensor), '#5ff4b2'],
      [
        path(
          sensor,
          [sensor[0], r + 0.21, side * 1.04],
          [-0.7, r + 0.39, side * 0.91],
          [-1.3, r + 0.61, side * 0.57],
          cpu,
        ),
        '#5ff4b2',
      ],
    ];
    const hud = glass.parentElement.querySelectorAll('[data-anchor]');
    const sources = [from, cpu, device, sensor];
    labels = Array.from(hud, (el, i) => {
      const anchor = pt(...sources[i]),
        left = el.offsetLeft,
        top = el.offsetTop,
        right = left + el.offsetWidth;
      const x = Math.max(left + 9, Math.min(right - 9, anchor[0])),
        y = i < 2 ? top + el.offsetHeight : top;
      return {
        anchor,
        tail: [x, y],
        color: ['#5ee5ff', '#ffce61', brake ? '#ff9059' : '#ffc047', '#5af3bd'][i],
        visible: el.offsetWidth > 0,
      };
    });
    last = -1;
    animate(performance.now(), phase);
  }
  function animate(time, pos) {
    if (!w || !lines.length || !canvas.clientWidth) return;
    if (last !== -1 && time - last < 26) return;
    last = time;
    phase = pos;
    ink.clearRect(0, 0, w, h);
    ink.lineJoin = ink.lineCap = 'round';
    const flow = (time % 3600) / 3600;
    for (const [i, [pts, col]] of lines.entries()) {
      if (mode !== 'solid') {
        stroke(ink, pts, col + '58', 2.6);
        stroke(ink, pts, col + 'bd', 1.05);
      }
      const v = pos < 0 ? flow * 8 : pos;
      if (Math.floor(v) !== i) continue;
      const t = (v - i) * (pts.length - 1),
        k = Math.floor(t);
      const [a, b] = pts[k],
        [d, e] = pts[k + 1];
      const x = a + (d - a) * (t - k),
        y = b + (e - b) * (t - k);
      const end = pts.at(-1);
      ink.beginPath();
      ink.arc(...end, 7 + 10 * (v - i), 0, 2 * pi);
      ink.strokeStyle = col + 'a9';
      ink.lineWidth = 1.4;
      ink.stroke();
      ink.shadowBlur = 14;
      ink.shadowColor = col;
      stroke(ink, pts, col, 2.35);
      ink.fillStyle = 'white';
      ink.beginPath();
      ink.arc(x, y, 4.2, 0, pi * 2);
      ink.fill();
      ink.shadowBlur = 0;
    }
    labels.forEach(({ anchor: [x, y], tail: [tx, ty], color, visible }, i) => {
      if (!visible || x < 0 || x > w || y < 0 || y > h) return;
      const mid = ty + (y - ty) * 0.52;
      stroke(
        ink,
        [
          [tx, ty],
          [tx, mid],
          [x, y],
        ],
        color + 'a5',
        1.18,
      );
      ink.beginPath();
      ink.arc(x, y, 6, 0, pi * 2);
      ink.fillStyle = '#0c1d2f';
      ink.fill();
      ink.strokeStyle = color;
      ink.lineWidth = 1.6;
      ink.stroke();
      ink.fillStyle = color;
      ink.beginPath();
      ink.arc(x, y, 2.8, 0, pi * 2);
      ink.fill();
    });
  }
  function zoomBy(step) {
    zoom = T.MathUtils.clamp(zoom * step, 0.67, 1.57);
    paint();
  }
  function reset() {
    yaw = -0.69;
    pitch = 0.38;
    zoom = 1;
    paint();
  }
  canvas.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY, yaw, pitch];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    yaw = drag[2] - (e.clientX - drag[0]) * 0.009;
    pitch = T.MathUtils.clamp(drag[3] + (e.clientY - drag[1]) * 0.007, 0.05, 1.51);
    paint();
  };
  canvas.onlostpointercapture = () => (drag = null);
  canvas.onwheel = (e) => {
    e.preventDefault();
    zoomBy(Math.exp(e.deltaY * 0.001));
  };
  canvas.ondblclick = reset;
  new ResizeObserver(paint).observe(canvas);
  return {
    reset,
    zoomBy,
    animate,
    show(frame, t, layer) {
      const same = f === frame && mode === layer;
      f = frame;
      trace = t;
      mode = layer;
      if (!cache.has(f.truck)) cache.set(f.truck, unit(profiles.find((p) => p.id === f.truck)));
      const next = cache.get(f.truck);
      if (model !== next) {
        if (model) scene.remove(model.skin, model.parts, model.floor);
        model = next;
        scene.add(model.skin, model.parts, model.floor);
      }
      if (!same) paint();
    },
  };
}
