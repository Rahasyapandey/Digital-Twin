import { sites } from '../world/obstacles.js';
import * as T from 'three';
import { buildMine } from '../scene3d/models/mine.js';
import { excavator } from '../scene3d/models/excavator.js';
import { meshData, resetMesh } from '../scene3d/geometry.js';
import { edges, spurs } from '../world/route-map.js';
const point = (x, y, h = 0) => new T.Vector3((x - 600) / 10, h, (y - 380) / 10);
function convert(data) {
  const pos = [],
    col = [];
  for (let i = 0; i < data.length; i += 21) {
    const kind = data[i + 6];
    if (kind === 3) continue;
    for (let j = i; j < i + 21; j += 7) {
      const x = data[j],
        z = data[j + 1],
        h = data[j + 2];
      pos.push((x - 600) / 10, h / 10, (z - 380) / 10);
      if (kind === 2) {
        const k =
          0.38 + data[j + 3] + 0.14 * Math.sin(h * 0.45 + x * 0.03) + 0.04 * Math.sin(0.9 * z);
        const a = h >= 65 ? 0.11 : 0.3;
        col.push(k * a, k * a * 1.31, k * a * 1.53);
      } else if (kind === 1) {
        const k = 0.29 + 0.035 * Math.sin(x * 411 + z * 118);
        col.push(k, k * 1.08, k * 1.12);
      } else col.push(data[j + 3], data[j + 4], data[j + 5]);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      col.map((v) => v ** 2.2),
      3,
    ),
  );
  return geo;
}
export function mineWorld(roadAt) {
  const group = new T.Group(),
    mat = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide });
  const { landscape } = buildMine(roadAt);
  const ground = new T.Mesh(convert(landscape), mat);
  group.add(ground);
  const loader = new T.Mesh(new T.BufferGeometry(), mat);
  group.add(loader);
  const stone = new T.DodecahedronGeometry(1.45);
  const material = new T.MeshStandardMaterial({ color: 0xee5436 });
  const rocks = Object.values(sites).map((site) => {
    const rock = new T.Mesh(stone, material);
    rock.position.copy(point(site.x, site.y, 1));
    group.add(rock);
    return { id: site.id, rock };
  });
  const routes = [...edges, ...spurs].map((e) => {
    const path = new T.CatmullRomCurve3(e.pts.map((p) => point(p.x, p.y, 0.116)));
    const mesh = new T.Mesh(
      new T.TubeGeometry(path, 100, 0.095, 4, false),
      new T.MeshBasicMaterial({ color: 0x3ef9e4 }),
    );
    group.add(mesh);
    const stopCount = e.bay ? Math.round((100 * e.stop) / e.len) * 4 * 6 : Infinity;
    return { e, mesh, stopCount };
  });
  const rays = new T.LineSegments(
    new T.BufferGeometry(),
    new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.7 }),
  );
  group.add(rays);
  let last = -1;
  function update(fleet, active) {
    const current = fleet.assets.find((a) => a.run.truck.state === 'loading')?.run.truck;
    if (last !== (current?.wait ?? 0)) {
      last = current?.wait ?? 0;
      resetMesh(3001);
      excavator(current || { state: 'idle' });
      loader.geometry.dispose();
      loader.geometry = convert(meshData());
    }
    for (const { id, rock } of rocks) rock.visible = fleet.rocks.includes(id);
    const truck = active.run.truck;
    for (const { e, mesh, stopCount } of routes) {
      const closed = fleet.bypassClosed && e.name === 'bypass';
      const passing = truck.route.some((r) => r.via === e);
      mesh.visible =
        closed || passing || (truck.noRoute ? e === truck.route[0] : truck.route.includes(e));
      mesh.material.color.setHex(closed ? 0xff7368 : 0x3ef9e4);
      mesh.geometry.setDrawRange(0, truck.leaving || passing ? Infinity : stopCount);
    }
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
