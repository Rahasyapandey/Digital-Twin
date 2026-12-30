import * as T from 'three';
import { vehicle } from './vehicle.js';
import { software } from './fallback.js';
import { designs, pins, maxBed, lifts } from '../control/mechanisms.js';
import { clamp } from '../shared/math.js';

const V = (...v) => new T.Vector3(...v),
  up = V(0, 1, 0);
const amber = 0xffb32c,
  aqua = 0x28cce6,
  steel = 0xc3d4dd,
  ink = 0x274051,
  warm = 0xff654e,
  mint = 0x4ed6a0;
const keyFor = {
  battery: 'controller',
  rpm: 'engine',
  coolant: 'engine',
  exhaust: 'engine',
  visibility: 'lidar',
  rear: 'lidar',
  hyd: 'pump',
  hub: 'drive',
  vib: 'chassis',
};
function assembly(p) {
  const m = vehicle(p),
    { root, bed, wheels } = m;
  const kind = p.kind,
    d = designs[kind];
  const shell = [],
    selectables = [],
    rods = [],
    rotors = [],
    pads = [],
    lamps = [],
    extras = new T.Group();
  const a = wheels.fl.position.x,
    z = wheels.rl.position.x;
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    let id = obj.userData.key;
    if (Object.hasOwn(wheels, id)) obj.userData.wheel = id;
    id = obj.userData.wheel ? 'wheel' : keyFor[id] || id;
    obj.userData.part = id;
    if (!obj.userData.wheel) shell.push(obj);
    // The original materials are shared with the rest of the fleet.
    obj.material = obj.material.clone();
    selectables.push(obj);
  });
  root.add(extras);
  const put = (parent, key, geo, x, y, z, col) => {
    const o = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ color: col, metalness: 0.22, roughness: 0.49 }),
    );
    o.position.set(x, y, z);
    o.userData.part = key;
    parent.add(o);
    selectables.push(o);
    return o;
  };
  const box = (parent, key, x, y, z, w, h, dep, col) =>
    put(parent, key, new T.BoxGeometry(w, h, dep), x, y, z, col);
  const barrel = (parent, key, x, y, z, r, len, col, axis = 'z') => {
    const o = put(parent, key, new T.CylinderGeometry(r, r, len, 20), x, y, z, col);
    if (axis === 'z') o.rotation.x = Math.PI / 2;
    if (axis === 'x') o.rotation.z = Math.PI / 2;
    return o;
  };
  function span(o, start, end) {
    const direction = end.clone().sub(start);
    o.position.copy(start).lerp(end, 0.5);
    o.scale.y = direction.length();
    o.quaternion.setFromUnitVectors(up, direction.normalize());
  }
  for (const s of [-1, 1]) {
    // Longitudinal chassis members, motors and exposed shafts.
    box(extras, 'chassis', 0, 1.04, 0.65 * s, 6.8, 0.29, 0.22, ink);
    box(extras, 'bed', 0.92, d.pivot, 0.88 * s, 4.94, 0.16, 0.15, amber);
    barrel(extras, 'drive', z, d.radius, 0.67 * s, 0.43, 0.76, mint);
    for (let i = 0; i < 6; i++)
      barrel(extras, 'drive', z, d.radius, (0.37 + i * 0.115) * s, 0.452, 0.04, ink);
    const rotor = new T.Group();
    rotor.position.set(z, d.radius, 1.05 * s);
    extras.add(rotor);
    box(rotor, 'drive', 0, 0, 0, 0.73, 0.09, 0.04, steel);
    rotors.push(rotor);
    barrel(extras, 'chassis', pins.hingeX, d.pivot, s * 1.1, 0.135, 0.43, amber);
    const foot = V(pins.footX, pins.footY, s * pins.z);
    const sleeves = [0.18, 0.15, 0.123, 0.097].map((r, i) =>
      barrel(root, 'lift', 0, 0, 0, r, 1, [amber, 0x718ea9, 0x9bb3c7, steel][i], 'y'),
    );
    const knuckle = barrel(root, 'lift', 0, 0, 0, 0.151, 0.4, ink);
    barrel(root, 'lift', ...foot.toArray(), 0.187, 0.46, ink);
    rods.push({ foot, sleeves, knuckle });
    const light = box(root, 'brake', 3.433, 0.96, 1.33 * s, 0.05, 0.16, 0.32, warm);
    lamps.push(light);
  }
  for (const [id, wheel] of Object.entries(wheels)) {
    const s = id[1] === 'l' ? 1 : -1;
    const mark = box(
      wheel,
      'wheel',
      0,
      d.radius * 0.36,
      0.64 * s,
      0.056,
      d.radius * 0.32,
      0.043,
      steel,
    );
    mark.userData.wheel = id;
    const brakeMount = new T.Group();
    brakeMount.position.copy(wheel.position);
    extras.add(brakeMount);
    barrel(brakeMount, 'brake', 0, 0, -s * 0.51, 0.57 * d.radius, 0.16, steel);
    const pad = box(brakeMount, 'brake', -0.3, 0.12, -s * 0.55, 0.27, 0.52, 0.31, warm);
    pad.userData.wheel = id;
    pads.push({ pad, brakeMount, id });
  }
  // Steering unit, rack, supply pump, manifold and electric cabinet.
  barrel(extras, 'steer', a - 0.44, d.radius + 0.19, 0, 0.26, 1.36, aqua);
  const rack = box(extras, 'steer', a - 0.44, d.radius + 0.19, 0, 0.105, 0.105, 2.63, steel);
  box(extras, 'controller', a, 1.71, 0, 0.96, 0.56, 1.58, 0x54839c);
  box(extras, 'engine', -1.19, 1.38, 0, 0.93, 0.86, 1.2, ink);
  for (let i = 0; i < 7; i++)
    box(extras, 'engine', -1.55 + i * 0.12, 1.81, 0, 0.047, 0.09, 1.18, steel);
  barrel(extras, 'pump', -0.14, 1.36, 0.14, 0.37, 1.41, aqua);
  const pumpMark = box(extras, 'pump', -0.14, 1.36, 0.88, 0.55, 0.088, 0.1, steel);
  box(extras, 'valve', 0.41, 1.4, 0.54, 0.44, 0.39, 0.69, amber);
  const spool = barrel(extras, 'valve', 0.41, 1.4, 0.54, 0.093, 1.02, steel);
  for (const s of [-1, 1]) {
    const line = new T.CatmullRomCurve3([
      V(0.42, 1.4, 0.63),
      V(0.6, 1.2, 0.55 * s),
      V(0.63, 1.06, 1.05 * s),
      V(0.82, 1.04, 1.12 * s),
    ]);
    put(extras, 'valve', new T.TubeGeometry(line, 14, 0.047, 6, false), 0, 0, 0, aqua);
  }
  const offset = p.kind === 1 ? 0 : 0.68;
  const sensorPos = m.spots.find((q) => q.id === 'visibility').pos;
  const gps = barrel(
    root,
    'gps',
    sensorPos.x + 0.62,
    sensorPos.y - 0.23,
    offset + 0.3,
    0.127,
    0.115,
    mint,
    'y',
  );
  box(extras, 'imu', 0.03, 1, 0.12, 0.48, 0.32, 0.32, mint);
  const targets = {
    gps: gps.position,
    lidar: sensorPos,
    radar: m.spots.find((q) => q.id === 'radar').pos,
    imu: V(0, 1, 0.2),
    engine: V(-1.35, 1.6, -0.8),
    controller: V(a, 1.7, 0),
    perception: sensorPos,
    steer: V(a - 0.36, d.radius + 0.15, 0.98),
    pump: V(-0.14, 1.36, 0.88),
    valve: V(0.41, 1.4, 0.94),
    chassis: V(0, 1, 0.65),
    drive: V(z, d.radius, 0.85),
    brake: V(z - 0.29, d.radius + 0.12, 1.1),
    wheel: V(a, d.radius, 1.94),
    lift: V(),
    bed: V(),
    payload: V(),
  };
  function update(f, cut, key, wheel) {
    const h = f.mechanism,
      b = h.hoist,
      t = f.after,
      c = f.control;
    m.update({ ...t, control: c });
    extras.visible = cut;
    for (const o of shell) o.visible = !cut;
    gps.visible = !cut;
    // The ram joints follow the moving bed pins. No wall-clock animations.
    const theta = t.bed * maxBed;
    for (const { foot, sleeves, knuckle } of rods) {
      const tip = V(
        pins.hingeX - pins.arm * Math.cos(theta),
        d.pivot + pins.arm * Math.sin(theta),
        foot.z,
      );
      const mid = foot.clone().lerp(tip, 0.6);
      // Three nested stages move by equal fractions of measured extension.
      const axis = tip.clone().sub(foot).normalize();
      sleeves.forEach((tube, i) => {
        const start = foot.clone().addScaledVector(axis, (b.stroke * i) / 3);
        span(tube, start, start.clone().addScaledVector(axis, lifts[kind].rest));
      });
      knuckle.position.copy(tip);
      if (foot.z > 0) targets.lift.copy(mid);
    }
    targets.bed.set(
      pins.hingeX - 2.1 * Math.cos(theta) + 0.71 * Math.sin(theta),
      d.pivot + 2.1 * Math.sin(theta) + 0.71 * Math.cos(theta),
      1.76,
    );
    targets.payload.copy(targets.bed).add(V(0, 0.74, -1.7));
    const w = wheels[wheel].position;
    targets.wheel.copy(w);
    targets.wheel.z *= 1.42;
    targets.brake.copy(w).add(V(-0.3, 0.15, 0));
    targets.brake.z *= 0.69;
    for (const obj of extras.children)
      if (obj.userData.part === 'bed') {
        obj.position.x = pins.hingeX - 2.44 * Math.cos(theta);
        obj.position.y = d.pivot + 2.44 * Math.sin(theta);
        obj.rotation.z = -theta;
      }
    rack.position.z = c.actuation.servo.rack;
    spool.position.z = 0.54 + b.valve * 0.0022;
    for (const r of rotors) r.rotation.z = (t.roll / 10 / d.radius) * 18;
    pumpMark.rotation.z = t.pumpTurns * Math.PI * 2;
    for (const { pad, brakeMount, id } of pads) {
      pad.material.color.setHex(c.brake > 0 ? warm : ink);
      brakeMount.rotation.y = id[0] === 'f' ? -t.steer : 0;
    }
    for (const lamp of lamps) lamp.material.color.setHex(c.brake > 0 ? 0xff4134 : 0x552329);
    for (const obj of selectables) {
      const part = obj.userData.part;
      const selected =
        (part === key ||
          (key === 'steer' && obj.userData.wheel?.startsWith('f')) ||
          (key === 'drive' && obj.userData.wheel?.startsWith('r'))) &&
        (!(key === 'wheel' || key === 'brake') ||
          !obj.userData.wheel ||
          obj.userData.wheel === wheel);
      if (obj.material.emissive && !obj.material.userData.lamp)
        obj.material.emissive.setHex(selected ? 0x493009 : 0);
    }
  }
  return { ...m, targets, update, selectables };
}
export function mechanicalView(canvas, choose) {
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(30, 1, 0.1, 110);
  const gl =
    new URLSearchParams(location.search).get('render') !== 'software' &&
    canvas.getContext('webgl2', { alpha: true, antialias: true });
  const renderer = gl
    ? new T.WebGLRenderer({ canvas, context: gl, alpha: true, antialias: true })
    : software(canvas);
  renderer.setPixelRatio(renderer.soft ? 1 : Math.min(devicePixelRatio, 1.65));
  const ambient = new T.HemisphereLight(0xf5faff, 0xa8bbc8, 1.7);
  scene.add(ambient);
  for (const [x, y, z, i, k] of [
    [-5, 8, 6, 2.55, 0xfff0d3],
    [3, 3, -4, 2.33, 0xbdd9ff],
    [-5, 1, -2, 1.2, 0x89c6ff],
  ]) {
    const l = new T.DirectionalLight(k, i);
    l.position.set(x, y, z);
    scene.add(l);
  }
  let view,
    unit,
    active,
    cut = false,
    yaw = -0.57,
    pitch = 0.29,
    zoom = 1,
    drag,
    dirty = true,
    lastPaint = 0;
  const ray = new T.Raycaster(),
    host = canvas.parentElement;
  let W = 0,
    H = 0;
  const setDirty = () => {
    dirty = true;
    if (active) draw();
  };
  function draw() {
    if (!active) return;
    const { a, f, key, wheel } = active;
    const width = host.clientWidth,
      height = host.clientHeight;
    if (!width || !height) return;
    if (width !== W || height !== H) {
      W = width;
      H = height;
      cam.aspect = W / H;
      cam.updateProjectionMatrix();
      renderer.setSize(W, H, false);
      dirty = true;
    }
    if (unit !== a.p) {
      if (view) {
        scene.remove(view.root);
        view.root.traverse((obj) => {
          if (obj.isMesh) {
            obj.geometry.dispose();
            if (!obj.material.map?.userData.shared) obj.material.map?.dispose();
            obj.material.dispose();
          }
        });
      }
      view = assembly(a.p);
      scene.add(view.root);
      unit = a.p;
      dirty = true;
    }
    const now = performance.now();
    if (!dirty && now - lastPaint < (renderer.soft ? 130 : 48)) return;
    if (
      !dirty &&
      view.prev &&
      view.prev.after.odo === f.after.odo &&
      view.prev.after.bed === f.after.bed &&
      view.prev.after.steer === f.after.steer &&
      view.prev.after.cargo === f.after.cargo &&
      view.prev.control.brake === f.control.brake &&
      view.prev.mechanism.hoist.valve === f.mechanism.hoist.valve
    )
      return;
    lastPaint = now;
    dirty = false;
    view.prev = f;
    view.update(f, cut, key, wheel);
    const focus = V(0, (cut ? 1.21 : unit.kind === 2 ? 1.56 : 1.94) + f.after.bed * 1.16, 0);
    const dist =
      Math.max(
        (cut ? 12.1 : 13.65) + (cut ? 4.5 : 4.75) * f.after.bed,
        (23 + f.after.bed * 2) / cam.aspect,
      ) * zoom;
    const elevation = clamp(pitch + (cut ? 0.14 : 0), 0.04, 1.53);
    cam.position
      .copy(focus)
      .add(
        V(
          Math.sin(yaw) * Math.cos(elevation),
          Math.sin(elevation),
          Math.cos(yaw) * Math.cos(elevation),
        ).multiplyScalar(dist),
      );
    cam.lookAt(focus);
    cam.updateMatrixWorld();
    renderer.render(scene, cam);
    const project = (p) => {
      const q = p.clone().project(cam);
      return [((q.x + 1) * W) / 2, ((1 - q.y) * H) / 2];
    };
    const ids = cut
      ? ['controller', 'steer', 'pump', 'lift', 'drive', 'brake']
      : ['lidar', 'radar', 'steer', 'bed', 'lift', 'drive'];
    if (!ids.includes(key))
      ids[
        key === 'wheel' || key === 'brake'
          ? 5
          : key === 'gps' || key === 'perception'
            ? 0
            : key === 'payload'
              ? 3
              : 1
      ] = key;
    const list = ids
      .map((id) => ({ id, xy: project(view.targets[id]) }))
      .sort((a, b) => a.xy[0] - b.xy[0]);
    const pins = host.querySelectorAll('.mhPin');
    let lines = '';
    for (let side = 0; side < 2; side++) {
      const sorted = list.slice(side * 3, side * 3 + 3).sort((a, b) => a.xy[1] - b.xy[1]);
      sorted.forEach(({ id, xy: [x, y] }, i) => {
        const el = pins[side * 3 + i],
          sel = key === id;
        const ry = H * (0.17 + i * 0.32),
          rx = side ? W - 15 : 15;
        const label = active.labels[id];
        el.dataset.pick = id;
        el.classList.toggle('chosen', sel);
        el.classList.toggle('east', !!side);
        if (el.textContent !== label) el.textContent = label;
        el.setAttribute('aria-label', label + ' on truck');
        el.style.top = ry + 'px';
        el.style.left = rx + 'px';
        el.hidden = x < 0 || x > W || y < 0 || y > H || !active.pins;
        if (el.hidden) return;
        const w = el.offsetWidth,
          start = rx + (side ? -w : w),
          off = side ? -1 : 1;
        const col = sel ? '#ffbf37' : '#7fd9ee';
        lines +=
          '<path d="M' +
          start +
          ' ' +
          ry +
          'h' +
          off * Math.min(24, Math.abs(x - start) * 0.34) +
          'L' +
          x +
          ' ' +
          y +
          '" fill="none" stroke="' +
          col +
          '" stroke-width="' +
          (sel ? 1.9 : 1.1) +
          '" opacity="' +
          (sel ? 1 : 0.75) +
          '"/><circle cx="' +
          x +
          '" cy="' +
          y +
          '" r="' +
          (sel ? 5 : 3.6) +
          '" fill="' +
          col +
          '" stroke="#101820" stroke-width="1.5"/>';
      });
    }
    host.querySelector('svg.mhWires').innerHTML = lines;
  }
  canvas.onpointerdown = (e) => {
    drag = { x: e.clientX, y: e.clientY, yaw, pitch };
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (Math.hypot(dx, dy) > 4) drag.moved = true;
    if (!drag.moved) return;
    yaw = drag.yaw - dx * 0.009;
    pitch = clamp(drag.pitch + dy * 0.009, 0.04, 1.44);
    setDirty();
  };
  canvas.onpointerup = (e) => {
    if (!drag) return;
    const click = !drag.moved;
    drag = null;
    if (!click || !view) return;
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      { x: ((e.clientX - r.left) / W) * 2 - 1, y: 1 - ((e.clientY - r.top) / H) * 2 },
      cam,
    );
    const hits = ray.intersectObjects(view.selectables, false);
    for (const h of hits) {
      let o = h.object;
      while (o && o.visible) o = o.parent;
      if (o) continue;
      const { part, wheel } = h.object.userData;
      if (part) choose(part, wheel);
      break;
    }
  };
  canvas.onpointercancel = () => (drag = null);
  new ResizeObserver(setDirty).observe(host);
  return (next) => {
    if (
      !active ||
      active.key !== next.key ||
      active.wheel !== next.wheel ||
      (next.paused && (!active.paused || active.f !== next.f)) ||
      active.pins !== next.pins ||
      next.cut !== cut ||
      next.camera
    )
      dirty = true;
    cut = next.cut;
    if (next.camera === 'reset') {
      yaw = -0.57;
      pitch = 0.29;
      zoom = 1;
    }
    if (next.camera === 'side') {
      yaw = 0;
      pitch = 0.125;
      zoom = 1;
    }
    if (next.camera === 'rear') {
      yaw = 2.52;
      pitch = 0.32;
      zoom = 1;
    }
    if (next.camera === 'in') zoom = Math.max(0.6, zoom * 0.86);
    if (next.camera === 'out') zoom = Math.min(1.6, zoom * 1.16);
    active = next;
    draw();
  };
}
