import { surface } from './finish.js';
import { maxBed, designs } from '../control/mechanisms.js';
import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { randGen } from '../shared/math.js';
const V = (...a) => new T.Vector3(...a),
  PI = Math.PI;
const materials = new Map();
function material(c) {
  if (c?.isMaterial) return c;
  if (!materials.has(c))
    materials.set(
      c,
      new T.MeshStandardMaterial({
        color: c,
        metalness: c === 0x809097 ? 0.66 : 0.15,
        roughness: c === 0x151719 ? 0.98 : 0.63,
        ...surface([0x151719, 0x24272a].includes(c) ? 'rubber' : 'paint'),
      }),
    );
  return materials.get(c);
}
function decal(str, bg, fg) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = bg;
  g.fillRect(0, 0, 512, 128);
  g.fillStyle = fg;
  g.font = '900 91px sans-serif';
  g.textAlign = 'center';
  g.fillText(str, 256, 98, 486);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return new T.MeshBasicMaterial({ map: tex });
}
function batch(group) {
  const bins = new Map();
  for (const m of group.children.slice()) {
    if (!m.isMesh) continue;
    m.updateMatrix();
    let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry;
    geo.applyMatrix4(m.matrix);
    const key = m.material.uuid + '-' + m.userData.key;
    if (!bins.has(key)) bins.set(key, { mat: m.material, key: m.userData.key, list: [] });
    bins.get(key).list.push(geo);
    group.remove(m);
  }
  for (const { mat, key, list } of bins.values()) {
    const m = new T.Mesh(mergeGeometries(list), mat);
    m.userData.key = key;
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    for (const g of list) g.dispose();
  }
}
export function vehicle(profile) {
  const root = new T.Group(),
    bed = new T.Group(),
    wheels = {},
    spots = [],
    rand = randGen(37);
  const art = profile.axles === 3,
    low = profile.kind === 2,
    rigid = !art && !low;
  const paint = profile.color,
    black = 0x161b20,
    steel = 0x809097,
    metal = 0x3a444b,
    tyre = 0x151719,
    tread = 0x24272a,
    amber = 0xffbb20,
    slate = 0x262c31;
  const glass = new T.MeshStandardMaterial({ color: 0x153244, metalness: 0.47, roughness: 0.18 });
  let parent = root,
    part = 'rpm';
  function mesh(geo, x, y, z, c) {
    const m = new T.Mesh(geo, material(c));
    m.position.set(x, y, z);
    m.userData.key = part;
    parent.add(m);
    return m;
  }
  function box(x, y, z, w, h, d, c, r = 0) {
    return mesh(r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), x, y, z, c);
  }
  function cylinder(x, y, z, r, h, c, axis = 'y', n = 20) {
    const m = mesh(new T.CylinderGeometry(r, r, h, n), x, y, z, c);
    if (axis === 'z') m.rotation.x = PI / 2;
    if (axis === 'x') m.rotation.z = PI / 2;
    return m;
  }
  function rod(a, b, r, c) {
    const v = V(...a),
      w = V(...b),
      center = v.clone().lerp(w, 0.5),
      dir = w.sub(v);
    const m = cylinder(...center.toArray(), r, dir.length(), c, 'y', 10);
    m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
    return m;
  }
  function spot(id, x, y, z, side = 0) {
    spots.push({ id, pos: V(x, y, z), owner: parent, side });
  }
  const R = designs[profile.kind].radius;
  const axle = art
    ? [
        [-2.6, 'f'],
        [0.82, 'm'],
        [2.6, 'r'],
      ]
    : [
        [-2.18, 'f'],
        [2.05, 'r'],
      ];
  const badge = decal(profile.id, '#151c20', '#fafafa');
  const word = decal('DIGITAL TWIN', '#11181d', '#f8fafc');
  const lamp = (c, p) => {
    const a = new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: p });
    a.userData.lamp = true;
    return a;
  };
  const hot = lamp(0xffedc3, 4.6),
    stopLamp = lamp(0xff2710, 0.15),
    reverseLamp = lamp(0xc4f6ff, 0);
  const led = lamp(0x24bbf5, 1.65);
  // Frame, axles, final drives and segmented tread blocks.
  box(0, 1.11, 0, 6.85, 0.53, 1.94, black, 0.06);
  for (const [x, tag] of axle) {
    part = 'hub';
    cylinder(x, R, 0, 0.24, 3.22, metal, 'z');
    cylinder(x, R, 0, 0.41, 0.95, black, 'z');
    for (const s of [-1, 1]) {
      const k = tag + (s > 0 ? 'l' : 'r');
      part = k;
      const group = new T.Group();
      group.position.set(x, R, s * 1.39);
      wheels[k] = group;
      root.add(group);
      parent = group;
      cylinder(0, 0, 0, R * 0.96, 0.75, tyre, 'z', 40);
      for (const z of [-0.32, 0.32])
        mesh(new T.TorusGeometry(R * 0.7, R * 0.22, 9, 36), 0, 0, z, tyre);
      for (let i = 0; i < 28; i++) {
        const a = (i * PI) / 14;
        for (const side of [-1, 1]) {
          const m = box(
            Math.cos(a) * R * 0.965,
            Math.sin(a) * R * 0.965,
            side * 0.202,
            R * 0.118,
            R * 0.186,
            0.423,
            tread,
          );
          m.rotation.z = a;
          m.rotateX(side * 0.24);
        }
      }
      for (const [r, z, w, c] of [
        [0.72, 0.414, 0.042, tread],
        [0.66, 0.44, 0.06, tyre],
        [0.56, 0.462, 0.035, metal],
        [0.509, 0.49, 0.088, paint],
        [0.416, 0.535, 0.05, rigid ? 0xc27107 : metal],
        [0.3, 0.56, 0.126, paint],
        [0.18, 0.629, 0.041, black],
      ])
        cylinder(0, 0, s * z, R * r, w, c, 'z', 32);
      for (let i = 0; i < 10; i++)
        cylinder(
          R * 0.36 * Math.cos(i * 0.6283),
          R * 0.36 * Math.sin(i * 0.6283),
          0.58 * s,
          0.033,
          0.066,
          steel,
          'z',
          6,
        );
      spot(k, 0, 0, 0.673 * s, s);
      batch(group);
      parent = root;
    }
  }
  part = 'hyd';
  box(-0.25, 1.35, 0, 1.28, 1.28, 2.84, black, 0.15);
  for (const s of [-1, 1]) {
    box(-0.27, 1.38, 1.46 * s, 1.02, 0.95, 0.19, metal, 0.055);
    for (const x of [-0.64, 0.11]) box(x, 1.38, 1.565 * s, 0.075, 0.92, 0.05, steel);
    box(1.95, 1.88, s * 1.39, 3.0, 0.14, 0.87, black);
  }
  spot('hyd', -0.25, 1.35, 1.62, 1);
  part = 'rpm';
  const cx = art ? -2.07 : -2.4,
    deck = low ? 1.65 : art ? 1.93 : 2.16,
    cabH = low ? 0.92 : 1.25;
  const front = art ? -3.96 : -3.65;
  if (art) {
    box(-3.21, 1.92, 0, 1.68, 0.9, 2.73, paint, 0.12);
    cylinder(-0.74, 1.2, 0, 0.42, 0.82, steel);
    for (const s of [-1, 1]) rod([-1.3, 1.54, s * 0.72], [-0.12, 1.54, s * 0.83], 0.117, amber);
  } else box(-2.32, deck - 0.35, 0, 2.53, 0.87, 3.08, paint, 0.09);
  box(front + 0.18, 1.24, 0, 0.42, 0.42, 3.6, black, 0.055);
  box(front + 0.24, 1.46, 0, 0.48, 0.12, 3.58, paint);
  box(front + 0.18, 1.0, 0, 0.35, 0.11, 3.2, steel);
  for (const s of [-1, 1]) {
    box(cx, deck, s * 1.46, art ? 2.05 : 2.8, 0.17, 0.94, paint, 0.035);
    box(cx, deck - 0.12, s * 1.48, art ? 2.22 : 2.83, 0.09, 0.94, black);
    for (let j = 0; j < 2; j++) {
      box(front - 0.045, 1.31, s * (1.09 + j * 0.31), 0.034, 0.148, 0.233, hot, 0.015);
      box(front - 0.04, 1.14, s * (1.09 + j * 0.31), 0.035, 0.055, 0.23, amber);
    }
    for (let j = 0; j < 3; j++)
      box(front - 0.043, 1.248, s * (0.49 + 0.146 * j), 0.022, 0.295, 0.062, amber).rotation.x =
        0.5;
  }
  part = 'coolant';
  box(front + 0.08, 1.93, 0, 0.12, 0.91, 2.04, black, 0.02);
  for (let i = 0; i < 12; i++) box(front + 0.006, 1.56 + 0.069 * i, 0, 0.035, 0.025, 1.95, metal);
  box(front - 0.013, 2.12, 0, 0.02, 0.2, 0.91, word);
  spot('coolant', front - 0.1, 1.89, 0.58);
  part = 'radar';
  box(front - 0.055, 1.22, 0, 0.16, 0.352, 0.67, metal, 0.02);
  box(front - 0.149, 1.22, 0, 0.05, 0.26, 0.56, black);
  box(front - 0.18, 1.22, 0, 0.02, 0.05, 0.38, led);
  spot('radar', front - 0.218, 1.21, 0);
  // Protective cab, mirrors, railings, access stairs, air filtration.
  part = 'battery';
  const cabinX = art ? cx + 0.29 : cx + 0.14;
  const cabZ = art ? 0 : 0.68;
  box(cabinX, deck + 0.15, cabZ, 1.64, 0.35, 1.68, paint, 0.05);
  box(cabinX, deck + cabH * 0.55 + 0.1, cabZ, 1.55, cabH * 0.84, 1.55, glass, 0.07);
  box(cabinX, deck + cabH + 0.17, cabZ, 1.78, 0.14, 1.77, black, 0.04);
  box(cabinX, deck + cabH + 0.27, cabZ, 1.87, 0.116, 1.83, paint, 0.03);
  for (const s of [-1, 1]) {
    for (const d of [-1, 1])
      box(cabinX + s * 0.748, deck + 0.6 * cabH, cabZ + d * 0.749, 0.092, cabH, 0.088, black);
    box(cabinX - 0.34, deck + 0.56 * cabH, cabZ + s * 0.777, 0.056, cabH * 0.87, 0.054, black);
    rod(
      [cabinX - 0.63, deck + cabH, cabZ + s * 0.74],
      [cabinX - 0.88, deck + cabH, cabZ + s * 1.03],
      0.029,
      black,
    );
    box(cabinX - 0.9, deck + cabH - 0.14, cabZ + s * 1.05, 0.115, 0.35, 0.174, black, 0.025);
  }
  box(cabinX - 0.79, deck + cabH * 0.6, cabZ - 0.14, 0.03, cabH, 0.045, black);
  for (const x of [cabinX - 0.5, cabinX + 0.45])
    cylinder(x, deck + cabH + 0.39, cabZ - 0.55, 0.085, 0.126, lamp(0xff8e0e, 3.4));
  part = 'visibility';
  const roof = deck + cabH + 0.33;
  cylinder(cabinX, roof + 0.06, cabZ, 0.23, 0.125, black);
  cylinder(cabinX, roof + 0.167, cabZ, 0.192, 0.095, led);
  cylinder(cabinX, roof + 0.252, cabZ, 0.191, 0.079, black);
  spot('visibility', cabinX, roof + 0.32, cabZ);
  part = 'rpm';
  if (!art) {
    box(-2.31, deck + 0.37, -0.783, 2.01, 0.775, 1.14, paint, 0.044);
    for (let i = 0; i < 8; i++)
      box(-2.98 + i * 0.204, deck + 0.37, -1.36, 0.098, 0.49, 0.045, black);
    box(-2.45, deck + 0.76, -0.8, 1.2, 0.035, 0.69, metal);
  }
  const exhaustX = art ? -1.05 : -1.36;
  part = 'exhaust';
  for (const s of [-1, 1]) {
    cylinder(exhaustX, deck + 0.6, -1.22 * s, 0.127, 1.2, metal);
    cylinder(exhaustX, deck + 1.13, -1.22 * s, 0.094, low ? 0.56 : 1.13, black);
    cylinder(exhaustX, deck + (low ? 1.37 : 1.65), -1.22 * s, 0.12, 0.093, steel);
  }
  spot('exhaust', exhaustX, deck + (low ? 1.4 : 1.7), -1.22, -1);
  part = 'rpm';
  if (!art) {
    for (const s of [-1, 1]) {
      for (const x of [-3.71, -2.53, -1.29])
        rod([x, deck, 1.8 * s], [x, deck + 0.66, 1.8 * s], 0.034, amber);
      for (const y of [deck + 0.33, deck + 0.66])
        rod([-3.71, y, s * 1.8], [-1.29, y, s * 1.8], 0.032, amber);
      for (const z of [0.17, 1.75])
        rod([-3.72, deck, z * s], [-3.72, deck + 0.66, z * s], 0.032, amber);
      for (const h of [0.33, 0.66])
        rod([-3.72, deck + h, s * 0.17], [-3.72, deck + h, s * 1.8], 0.033, amber);
    }
  }
  for (const s of [-1, 1]) {
    const x = art ? -1.15 : -0.82;
    for (const dx of [-0.25, 0.25])
      rod([x + dx, 0.53, s * 1.92], [x + dx, deck + 0.33, s * 1.92], 0.033, amber);
    for (let y = 0.58; y < deck; y += 0.29) box(x, y, s * 1.92, 0.56, 0.062, 0.19, steel);
  }
  spot('rpm', front - 0.045, 2.29, -1.33, -1);
  part = 'brake';
  box(3.14, 0.94, 0, 0.5, 0.44, 3.09, black);
  for (const s of [-1, 1]) box(3.4, 0.96, 1.33 * s, 0.045, 0.16, 0.32, stopLamp);
  for (const s of [-1, 1]) box(3.42, 0.95, 1.01 * s, 0.049, 0.17, 0.2, reverseLamp);
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++)
      cylinder(front - 0.036, 0.94, (0.33 + 0.24 * k) * s, 0.041, 0.06, steel, 'x', 8);
    for (let k = 0; k < 3; k++)
      box(cabinX - 0.5 + 0.46 * k, roof + 0.1, cabZ + s * 0.73, 0.27, 0.082, 0.06, hot, 0.012);
    rod(
      [cabinX - 0.827, deck + 0.42, cabZ + 0.06 * s],
      [cabinX - 0.827, deck + 0.78 * cabH, cabZ + 0.51 * s],
      0.019,
      black,
    );
    rod(
      [cabinX - 0.823, deck + 0.61 * cabH, cabZ + 0.33 * s],
      [cabinX - 0.823, deck + 0.97 * cabH, cabZ + 0.52 * s],
      0.019,
      metal,
    );
  }
  spot('brake', 3.43, 0.94, 0.95);
  spot('vib', -0.2, 1.17, -1.67, -1);
  part = 'rear';
  box(3.47, 1.21, 0, 0.23, 0.16, 0.42, led);
  spot('rear', 3.61, 1.21, 0);
  // Hinged bed. The rear pivot stays fixed in world space during unloading.
  const len = art ? 4.46 : 4.98,
    depth = low ? 0.94 : art ? 1.32 : 1.48,
    wide = low ? 1.85 : art ? 1.65 : 1.95;
  bed.position.set(3.36, designs[profile.kind].pivot, 0);
  root.add(bed);
  parent = bed;
  part = 'bed';
  box(-len / 2, 0, 0, len, 0.2, wide * 2, paint);
  box(-len / 2, 0.105, 0, len - 0.06, 0.035, wide * 2 - 0.16, 0x484437);
  for (const s of [-1, 1]) {
    box(-len / 2, depth * 0.52, s * wide, len + 0.14, depth, 0.126, paint);
    box(-len / 2, depth + 0.05, s * wide, len + 0.33, 0.155, 0.242, paint, 0.025);
    box(-len / 2, 0.092, s * wide, len + 0.21, 0.15, 0.233, paint);
    for (let i = 0; i <= 6; i++)
      box(
        -len + 0.08 + (i * (len - 0.14)) / 6,
        depth * 0.535,
        s * (wide + 0.105),
        0.139,
        depth - 0.02,
        0.146,
        paint,
        0.012,
      ).rotation.z = -0.105;
    for (let i = 0; i < 6; i++)
      box(
        -len + 0.45 + (i * (len - 0.14)) / 6,
        0.22,
        s * (wide + 0.075),
        0.34,
        0.063,
        0.025,
        i % 2 === 0 ? 0xf9e3c0 : 0xd44726,
      );
    box(-len * 0.68, depth * 0.62, s * (wide + 0.205), 1.47, 0.39, 0.036, badge);
  }
  box(-len, depth * 0.62, 0, 0.16, depth * 1.36, 2 * wide + 0.16, paint);
  if (rigid)
    box(-len - 0.77, depth * 1.36, 0, 1.75, 0.16, wide * 2 + 0.13, paint).rotation.z = -0.08;
  if (art) box(0.04, depth * 0.47, 0, 0.15, depth, wide * 2, paint);
  else box(0.18, 0.241, 0, 0.75, 0.14, wide * 2, paint).rotation.z = 0.48;
  spot('bed', -0.25, depth + 0.2, wide);
  part = 'payload';
  const coal = new T.Group();
  bed.add(coal);
  parent = coal;
  box(-len * 0.51, 0.5, 0, len - 0.27, 0.97, wide * 2 - 0.21, 0x272b30);
  for (let i = 0; i < 315; i++) {
    const x = rand() - 0.5,
      z = rand() - 0.5,
      h = 1 + Math.max(0, 1.1 - 3 * (x * x + z * z)) * 0.5;
    const rock = mesh(
      new T.DodecahedronGeometry(0.15 + rand() * 0.24),
      -len * 0.5 + x * (len - 0.54),
      h,
      z * (wide * 2 - 0.51),
      [0x20252a, 0x30343b, 0x171b21, 0x393c40][i % 4],
    );
    rock.rotation.set(rand() * 5, rand() * 5, rand() * 5);
  }
  coal.position.y = 0.15;
  spot('payload', -len * 0.48, 1.77, 0);
  batch(root);
  batch(bed);
  batch(coal);
  const signals = root.children.filter(
    (o) => o.material === reverseLamp || o.material === stopLamp,
  );
  for (const o of signals) o.userData.reverse = o.material === reverseLamp;
  function update(t) {
    for (const o of signals) {
      const engaged = o.userData.reverse
        ? t.gear === 'R' || t.control?.gear === 'R'
        : t.control?.brake > 0;
      o.material.color.setHex(
        o.userData.reverse ? (engaged ? 0xc4f6ff : 0x40535a) : engaged ? 0xff2710 : 0x691610,
      );
      o.material.emissiveIntensity = engaged ? 4.2 : 0;
    }
    bed.rotation.z = -t.bed * maxBed;
    coal.visible = t.cargo > 0.01;
    coal.scale.y = t.cargo * depth * 0.88;
    for (const [id, w] of Object.entries(wheels)) {
      w.rotation.set(
        0,
        id.startsWith('f') ? -(t.steer || 0) : 0,
        (t.roll ?? t.odo ?? 0) / 10 / R,
        'YXZ',
      );
    }
  }
  root.updateMatrixWorld(true);
  return { root, update, spots, wheels, bed, coal };
}
