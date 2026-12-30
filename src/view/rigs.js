import { edges, spurs, sample, stops } from '../world/route-map.js';
import { elevation } from '../scene3d/models/mine.js';
// Cutaways are reconstructed from a saved tick. Orbit and zoom never advance the model.
import * as T from 'three';
import { software } from './fallback.js';
import { vehicle } from './vehicle.js';
import { profiles } from '../engine/catalog.js';
import { designs, pins, maxBed, pinionRadius, reduction } from '../control/mechanisms.js';
const V = (...p) => new T.Vector3(...p),
  up = V(0, 1, 0),
  pi = Math.PI,
  tau = 2 * pi;
const steel = 0xacbfcc,
  dark = 0x283c50,
  ink = 0x121f2a,
  edge = 0x597285,
  gold = 0xffad25,
  copper = 0xd66934,
  cyan = 0x43dce3,
  red = 0xee5343,
  green = 0x46dc9c;
const cube = new T.BoxGeometry(),
  tube = new T.CylinderGeometry(1, 1, 1, 32),
  ball = new T.DodecahedronGeometry(1);
const materials = new Map();
function material(color) {
  if (!materials.has(color))
    materials.set(
      color,
      new T.MeshStandardMaterial({
        color,
        roughness: 0.36,
        metalness: [steel, dark, copper, edge].includes(color) ? 0.5 : 0.14,
        emissive: [cyan, green, red].includes(color) ? color : 0,
        emissiveIntensity: 0.25,
      }),
    );
  return materials.get(color);
}
function mesh(parent, geo, color, x, y, z, a, b, c) {
  const obj = new T.Mesh(geo, material(color));
  obj.position.set(x, y, z);
  obj.scale.set(a, b, c);
  parent.add(obj);
  return obj;
}
function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
function box(g, color, x, y, z, a, b, c) {
  return mesh(g, cube, color, x, y, z, a, b, c);
}
function cyl(g, color, x, y, z, r, h, axis = 'x') {
  const m = mesh(g, tube, color, x, y, z, r, h, r);
  if (axis === 'x') m.rotation.z = pi / 2;
  if (axis === 'z') m.rotation.x = pi / 2;
  return m;
}
function link(obj, a, b) {
  const d = b.clone().sub(a);
  obj.position.lerpVectors(a, b, 0.5);
  obj.scale.y = d.length();
  obj.quaternion.setFromUnitVectors(up, d.normalize());
}
function rod(g, c, a, b, r = 0.04) {
  const m = cyl(g, c, 0, 0, 0, r, 1, 'y');
  link(m, V(...a), V(...b));
  return m;
}
function radial(g, n, fn) {
  for (let i = 0; i < n; i++) {
    const rib = group(g);
    rib.rotation.x = (i * tau) / n;
    fn(rib, i);
  }
}
function disc(g, x, r, color) {
  const d = group(g, x);
  cyl(d, color, 0, 0, 0, r, 0.12);
  cyl(d, edge, 0.07, 0, 0, r * 0.67, 0.07);
  cyl(d, steel, 0.125, 0, 0, r * 0.32, 0.12);
  radial(d, 10, (k, i) => cyl(k, i ? ink : gold, 0.122, r * 0.51, 0, 0.042, 0.055));
  return d;
}
function tire(g, x, r = 1) {
  const d = group(g, x);
  cyl(d, ink, 0, 0, 0, r * 0.94, 0.58);
  radial(d, 32, (k, i) => {
    box(k, 0x23303b, 0, 0.95 * r, 0, 0.62, 0.1, 0.12).rotation.y = i % 2 ? 0.15 : -0.15;
    box(k, i ? edge : gold, 0.31, 0.75 * r, 0, 0.026, 0.17, 0.032);
  });
  for (const s of [-1, 1]) {
    const face = group(d, 0.31 * s);
    face.rotation.y = s < 0 ? pi : 0;
    disc(face, 0, 0.61 * r, steel);
    cyl(face, gold, 0.18, 0, 0, r * 0.21, 0.08);
  }
  return d;
}
// Split stator housing leaves the rotor and shaft visible from the front.
function motor(g, x, y, z, scale = 1) {
  const m = group(g, x, y, z);
  m.scale.setScalar(scale);
  const shaft = group(m);
  cyl(shaft, steel, 0.12, 0, 0, 0.145, 2.9);
  cyl(shaft, edge, 0, 0, 0, 0.445, 1.48);
  radial(shaft, 12, (k, i) =>
    box(k, i === 0 ? gold : i % 2 ? steel : dark, 0, 0.44, 0, 1.44, 0.055, 0.115),
  );
  for (const s of [-1, 1]) {
    const face = group(m, s * 0.97);
    face.rotation.y = s === 1 ? 0 : pi;
    disc(face, 0, 0.78, dark);
    cyl(face, steel, -0.11, 0, 0, 0.73, 0.11);
    radial(face, 12, (k) => cyl(k, steel, 0.077, 0.652, 0, 0.032, 0.05));
  }
  radial(m, 16, (k, i) => {
    if (i >= 2 && i <= 6) return;
    box(k, dark, 0, 0.74, 0, 1.73, 0.2, 0.29);
    box(k, edge, 0, 0.86, 0, 1.7, 0.065, 0.07);
    for (let j = -4; j < 5; j++) box(k, copper, 0.17 * j, 0.592, 0, 0.142, 0.153, 0.201);
  });
  cyl(shaft, gold, 1.32, 0, 0, 0.26, 0.23);
  box(shaft, ink, 1.32, 0.248, 0, 0.2, 0.04, 0.1);
  for (const s of [-1, 1]) box(m, edge, s * 0.72, -0.88, 0, 0.36, 0.12, 1.21);
  return shaft;
}
function gear(g, x, r, n) {
  const hub = disc(g, x, r, edge);
  radial(hub, n, (k) => box(k, steel, 0, r, 0, 0.18, 0.13, 0.105));
  box(hub, gold, 0.085, r * 0.8, 0, 0.04, 0.24, 0.085);
  return hub;
}
function drive(root) {
  const shaft = motor(root, -2, 0, 0, 1.25),
    output = gear(root, 0.62, 0.88, 32),
    input = gear(root, 0.15, 0.43, 16),
    w = tire(root, 2.92, 1.36);
  cyl(root, steel, 1.24, 0, 0, 0.15, 3.7);
  for (const x of [1.17, 2.21]) {
    cyl(root, dark, x, 0, 0, 0.33, 0.22);
    cyl(root, cyan, x + 0.14, 0, 0, 0.32, 0.05);
  }
  return {
    span: [8.65, 3.75],
    yaw: 0.57,
    tags: [
      [-2, 1.08, 0, 2],
      [0.6, 1, 0, 3],
      [2.98, 1.42, 0, 4],
    ],
    update(s) {
      shaft.rotation.x = input.rotation.x = s.spin * reduction;
      output.rotation.x = w.rotation.x = s.spin;
    },
  };
}
function steering(root) {
  const motorGroup = group(root, 0, 0.58, -0.85);
  motorGroup.rotation.y = -pi / 2;
  const shaft = motor(motorGroup, 0, 0, 0, 0.74),
    pinion = gear(motorGroup, 1.27, 0.31, 14);
  const rack = group(root, 0, 0.18, 0.42);
  box(rack, steel, 0, 0, 0, 4, 0.2, 0.25);
  for (let i = -12; i <= 12; i++)
    box(rack, i === 0 ? gold : edge, i * 0.14, 0.14, 0, 0.07, 0.1, 0.22);
  box(root, dark, 0, -0.46, -0.42, 6.1, 0.31, 0.43);
  const tires = [];
  for (const side of [-1, 1]) {
    const g = group(root, side * 3.05, -0.26, -0.42),
      w = tire(g, 0, 1.07);
    box(g, edge, -side * 0.48, 0.06, 0.42, 0.17, 0.23, 1.1);
    const tie = rod(root, cyan, [0, 0, 0], [1, 1, 1], 0.071);
    cyl(rack, gold, side * 1.93, 0, 0, 0.14, 0.29, 'y');
    tires.push({ side, g, w, tie });
  }
  return {
    span: [8.6, 3.98],
    yaw: 0.29,
    pitch: 0.57,
    tags: [
      [0, 1.48, -0.6, 2],
      [0.9, 0.16, 0.6, 3],
      [-3, 1, 0, 4],
    ],
    update(s) {
      shaft.rotation.x = pinion.rotation.x = s.v.servo.shaftAfter;
      rack.position.x = s.v.servo.rack * 3;
      for (const { side, g, w, tie } of tires) {
        g.rotation.y = -s.p.steer;
        w.rotation.x = s.spin;
        link(
          tie,
          V(side * 1.93 + rack.position.x, 0.18, 0.42),
          V(-side * 0.48, 0.08, 0.93)
            .applyQuaternion(g.quaternion)
            .add(g.position),
        );
      }
    },
  };
}
function brakes(root) {
  const discGroup = group(root, 0.62);
  disc(discGroup, 0, 1.43, steel);
  radial(discGroup, 36, (k, i) => {
    cyl(k, ink, 0.07, 1.26, 0, 0.044, 0.018);
    box(k, i ? edge : gold, 0.076, 1.094, 0, 0.02, 0.14, 0.062);
  });
  cyl(root, edge, -0.78, 0, 0, 0.26, 2.9);
  cyl(root, dark, -1.91, 0, 0, 0.54, 1.18);
  for (const x of [-2.5, -1.33]) cyl(root, steel, x, 0, 0, 0.59, 0.16);
  const piston = cyl(root, gold, -1.6, 0, 0, 0.39, 1.24);
  rod(root, copper, [-2, 0, 0], [-2, 1.28, 0], 0.071);
  rod(root, copper, [-2, 1.28, 0], [0, 1.28, 0], 0.071);
  box(root, red, 0.62, 1.54, 0, 1.64, 0.3, 1.05);
  const pads = [];
  for (const s of [-1, 1]) {
    box(root, red, 0.62 + s * 0.72, 1.08, 0, 0.26, 0.85, 1.05);
    cyl(root, edge, 0.62 + s * 0.53, 1.07, 0, 0.28, 0.38);
    pads.push(box(root, gold, 0.62 + s * 0.36, 1.05, 0, 0.16, 0.58, 1));
  }
  return {
    span: [6.3, 4.16],
    yaw: 0.92,
    tags: [
      [-2, 0.69, 0, 1],
      [0.71, 1.68, 0, 2],
      [0.72, -1.35, 0, 3],
    ],
    update(s) {
      discGroup.rotation.x = s.spin;
      const force = s.v.brakeBar / 120;
      pads.forEach((m, i) => (m.position.x = 0.62 + (i ? 1 : -1) * (0.39 - 0.24 * force)));
      piston.position.x = -1.61 + 0.41 * force;
    },
  };
}
function hoist(root, kind) {
  const pivot = designs[kind].pivot;
  const g = group(root, -1.5, -2.95),
    bed = group(g, pins.hingeX, pivot);
  box(g, dark, 1.23, 0.75, 0, 5.42, 0.32, 2.64);
  box(bed, gold, -2.46, 0, 0, 5.14, 0.18, 3.31);
  const ore = box(bed, edge, -2.47, 0.55, 0, 4.48, 0.84, 2.92);
  for (const s of [-1, 1]) {
    box(bed, gold, -2.46, 0.5, s * 1.62, 5, 0.87, 0.07);
    box(bed, steel, -2.46, 1, s * 1.62, 5.26, 0.11, 0.15);
    for (let i = 0; i < 7; i++) box(bed, copper, -i * 0.76, 0.51, s * 1.68, 0.085, 0.79, 0.09);
    cyl(g, steel, 3.36, pivot, s * 1.46, 0.2, 0.54, 'z');
    box(g, edge, 3.36, (pivot + 0.68) / 2, s * 1.45, 0.3, pivot - 0.68, 0.21);
  }
  const shafts = [-1, 1].map((s) => {
    const base = V(pins.footX, pins.footY, pins.z * s);
    cyl(g, edge, ...base.toArray(), 0.25, 0.54, 'z');
    cyl(bed, steel, -pins.arm, 0, s * pins.z, 0.23, 0.51, 'z');
    return {
      base,
      outer: cyl(g, gold, 0, 0, 0, 0.208, 1, 'y'),
      inner: cyl(g, steel, 0, 0, 0, 0.139, 1, 'y'),
      middle: cyl(g, edge, 0, 0, 0, 0.17, 1, 'y'),
    };
  });
  const pump = motor(g, -1.9, 0.01, 2.3, 0.72);
  box(g, dark, 0.23, 0, 2.28, 1.62, 0.71, 0.79);
  const spool = cyl(g, cyan, 0.23, 0.36, 2.63, 0.106, 1.61);
  for (const s of [-1, 1]) {
    rod(g, copper, [0.82, 0, 2.5], [0.82, 0, s * pins.z], 0.068);
    rod(g, copper, [0.82, 0, s * pins.z], [0.82, 1, s * pins.z], 0.068);
  }
  return {
    span: [9.15, 7.2],
    yaw: 0.43,
    pitch: 0.18,
    tags: [
      [-3.5, -2.17, 2.3, 1],
      [-1, -2.27, 2.7, 2],
      [-0.51, -0.68, 1.12, 3],
      [1.2, 1.1, 0, 4],
    ],
    update(s) {
      pump.rotation.x = s.p.pumpTurns * tau;
      spool.position.x = 0.23 + s.b.valve * 0.004;
      bed.rotation.z = -s.p.bed * maxBed;
      ore.scale.y = 0.84 * s.p.cargo;
      ore.position.y = 0.11 + 0.42 * s.p.cargo;
      ore.visible = s.p.cargo > 0.001;
      for (const a of shafts) {
        const cap = V(-pins.arm, 0, a.base.z).applyQuaternion(bed.quaternion).add(bed.position);
        const end = a.base.clone().lerp(cap, 0.7);
        link(a.inner, a.base, cap);
        link(a.middle, a.base, end);
        link(a.outer, a.base, a.base.clone().add(cap.clone().sub(a.base).setLength(0.81)));
      }
    },
  };
}
function engine(root) {
  const crank = group(root, 0, -1.04);
  cyl(crank, edge, 0, 0, 0, 0.17, 5.4);
  disc(crank, 2.75, 0.85, steel);
  const banks = [];
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 1.21,
      a = group(crank, x);
    a.rotation.x = i === 1 || i === 2 ? pi : 0;
    for (const s of [-1, 1]) box(a, dark, s * 0.25, 0.24, 0, 0.19, 0.88, 0.25);
    cyl(a, copper, 0, 0.46, 0, 0.134, 0.5);
    cyl(root, dark, x, 1.79, 0, 0.52, 0.11, 'y');
    const piston = group(root, x);
    cyl(piston, steel, 0, 0, 0, 0.48, 0.65, 'y');
    for (const y of [0.13, 0.21, 0.28]) cyl(piston, ink, 0, y, 0, 0.485, 0.033, 'y');
    cyl(piston, gold, 0, 0, 0, 0.127, 1, 'z');
    banks.push({
      piston,
      bar: rod(root, gold, [0, 0, 0], [1, 1, 1], 0.102),
      angle: a.rotation.x,
      x,
    });
  }
  return {
    span: [7.65, 4.65],
    tags: [
      [-1.82, 1.92, 0, 0],
      [2.8, -0.22, 0, 1],
      [0.61, 0.71, 0, 2],
    ],
    update(s) {
      crank.rotation.x = s.f.engineTurns * tau;
      for (const { piston, bar, x, angle } of banks) {
        const a = angle + crank.rotation.x,
          z = 0.46 * Math.sin(a),
          y = 0.46 * Math.cos(a) - 1.04;
        piston.position.y = y + Math.sqrt(1.61 ** 2 - z * z);
        link(bar, V(x, y, z), piston.position);
      }
    },
  };
}
function field(root, profile, dumpBay) {
  const truck = vehicle(profile);
  root.add(truck.root);
  if (dumpBay) {
    box(root, dark, -0.2, -2.14, 0, 17, 0.24, 7);
    for (const s of [-1, 1]) {
      box(root, steel, 0, -1.99, s * 2.62, 16, 0.025, 0.12);
      for (let i = 0; i < 16; i++)
        box(root, i % 2 ? gold : ink, -7.65 + i, -1.86, s * 3.24, 1, 0.27, 0.45);
    }
    for (const x of [4.9, 7.1]) box(root, gold, x, -1.995, 0, 0.12, 0.03, 5.05);
    for (let j = 0; j < 5; j++) box(root, gold, 6, -1.99, -2 + j, 0.14, 0.04, 0.42);
    for (let j = 0; j < 17; j++)
      mesh(
        root,
        ball,
        j % 2 ? 0x625442 : 0x5b5247,
        -7.5 + j * 0.94,
        -1.75,
        -4.54,
        0.91,
        0.54 + 0.25 * Math.cos(j),
        0.95,
      );
    const ore = Array.from({ length: 28 }, () => mesh(root, ball, edge, 0, 0, 0, 0.11, 0.14, 0.1));
    const lamp = cyl(root, green, 6, -0.77, -3, 0.12, 0.43, 'y');
    cyl(root, edge, 6, -1.51, -3, 0.07, 1.03, 'y');
    return {
      span: [19, 9.65],
      yaw: 0.48,
      pitch: 0.36,
      tags: [
        [5.96, -1.7, 2, 0],
        [6, -0.41, -3, 1],
        [0, 2.82, 0, 3],
      ],
      update(s) {
        const on = s.c.dock || s.p.docked || s.b.permit;
        truck.root.visible = !!on;
        truck.root.position.set(2.2 - (s.p.y - 1190) / 10, -1.93, (s.p.x - 2370) / 10);
        truck.root.rotation.y = s.p.a - pi / 2;
        truck.update({ ...s.p, control: s.c });
        lamp.material = material(s.p.docked ? green : gold);
        ore.forEach((m, i) => {
          m.visible = !!on && s.f.cargoBefore > s.p.cargo;
          const fall = (s.f.tick / 18 + i * 0.321) % 1;
          m.position.set(
            5.62 + 0.49 * fall,
            designs[profile.kind].pivot - 1.68 - 2 * fall ** 2,
            (i % 9) * 0.31 - 1.21,
          );
        });
      },
    };
  }
}
// A spatial view of the sampled route and the selected direction of travel.
function roadModel(root) {
  const base = group(root);
  box(base, ink, 0, -0.93, 0, 13.5, 0.26, 10.53);
  for (const side of [-1, 1]) {
    box(base, edge, 0, -0.77, side * 5.17, 13.4, 0.08, 0.08);
    box(base, edge, side * 6.62, -0.77, 0, 0.08, 0.08, 10.35);
  }
  for (let i = -6; i <= 6; i++) box(base, 0x21313e, i, -0.792, 0, 0.014, 0.02, 10.22);
  for (let i = -5; i <= 5; i++) box(base, 0x21313e, 0, -0.792, i, 13, 0.02, 0.014);
  const loc = (p, y) => V((p.x - 1300) / 200, y, (p.y - 1010) / 200);
  const roadList = [...edges, ...spurs];
  const parts = roadList.map((e) => {
    const len = e.len,
      k = Math.ceil(len / 42);
    const coords = Array.from({ length: k + 1 }, (_, i) => {
      const dist = e.bay ? e.entry + ((e.join - e.entry) * i) / k : (len * i) / k;
      return loc(sample(e, dist), 0.62 + elevation(e, dist) * 0.044);
    });
    const tube = new T.TubeGeometry(new T.CatmullRomCurve3(coords), k, 0.097, 6, false);
    const seg = new T.Mesh(tube, material(edge));
    base.add(seg);
    return { e, seg };
  });
  for (const p of Object.values(stops)) {
    const v = loc(p, 0);
    cyl(base, steel, v.x, -0.05, v.z, 0.22, 1.48, 'y');
    cyl(base, cyan, v.x, 0.78, v.z, 0.25, 0.14, 'y');
  }
  const truck = group(root);
  box(truck, gold, 0, 0.28, 0, 0.64, 0.34, 0.4);
  box(truck, ink, 0.21, 0.49, 0, 0.19, 0.12, 0.4);
  const arrow = mesh(truck, new T.ConeGeometry(0.22, 0.34, 10), gold, 0.61, 0.29, 0, 1, 1, 1);
  arrow.rotation.z = -pi / 2;
  const block = mesh(root, ball, red, 0, 0, 0, 0.25, 0.34, 0.28);
  return {
    span: [16.8, 11.7],
    pitch: 1.04,
    yaw: 0.17,
    update({ c, f }) {
      for (const { e, seg } of parts) {
        const on = f.path.some((r) => r === e || e === r.via || (e === r.base && !r.pass));
        seg.material = material(on ? gold : e.name === 'main' && f.known ? red : edge);
      }
      const o = c.obs;
      truck.position.copy(loc(o, 0.78));
      truck.rotation.y = -o.yaw;
      block.visible = o.evidence.example.hazard;
      block.position.copy(loc(o.evidence.example, 0.8));
    },
  };
}
function controller(root) {
  const pcb = group(root, 0, 0, 0);
  box(pcb, dark, 0, -0.45, 0, 7.48, 0.58, 4.66);
  box(pcb, 0x175a55, 0, -0.096, 0, 7.14, 0.14, 4.35);
  for (const sign of [-1, 1]) {
    for (const x of [-3.31, 3.31]) {
      cyl(pcb, steel, x, 0.03, sign * 1.9, 0.15, 0.14, 'y');
      box(pcb, ink, x, 0.11, sign * 1.9, 0.2, 0.02, 0.035);
    }
    for (let i = 0; i < 13; i++) {
      const z = (i - 6) * 0.133;
      box(pcb, copper, sign * 2, -0.007, z, 2.18, 0.027, 0.045);
      box(pcb, steel, sign * 1.06, 0.084, z, 0.42, 0.109, 0.06);
      box(pcb, steel, z, 0.084, sign * 1.06, 0.06, 0.109, 0.42);
    }
    for (let i = 0; i < 9; i++) {
      const x = i * 0.34 - 1.36;
      box(pcb, 0x35434b, x, 0.12, sign * 1.65, 0.18, 0.23, 0.53);
      box(pcb, steel, x, 0.224, sign * 1.52, 0.18, 0.08, 0.088);
    }
    for (const x of [-2.41, -1.83, 1.83, 2.41]) {
      cyl(pcb, ink, x, 0.293, sign * 1.47, 0.215, 0.55, 'y');
      cyl(pcb, steel, x, 0.58, sign * 1.47, 0.206, 0.034, 'y');
      box(pcb, dark, x, 0.604, sign * 1.47, 0.22, 0.012, 0.026);
    }
  }
  box(pcb, ink, 0, 0.2, 0, 1.95, 0.38, 1.95);
  box(pcb, edge, 0, 0.417, 0, 1.62, 0.08, 1.62);
  for (let i = 0; i < 9; i++) box(pcb, steel, i * 0.173 - 0.69, 0.58, 0, 0.084, 0.28, 1.48);
  for (const sign of [-1, 1]) {
    box(pcb, dark, sign * 3.28, 0.23, 0, 0.79, 0.61, 2.19);
    box(pcb, ink, sign * 3.56, 0.245, 0, 0.33, 0.53, 1.98);
    for (let i = 0; i < 6; i++)
      rod(
        pcb,
        [cyan, copper, gold, red, edge, steel][i],
        [sign * 3.6, 0.25, i * 0.31 - 0.78],
        [sign * 4.41, -0.35, i * 0.3 - 0.72],
        0.081,
      );
  }
  const lanes = [cyan, green, red, gold].map((color, i) => {
    const packet = group(pcb, 0, 0, (i - 1.5) * 0.39);
    const leds = Array.from({ length: 8 }, (_, j) =>
      box(packet, color, 1.4 + j * 0.188, 0.096, 0, 0.131, 0.121, 0.16),
    );
    box(packet, cyan, -2.61, 0.077, 0, 0.21, 0.11, 0.16);
    return { leds, color };
  });
  return {
    span: [10.95, 6.18],
    pitch: 0.78,
    yaw: 0.31,
    update({ c, b }) {
      [Math.abs(c.steer) / 0.86, c.throttle / 100, c.brake / 100, Math.abs(b.valve) / 100].forEach(
        (x, k) =>
          lanes[k].leds.forEach(
            (m, j) => (m.material = material(j < Math.ceil(8 * x) ? lanes[k].color : dark)),
          ),
      );
    },
  };
}
function encoder(root) {
  const wheel = tire(root, -1.56, 1.6),
    hub = group(root, 0.41);
  cyl(root, steel, 0.1, 0, 0, 0.24, 3.18);
  disc(hub, 0, 1.12, edge);
  radial(hub, 48, (g, i) => box(g, i === 0 ? gold : steel, 0, 1.17, 0, 0.235, 0.204, 0.087));
  const pickup = group(root, 0.41, 1.36);
  for (const s of [-1, 1]) box(pickup, gold, s * 0.234, -0.143, 0, 0.14, 0.53, 0.48);
  box(pickup, dark, 0, 0.19, 0, 0.71, 0.28, 0.55);
  const led = box(pickup, cyan, 0.38, 0.19, 0, 0.037, 0.118, 0.29);
  rod(root, copper, [0.75, 1.56, 0], [1.83, 1.5, 0], 0.044);
  rod(root, copper, [1.83, 1.5, 0], [2.14, 0.24, 0], 0.044);
  box(root, 0x21665d, 2.14, -0.12, 0, 0.17, 1.11, 1.61);
  for (let i = 0; i < 6; i++) box(root, steel, 2.28, 0.22, i * 0.205 - 0.5, 0.23, 0.094, 0.055);
  box(root, ink, 2.27, -0.21, 0, 0.147, 0.45, 0.59);
  return {
    span: [7.48, 4.38],
    pitch: 0.31,
    yaw: 0.8,
    update(s) {
      wheel.rotation.x = hub.rotation.x = s.spin;
      led.material = material(s.h.wheel.count !== s.h.beforeWheel.count ? cyan : edge);
    },
  };
}
function truckView(root, profile) {
  const m = vehicle(profile);
  root.add(m.root);
  const arcs = group(root, 0, -2.02, 0);
  for (const r of [4.56, 4.83]) {
    const torus = mesh(arcs, new T.TorusGeometry(r, 0.016, 5, 112), edge, 0, 0, 0, 1, 1, 1);
    torus.rotation.x = pi / 2;
  }
  for (let j = 0; j < 48; j++) {
    const a = (j * tau) / 48;
    box(
      arcs,
      j % 4 === 0 ? cyan : edge,
      4.7 * Math.cos(a),
      0,
      4.7 * Math.sin(a),
      j % 4 === 0 ? 0.25 : 0.12,
      0.02,
      0.042,
    ).rotation.y = -a;
  }
  const beams = [],
    arrows = group(root);
  const destination = group(arrows);
  cyl(destination, gold, 0, 0, 0, 0.39, 0.045, 'y');
  cyl(destination, gold, 0, 1.95, 0, 0.032, 3.9, 'y');
  mesh(destination, ball, gold, 0, 3.95, 0, 0.19, 0.19, 0.19);
  const ring = mesh(
    destination,
    new T.TorusGeometry(0.36, 0.035, 8, 36),
    gold,
    0,
    3.95,
    0,
    1,
    1,
    1,
  );
  ring.rotation.x = pi / 2;
  const centerLine = box(arrows, cyan, 0, 0, 0, 0.08, 1, 0.08),
    guide = box(arrows, gold, 0, 0, 0, 0.13, 1, 0.13);
  const stone = mesh(root, ball, 0xb95732, 0, 0, 0, 0.93, 1.05, 1.15);
  const reference = mesh(root, ball, red, 0, 0, 0, 0.24, 0.24, 0.24);
  const glow = group(root);
  for (const r of [0.33, 0.53]) {
    const circle = mesh(glow, new T.TorusGeometry(r, 0.024, 6, 48), cyan, 0, 0, 0, 1, 1, 1);
    circle.rotation.x = pi / 2;
  }
  const position = m.spots.find((s) => s.id === 'visibility').pos;
  const presets = {
    truck: [-0.69, 0.33, 12.2, 7.2],
    scan: [-0.67, 0.39, 15.9, 8.6],
    perception: [-0.32, 0.93, 20, 12.5],
    motion: [-0.53, 0.82, 15.5, 9.8],
  };
  let previous;
  return {
    span: [15.9, 8.6],
    update(s) {
      const key = s.view,
        [yaw, pitch, width, height] = presets[key],
        o = s.c.obs,
        e = o.evidence;
      const seen = key === 'perception' && e.example.hazard;
      const reach = seen
        ? Math.min(35, 5 + e.example.distance / 10)
        : key === 'perception'
          ? 11
          : 5.65;
      const offset = seen
        ? (reach - 3) / 2
        : key === 'truck'
          ? 0
          : key === 'perception'
            ? 2.45
            : 1.1;
      root.position.x = offset;
      this.yaw = yaw;
      this.pitch = pitch;
      this.span = [seen ? reach + 8 : width, seen ? Math.max(13, reach * 0.47) : height];
      const start = key !== 'truck';
      m.root.position.y = -2;
      m.update(
        start
          ? {
              ...s.p,
              steer: o.steer,
              roll: s.p.roll - s.v.distance * (s.c.gear === 'R' ? -1 : 1),
              bed: s.f.bedBefore,
              cargo: s.f.cargoBefore,
              gear: 'N',
            }
          : { ...s.p, control: s.c },
      );
      glow.position.copy(position).add(V(0, -1.86, 0));
      glow.visible = key === 'scan';
      arcs.visible = key !== 'perception';
      const cs = Math.cos(o.yaw),
        sn = Math.sin(o.yaw);
      const xyz = (x, y, alt) =>
        V(-((x - o.x) * cs + (y - o.y) * sn) / 10, alt, ((x - o.x) * sn - (y - o.y) * cs) / 10);
      const ray = e.example;
      let j = 0;
      if (key === 'scan' || key === 'perception')
        for (const beam of e.beams) {
          if (key === 'perception' && beam.key === 'rear') continue;
          const alt = beam.key === 'radar' ? -0.98 : -0.69;
          const a = xyz(beam.src.x, beam.src.y, alt),
            pts = beam.points;
          const every = beam.key === 'front' ? 4 : beam.key === 'rear' ? 6 : 3;
          for (let i = 0; i < pts.length; i += 3) {
            const highlight = ray.key === beam.key && ray.index === i / 3;
            if (!highlight && (i / 3) % every !== 0 && pts[i + 2] !== 2) continue;
            const tip = xyz(pts[i], pts[i + 1], alt),
              d = tip.clone().sub(a);
            const clipped = d.length() > reach;
            if (clipped) tip.copy(a).add(d.setLength(reach));
            if (!beams[j])
              beams[j] = [
                box(root, cyan, 0, 0, 0, 0.02, 1, 0.02),
                mesh(root, ball, cyan, 0, 0, 0, 0.09, 0.09, 0.09),
              ];
            const [beamObject, end] = beams[j++];
            beamObject.visible = true;
            const tint = highlight
              ? gold
              : pts[i + 2] === 2
                ? red
                : beam.key === 'radar'
                  ? green
                  : key === 'perception'
                    ? 0x368496
                    : 0x3499b5;
            beamObject.material = material(tint);
            beamObject.scale.x = beamObject.scale.z = highlight
              ? 0.071
              : pts[i + 2] === 2
                ? 0.044
                : 0.017;
            link(beamObject, a, tip);
            end.visible = !!pts[i + 2] && !clipped;
            end.position.copy(tip);
            end.material = beamObject.material;
          }
        }
      for (; j < beams.length; j++) beams[j].forEach((m) => (m.visible = false));
      stone.visible = reference.visible = seen;
      if (seen) {
        const hit = xyz(ray.x, ray.y, -0.75);
        stone.position.copy(hit).add(V(-0.91, -0.31, 0));
        reference.position.copy(hit);
      }
      arrows.visible = key === 'motion' && !s.c.holding && !s.c.dock;
      const goal = xyz(s.c.goal.x, s.c.goal.y, -1.96);
      destination.position.copy(goal);
      if (arrows.visible) {
        link(centerLine, V(0, -1.975, 0), V(-6, -1.975, 0));
        link(guide, V(0, -1.942, 0), goal);
        destination.position.y = -1.9;
      }
    },
  };
}

export function createRig(canvas) {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(29, 1, 0.05, 350);
  const gl =
    new URLSearchParams(location.search).get('render') !== 'software' &&
    canvas.getContext('webgl2', { alpha: true, antialias: true });
  const renderer = gl
    ? new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
    : software(canvas);
  renderer.setPixelRatio(gl ? Math.min(devicePixelRatio, 1.65) : 1);
  scene.add(new T.HemisphereLight(0xe2f5ff, 0x8da1b6, 1.95));
  for (const [x, y, z, i, c] of [
    [-4, 7, 6, 2.44, 0xffeccb],
    [3, 1, 4, 1.1, 0xf5fcff],
    [2, 5, -4, 3.25, 0x9cdaff],
  ]) {
    const l = new T.DirectionalLight(c, i);
    l.position.set(x, y, z);
    scene.add(l);
  }
  let active, id, view, yaw, pitch, zoom, drag, lastWidth, lastHeight;
  const cache = new Map();
  function reset() {
    yaw = active?.yaw ?? 0.48;
    pitch = active?.pitch ?? 0.32;
    zoom = 1;
    paint();
  }

  function paint() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!active || !w || !h) return;
    if (lastWidth !== w || lastHeight !== h) {
      renderer.setSize(w, h, false);
      lastWidth = w;
      lastHeight = h;
    }
    cam.aspect = w / h;
    const [wide, high] = active.span,
      dist = Math.max(high, wide / cam.aspect) * 2.14 * zoom;
    cam.position.setFromSphericalCoords(dist, pi / 2 - pitch, yaw);
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    renderer.render(scene, cam);
  }
  canvas.onpointerdown = (e) => {
    drag = [e.clientX, e.clientY, yaw, pitch];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    yaw = drag[2] - (e.clientX - drag[0]) * 0.011;
    pitch = T.MathUtils.clamp(drag[3] + (e.clientY - drag[1]) * 0.009, -1.31, 1.52);
    paint();
  };
  canvas.onlostpointercapture = () => (drag = null);
  const scale = (x) => {
    zoom = T.MathUtils.clamp(zoom * x, 0.55, 2);
    paint();
  };
  canvas.onwheel = (e) => {
    e.preventDefault();
    scale(Math.exp(e.deltaY * 0.001));
  };
  new ResizeObserver(paint).observe(canvas);
  return {
    reset,
    scale,
    show(key, f) {
      const c = f.control,
        p = f.after,
        h = f.mechanism;
      const big = ['truck', 'scan', 'perception', 'motion'].includes(key);
      const name = big
        ? 'vehicle' + f.truck
        : key === 'dock'
          ? key + f.truck
          : key === 'hoist'
            ? key + h.kind
            : key;
      const change = name !== id || key !== view;
      if (change) {
        if (active) active.root.visible = false;
        if (!cache.has(name)) {
          const node = group(scene);
          const profile = profiles.find((p) => p.id === f.truck);
          const rig = big
            ? truckView(node, profile)
            : key === 'dock'
              ? field(node, profile, true)
              : {
                  route: roadModel,
                  steering,
                  drive,
                  hoist,
                  brakes,
                  engine,
                  ecu: controller,
                  encoder,
                }[key](node, h.kind);
          cache.set(name, { root: node, ...rig });
        }
        active = cache.get(name);
        active.root.visible = true;
        id = name;
        view = key;
      }
      active.update({
        view: key,
        f,
        c,
        p,
        h,
        b: h.hoist,
        v: c.actuation,
        spin: p.roll / 10 / designs[h.kind].radius,
      });
      if (change) reset();
      else paint();
    },
  };
}
