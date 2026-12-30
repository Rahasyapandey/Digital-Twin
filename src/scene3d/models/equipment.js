import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { surface } from '../../view/finish.js';
export const V = (...p) => new T.Vector3(...p),
  pi = Math.PI;
const mats = new Map();
export function material(color) {
  if (color?.isMaterial) return color;
  if (!mats.has(color)) {
    const gloss = [0x23485b, 0x39647b, 0xcdd9db].includes(color);
    mats.set(
      color,
      new T.MeshStandardMaterial({
        color,
        metalness: gloss ? 0.48 : 0.17,
        roughness: gloss ? 0.22 : 0.62,
        ...surface('paint'),
      }),
    );
  }
  return mats.get(color);
}
export function group(parent, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}
export function solid(parent, geo, col, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, material(col));
  m.castShadow = m.receiveShadow = true;
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
export function box(g, x, y, z, w, h, d, c, round = 0) {
  return solid(
    g,
    round ? new RoundedBoxGeometry(w, h, d, 1, round) : new T.BoxGeometry(w, h, d),
    c,
    x,
    y,
    z,
  );
}
export function cyl(g, x, y, z, r, h, c, axis = 'z', n = 16, base = r) {
  const m = solid(g, new T.CylinderGeometry(r, base, h, n), c, x, y, z);
  if (axis === 'z') m.rotation.x = pi / 2;
  if (axis === 'x') m.rotation.z = pi / 2;
  return m;
}
export function profile(g, points, width, col, z = 0, bevel = 0.03) {
  const shape = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
  const geo = new T.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: !!bevel,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 1,
  });
  return solid(g, geo, col, 0, 0, z - width / 2);
}
const up = V(0, 1, 0);
export function stretch(m, a, b) {
  const delta = b.clone().sub(a);
  m.position.lerpVectors(a, b, 0.5);
  m.scale.y = delta.length();
  m.quaternion.setFromUnitVectors(up, delta.normalize());
  return m;
}
export function rod(g, a, b, r, c, n = 9) {
  return stretch(cyl(g, 0, 0, 0, r, 1, c, 'y', n), V(...a), V(...b));
}
export function pipe(g, pts, r, col) {
  return solid(
    g,
    new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p))), 16, r, 7, false),
    col,
  );
}
// Combine rigid pieces per material and keep the joints independent.
export function batch(g) {
  const sets = new Map();
  for (const m of [...g.children]) {
    if (!m.isMesh || m.userData.jointed) continue;
    const geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
    geo.deleteAttribute('uv1');
    m.updateMatrix();
    geo.applyMatrix4(m.matrix);
    if (!sets.has(m.material)) sets.set(m.material, []);
    sets.get(m.material).push(geo);
    g.remove(m);
  }
  for (const [col, list] of sets) solid(g, mergeGeometries(list, false), col);
}
export function sign(g, label, x, y, z, w, h, bg = '#162431', fg = '#fff') {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 96);
  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 65px sans-serif';
  ctx.fillText(label, 256, 51, 482);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const m = solid(
    g,
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, side: T.DoubleSide }),
    x,
    y,
    z,
  );
  m.userData.jointed = true;
  m.castShadow = false;
  m.userData.signCanvas = canvas;
  return m;
}
