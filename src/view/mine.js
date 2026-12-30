import { sites } from '../world/obstacles.js';
import * as T from 'three';
import { buildMine } from '../scene3d/models/mine.js';
import { excavator } from '../scene3d/models/excavator.js';
import { washery } from '../scene3d/models/washery.js';
import { edges, spurs, sample } from '../world/route-map.js';
export function mineWorld() {
  const { group, point } = buildMine();
  const operate = excavator(group, point),
    wash = washery(group, point);
  const stone = new T.DodecahedronGeometry(1.55);
  const material = new T.MeshStandardMaterial({ color: 0xee5436 });
  const rocks = Object.values(sites).map((site) => {
    const rock = new T.Mesh(stone, material);
    rock.position.copy(point(site.x, site.y, 1));
    group.add(rock);
    return { id: site.id, rock };
  });
  const routes = [...edges, ...spurs].map((e) => {
    const segments = Math.max(20, Math.ceil(e.len / 12));
    const path = new T.CatmullRomCurve3(
      Array.from({ length: segments + 1 }, (_, i) => {
        const p = sample(e, (e.len * i) / segments);
        return point(p.x, p.y, 0.245);
      }),
    );
    const mesh = new T.Mesh(
      new T.TubeGeometry(path, segments, 0.27, 4, false),
      new T.MeshBasicMaterial({ color: 0x3ef9e4 }),
    );
    group.add(mesh);
    const stopCount = e.bay ? Math.round((segments * e.stop) / e.len) * 4 * 6 : Infinity;
    return { e, mesh, stopCount };
  });
  const rays = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7 }),
  );
  group.add(rays);
  const gravel = new T.DodecahedronGeometry(0.28);
  const gravelMat = new T.MeshStandardMaterial({ color: 0x44484a, roughness: 1 });
  const pieces = Array.from({ length: 16 }, (_, i) => {
    const mesh = new T.Mesh(gravel, gravelMat);
    mesh.scale.set(1.2 + 0.33 * Math.sin(i), 0.88, 1);
    group.add(mesh);
    return mesh;
  });
  const status = new T.MeshStandardMaterial({
    color: 0x141a20,
    emissive: 0xf09c24,
    emissiveIntensity: 3.5,
  });
  const worklight = new T.MeshStandardMaterial({
    color: 0xffedd4,
    emissive: 0xffcd73,
    emissiveIntensity: 4,
  });
  for (const [x, y, h, mat] of [
    [2331, 1157, 3.64, status],
    [2409, 1157, 3.64, status],
    [1445, 957, 16.51, worklight],
    [2443, 1117, 5.78, worklight],
    [2443, 1223, 5.78, worklight],
    [650, 1635, 9.52, worklight],
  ]) {
    const lamp = new T.Mesh(new T.BoxGeometry(0.54, 0.5, 0.52), mat);
    lamp.position.copy(point(x, y, h));
    group.add(lamp);
  }
  function dumpBay(f) {
    const unit = f.assets.find(
      (a) => a.run.truck.target === 'dump' && (a.run.truck.dock || a.run.truck.docked),
    );
    const r = unit?.frames.at(-1),
      dock = unit?.run.truck;
    status.emissive.setHex(
      dock?.state === 'dumpHold' ? 0xff210b : dock?.docked ? 0x19ff85 : 0xffad2a,
    );
    pieces.forEach((mesh, i) => {
      mesh.visible = !!r && r.cargoBefore > r.after.cargo;
      if (!mesh.visible) return;
      const a = (f.ticks / 19 + i * 0.181) % 1;
      mesh.position.copy(
        point(2370 + 12 * Math.cos(i * 34), 1160 - 8 * a, 0.35 + 2.04 * (1 - a * a)),
      );
    });
  }

  function update(fleet, active, markers = true) {
    dumpBay(fleet);
    const current = fleet.assets.find((a) => a.run.truck.state === 'loading')?.run.truck;
    operate(current);
    wash(fleet);
    for (const { id, rock } of rocks) rock.visible = fleet.rocks.includes(id);
    const truck = active.run.truck;
    for (const { e, mesh, stopCount } of routes) {
      const closed = fleet.bypassClosed && e.name === 'bypass';
      const passing = truck.route.some((r) => r.via === e || r.yardBase === e);
      mesh.visible =
        closed ||
        (markers && (passing || (truck.noRoute ? e === truck.route[0] : truck.route.includes(e))));
      mesh.material.color.setHex(closed ? 0xff7368 : 0x3ef9e4);
      mesh.geometry.setDrawRange(0, truck.leaving || passing ? Infinity : stopCount);
    }
    rays.visible = markers;
    if (!markers) return;
    const pos = [],
      colors = [];
    for (const scan of active.run.truck.scans) {
      const c = new T.Color(
        scan.key === 'radar' ? 0xffbb27 : scan.key === 'rear' ? 0x8fbcff : 0x3af9ec,
      );
      scan.rays.forEach((r, i) => {
        if (i % 5 !== 0) return;
        const ray = r.hazard ? new T.Color(0xff4121) : c;
        pos.push(
          ...point(scan.src.x, scan.src.y, 1.3).toArray(),
          ...point(r.x, r.y, 1.3).toArray(),
        );
        colors.push(...ray.toArray(), ...ray.toArray());
      });
    }
    rays.geometry.dispose();
    rays.geometry = new T.BufferGeometry();
    rays.geometry.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    rays.geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  }
  return { group, update, point };
}
