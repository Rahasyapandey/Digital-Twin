import { finish } from './finish.js';
import * as T from 'three';
import { vehicle } from './vehicle.js';
import { software } from './fallback.js';
import { spurs, stops } from '../world/route-map.js';
import { mineWorld } from './mine.js';
const PI = Math.PI;
const clip = (v, a, b) => Math.max(a, Math.min(b, v));
function pad() {
  const group = new T.Group();
  const c = document.createElement('canvas');
  c.width = c.height = 1536;
  const g = c.getContext('2d');
  g.translate(768, 768);
  g.strokeStyle = '#6492a849';
  g.lineWidth = 1.3;
  for (let i = -16; i <= 16; i++) {
    const x = i * 48;
    g.beginPath();
    g.moveTo(x, -768);
    g.lineTo(x, 768);
    g.moveTo(-768, x);
    g.lineTo(768, x);
    g.stroke();
    for (let j = -16; j <= 16; j += 2)
      if (i % 2 === 0) {
        g.fillStyle = '#acd0e275';
        g.fillRect(x - 3, j * 48, 6, 1);
        g.fillRect(x, j * 48 - 3, 1, 6);
      }
  }
  g.strokeStyle = '#8fbbd759';
  g.lineWidth = 2;
  for (const r of [428, 449]) {
    g.beginPath();
    g.arc(0, 0, r, 0, PI * 2);
    g.stroke();
  }
  for (let i = 0; i < 120; i++) {
    g.rotate(PI / 60);
    g.fillStyle = i % 10 === 0 ? '#9dbad4cd' : '#9dbad46d';
    g.fillRect(432, -1, i % 10 === 0 ? 16 : 6, 2);
  }
  for (let i = 0; i < 4; i++) {
    g.rotate(PI / 2);
    g.beginPath();
    g.strokeStyle = '#ffc449ca';
    g.lineWidth = 3.6;
    g.arc(0, 0, 449, -0.078, 0.078);
    g.stroke();
  }
  g.globalCompositeOperation = 'destination-in';
  let fade = g.createRadialGradient(0, 0, 380, 0, 0, 768);
  fade.addColorStop(0, '#fff');
  fade.addColorStop(1, '#fff0');
  g.fillStyle = fade;
  g.fillRect(-768, -768, 1536, 1536);
  g.globalCompositeOperation = 'source-over';
  g.scale(1, 0.53);
  for (let i = 0; i < 3; i++) {
    let shadow = g.createRadialGradient(0, 0, 120, 0, 0, 455);
    shadow.addColorStop(0, '#000d');
    shadow.addColorStop(0.7, '#0006');
    shadow.addColorStop(1, '#0000');
    g.fillStyle = shadow;
    g.fillRect(-480, -480, 960, 960);
  }
  const tex = new T.CanvasTexture(c);
  tex.anisotropy = 8;
  tex.colorSpace = T.SRGBColorSpace;
  const floor = new T.Mesh(
    new T.PlaneGeometry(16, 16),
    new T.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  floor.rotation.x = -PI / 2;
  floor.position.y = -0.04;
  floor.userData.skip = true;
  group.add(floor);
  const shadow = new T.Mesh(new T.PlaneGeometry(14, 14), new T.ShadowMaterial({ opacity: 0.55 }));
  shadow.rotation.x = -PI / 2;
  shadow.position.y = -0.022;
  shadow.receiveShadow = true;
  shadow.userData.skip = true;
  group.add(shadow);
  return group;
}
export function studio(canvas, assets, roadAt, callbacks) {
  let render;
  // A presentation computer can expose WebGL even when its driver stalls.
  const forceSoftware = new URLSearchParams(window.location.search).get('render') === 'software';
  const gl =
    !forceSoftware &&
    canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
  if (gl) {
    render = new T.WebGLRenderer({
      canvas,
      context: gl,
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    });
    render.shadowMap.enabled = true;
    render.shadowMap.type = T.PCFSoftShadowMap;
    render.outputColorSpace = T.SRGBColorSpace;
  } else render = software(canvas);
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(30, 1, 0.1, 1750),
    ray = new T.Raycaster();
  const models = assets.map((a) => vehicle(a.p)),
    floor = pad();
  scene.add(floor, ...models.map((m) => m.root));
  const hemi = new T.HemisphereLight(0xe9f5ff, 0x9198ad, 1.48);
  scene.add(hemi);
  function light(x, y, z, color, energy) {
    const d = new T.DirectionalLight(color, energy);
    d.position.set(x, y, z);
    scene.add(d);
    return d;
  }
  const key = light(-5, 9, 6, 0xfff4dc, 2.18);
  key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -6, right: 6, bottom: -6, top: 6, near: 0.1, far: 30 });
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.normalBias = 0.025;
  key.shadow.bias = -0.0003;
  light(2, 4, -5, 0xb5d9ff, 2.42);
  light(-3, 1, -3, 0xfff8eb, 0.48);
  let w = 0,
    h = 0,
    mode = 'truck',
    index = 0,
    yaw,
    pitch,
    zoom,
    mine,
    drag,
    picking = true,
    pressed;
  const target = new T.Vector3();
  let site;
  function inspectSite(key) {
    if (site === key) return reset();
    site = key;
    yaw = key === 'APRON' ? -0.71 : key === 'DRILL' ? 0.83 : 0.25;
    pitch = key === 'DRILL' ? 0.51 : 0.67;
    zoom = 1;
    callbacks.invalidate();
  }
  function reset() {
    site = null;
    yaw = mode === 'truck' ? -0.72 : 0;
    pitch = mode === 'truck' ? 0.32 : mode === 'mine' ? 1.012 : 0.55;
    zoom = 1;
    callbacks.invalidate();
  }
  function set(i, m) {
    index = i;
    mode = m;
    reset();
  }
  function view(angle, tilt, dist) {
    cam.position
      .copy(target)
      .add(
        new T.Vector3(
          Math.sin(angle) * Math.cos(tilt),
          Math.sin(tilt),
          Math.cos(angle) * Math.cos(tilt),
        ).multiplyScalar(dist),
      );
    cam.lookAt(target);
    cam.updateMatrixWorld();
  }
  function project(v) {
    const s = v.clone().project(cam);
    return { x: ((s.x + 1) * w) / 2, y: ((1 - s.y) * h) / 2, visible: s.z >= -1 && s.z <= 1 };
  }
  function thumbs() {
    render.setSize(300, 168, false);
    cam.aspect = 300 / 168;
    cam.updateProjectionMatrix();
    floor.visible = false;
    const images = models.map((m, i) => {
      models.forEach((m, j) => (m.root.visible = i === j));
      target.set(0, 1.94, 0);
      view(-0.56, 0.245, 10.9);
      render.render(scene, cam);
      return canvas.toDataURL();
    });
    return images;
  }
  const previews = thumbs(),
    drawFinished = finish(render);
  if (render.soft) canvas.style.filter = 'saturate(1.13) contrast(1.04)';
  render.setPixelRatio(render.soft ? 1 : Math.min(1.75, devicePixelRatio || 1));
  function draw() {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return [];
    if (w !== rect.width || h !== rect.height) {
      w = rect.width;
      h = rect.height;
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      render.setSize(w, h, false);
    }
    const inspection = mode === 'truck',
      active = assets[index],
      t = active.run.truck;
    floor.visible = inspection;
    key.castShadow = inspection;
    if (!inspection && !mine) {
      mine = mineWorld(roadAt);
      scene.add(mine.group);
    }
    if (mine) mine.group.visible = !inspection;
    models.forEach((m, i) => {
      m.root.visible = !inspection || i === index;
      if (!m.root.visible) return;
      const tr = assets[i].run.truck;
      m.update(tr);
      if (inspection) {
        m.root.position.set(0, 0, 0);
        m.root.rotation.set(0, 0, 0);
        m.root.scale.setScalar(1);
      } else {
        const { x, y, a } = tr.pose;
        m.root.position.copy(mine.point(x, y, 0.18));
        const front = mine.point(x + 30 * Math.cos(a), y + 30 * Math.sin(a)),
          back = mine.point(x - 30 * Math.cos(a), y - 30 * Math.sin(a));
        m.root.rotation.set(0, PI - a, -Math.atan2(front.y - back.y, 6), 'YXZ');
        m.root.scale.setScalar(0.88);
      }
    });
    const points = [];
    if (inspection) {
      target.set(0, 1.88 + t.bed * 1.08, 0);
      view(yaw, pitch, Math.max(15.9 + t.bed * 3, 21.6 / cam.aspect) * zoom);
    } else {
      mine.update(callbacks.fleet, active);
      if (mode === 'mine') {
        if (site) {
          const [x, y, z, dist] = {
            APRON: [2385, 1190, 1.2, 39],
            DRILL: [1405, 914, 5.2, 40],
            RING: [795, 310, 2.3, 81],
          }[site];
          target.copy(mine.point(x, y, z));
          view(yaw, pitch, Math.max(dist, (dist * 1.36) / cam.aspect) * zoom);
        } else {
          target.set(0, -5, 1);
          view(yaw, pitch, Math.max(368, 530 / cam.aspect) * zoom);
        }
      } else {
        target.copy(models[index].root.position);
        target.y += 1.65;
        if (t.target === 'load' && !t.route.length) {
          target.copy(mine.point(1172, 838, 2.2));
          view(yaw + 1.18, 0.22 + pitch, Math.max(37, 45 / cam.aspect) * zoom);
        } else if (t.dock || t.docked) {
          target.copy(mine.point(2390, 1190, 2.7));
          view(yaw - 1.03, pitch + 0.045, Math.max(29, 37 / cam.aspect) * zoom);
        } else
          view(yaw - t.pose.a - PI / 2 + 0.17, pitch + 0.15, Math.max(21, 26 / cam.aspect) * zoom);
      }
    }
    drawFinished(scene, cam);
    if (inspection) {
      for (const s of models[index].spots) {
        const world = s.owner.localToWorld(s.pos.clone());
        if (s.side && s.side * cam.position.z < 0.3) continue;
        if (s.id === 'rear' || s.id === 'brake') {
          if (cam.position.x < 3) continue;
        }
        if (['coolant', 'radar', 'rpm'].includes(s.id) && cam.position.x > -2.4) continue;
        if (s.id === 'hyd' && cam.position.z < 3) continue;
        if (s.id === 'payload') {
          world.y = Math.max(world.y, active.p.kind === 2 ? 3.01 : 3.82);
        }
        const p = project(world);
        if (p.visible) points.push({ ...p, id: s.id });
      }
    } else if (mode === 'mine') {
      models.forEach((m, i) =>
        points.push({
          ...project(m.root.position.clone().add(new T.Vector3(0, 5.3, 0))),
          id: 'truck' + i,
          label: assets[i].p.id,
        }),
      );
      if (site) {
        points.push({ x: w / 2, y: 36, visible: true, id: site, label: '← MINE OVERVIEW' });
        return points;
      }
      for (const [x, y, label, name] of [
        [stops.load.x, 965, 'LOAD', 'EXCAVATION'],
        [682, 1730, 'START', 'WORKSHOP'],
        [2325, 1060, 'DUMP', 'DUMPING BAY'],
        [2380, 1355, 'APRON', 'BAY VIEW'],
        [1485, 918, 'DRILL', 'DRILL PAD'],
        [803, 335, 'RING', 'PIT RING'],
      ])
        points.push({ ...project(mine.point(x, y, 7)), label: name, id: label });
      if (w > 545) {
        for (const e of spurs) {
          const stand = project(mine.point(e.stand.x, e.stand.y, 0.5));
          const id = e.bay.toUpperCase(),
            p = { ...stand };
          if (id === 'SOUTH') p.y += 17;
          if (id === 'NORTH') p.y += 19;
          if (id === 'WEST') p.y -= 24;
          if (id === 'EAST') p.y -= 24;
          points.push({ ...p, id, label: id + ' BAY', stand });
        }
      }
      callbacks.fleet.points.forEach(([x, y], i) =>
        points.push({
          ...project(mine.point(x, y, 3)),
          label: '×',
          id: 'rock-' + callbacks.fleet.rocks[i],
        }),
      );
    }
    return points;
  }
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ray.setFromCamera(
      { x: (2 * (e.clientX - r.left)) / w - 1, y: 1 - (2 * (e.clientY - r.top)) / h },
      cam,
    );
    const hits = ray.intersectObjects(
      models.filter((m) => m.root.visible).map((m) => m.root),
      true,
    );
    if (!hits.length) return '';
    if (mode !== 'truck') {
      let o = hits[0].object;
      while (o.parent !== scene) o = o.parent;
      return 'truck' + models.findIndex((m) => m.root === o);
    }
    return hits[0].object.userData.key || '';
  }
  canvas.onpointerdown = (e) => {
    pressed = pick(e);
    drag = [e.clientX, e.clientY, yaw, pitch];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (drag) {
      const dx = e.clientX - drag[0],
        dy = e.clientY - drag[1];
      if (Math.hypot(dx, dy) > 3) {
        pressed = '';
        yaw = drag[2] - dx * 0.009;
        pitch = clip(drag[3] + dy * 0.007, mode === 'mine' ? 0.58 : 0.07, 1.53);
        callbacks.hover('');
        callbacks.invalidate();
      }
    } else if (picking) {
      const id = pick(e);
      canvas.style.cursor = id ? 'pointer' : 'grab';
      callbacks.hover(id, e);
    }
  };
  canvas.onpointerleave = () => callbacks.hover('');
  canvas.onpointerup = () => {
    drag = null;
    if (pressed) callbacks.select(pressed);
    pressed = '';
  };
  canvas.onpointercancel = () => {
    drag = null;
    pressed = '';
  };
  canvas.ondblclick = reset;
  function scale(f) {
    zoom = clip(zoom * f, mode === 'mine' ? 0.32 : 0.51, 1.61);
    callbacks.invalidate();
  }
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      scale(Math.exp(0.001 * e.deltaY));
    },
    { passive: false },
  );
  reset();
  return {
    draw,
    inspectSite,
    set,
    reset,
    scale,
    previews,
    soft: !!render.soft,
    rotate: () => {
      yaw += PI;
      callbacks.invalidate();
    },
  };
}
