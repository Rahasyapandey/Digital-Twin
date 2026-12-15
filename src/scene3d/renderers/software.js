import { cos, sin, abs, max, min, floor, smooth, clamp, mix } from '../../shared/math.js';

// Software rasterization keeps the 3D scene available on computers without WebGL.
export function cpuRenderer(surface, landscape) {
  surface.width = 720;
  surface.height = 456;
  const ctx = surface.getContext('2d'),
    w = surface.width,
    h = surface.height;
  const img = ctx.createImageData(w, h),
    rgb = new Uint32Array(img.data.buffer);
  const depth = new Float32Array(w * h);
  function draw(mesh, cam) {
    const a = cam.forward,
      b = cam.right,
      c = cam.up,
      eye = cam.eye,
      ratio = cam.f * 0.6;
    const q = new Float64Array(9),
      clip = new Float64Array(12),
      raw = new Float64Array(9);
    const dirx = cos(cam.vehicle[2]),
      diry = sin(cam.vehicle[2]);
    function rasterize(value, ray) {
      const x0 = q[0],
        y0 = q[1],
        x1 = q[3],
        y1 = q[4],
        x2 = q[6],
        y2 = q[7];
      const ax = x1 - x0,
        ay = y1 - y0,
        bx = x2 - x0,
        by = y2 - y0,
        det = ax * by - ay * bx;
      if (abs(det) < 0.02) return;
      const minX = max(0, Math.ceil(min(x0, x1, x2))),
        maxX = min(w - 1, floor(max(x0, x1, x2)));
      const minY = max(0, Math.ceil(min(y0, y1, y2))),
        maxY = min(h - 1, floor(max(y0, y1, y2)));
      if (maxX < minX || maxY < minY) return;
      const dv = by / det,
        du = -ay / det;
      for (let y = minY; y <= maxY; y++) {
        let v = ((minX - x0) * by - (y - y0) * bx) / det,
          u = ((y - y0) * ax - (minX - x0) * ay) / det;
        for (let x = minX; x <= maxX; x++, v += dv, u += du) {
          if (u < 0 || v < 0 || u + v > 1) continue;
          const z = q[2] + v * (q[5] - q[2]) + u * (q[8] - q[2]),
            i = y * w + x;
          if (z <= depth[i]) continue;
          if (ray) {
            const old = rgb[i];
            rgb[i] = 0xff000000 | (((old & 0xfefefe) >>> 1) + ((value & 0xfefefe) >>> 1));
          } else {
            depth[i] = z;
            rgb[i] = value;
          }
        }
      }
    }
    for (let n = 0; n < mesh.length; n += 21) {
      const kind = mesh[n + 6];
      if (kind === 3 && !cam.cab) continue;
      let maskBits = 31,
        near = false;
      for (let j = 0; j < 3; j++) {
        const i = n + j * 7;
        const x = mesh[i] - eye[0],
          y = mesh[i + 1] - eye[1];
        let z = mesh[i + 2];
        if (!cam.cab && eye[2] < 450 && (kind === 2 || kind >= 6)) {
          const behind = -(
            (mesh[i] - cam.vehicle[0]) * a[0] +
            (mesh[i + 1] - cam.vehicle[1]) * a[1]
          );
          z *= 1 - 0.91 * smooth(clamp((behind - 11) / 55));
        }
        z -= eye[2];
        const d = x * a[0] + y * a[1] + z * a[2];
        const X = (x * b[0] + y * b[1] + z * b[2]) * ratio,
          Y = -(x * c[0] + y * c[1] + z * c[2]) * ratio;
        maskBits &=
          (d < 1 ? 1 : 0) |
          (X < (-w * d) / 2 ? 2 : 0) |
          (X > (w * d) / 2 ? 4 : 0) |
          (Y < (-h * d) / 2 ? 8 : 0) |
          (Y > (h * d) / 2 ? 16 : 0);
        raw[j * 3] = X;
        raw[j * 3 + 1] = Y;
        raw[j * 3 + 2] = d;
        if (d < 1) near = true;
        const inv = 1 / max(d, 0.25);
        q[j * 3] = w / 2 + X * inv;
        q[j * 3 + 1] = h / 2 + Y * inv;
        q[j * 3 + 2] = inv;
      }
      if (maskBits) continue;
      let glow = 0;
      if (kind < 4 || kind === 6)
        for (const lamp of cam.lampList) {
          const dx = mesh[n] - lamp[0],
            dy = mesh[n + 1] - lamp[1],
            dz = mesh[n + 2] - lamp[2];
          glow += max(0, 1 - (dx * dx + dy * dy + dz * dz) / 4200) ** 2 * 0.72;
        }
      const relx = mesh[n] - cam.vehicle[0],
        rely = mesh[n + 1] - cam.vehicle[1];
      const ahead = relx * dirx + rely * diry,
        across = rely * dirx - relx * diry;
      const flood =
        (kind === 1 || kind === 2) && ahead > 22 && mesh[n + 2] < 28
          ? 0.54 * clamp(1 - abs(across) / 44) * clamp((157 - ahead) / 69)
          : 0;
      const shade = kind === 1 ? 1 - 0.55 * clamp(2 - (ahead / 36) ** 2 - (across / 22) ** 2) : 1;
      const intensity = shade * (kind === 2 || kind === 3 ? 0.61 : kind === 1 ? 0.78 : 1) + flood;
      const redVal = min(255, mesh[n + 3] * (intensity + glow) * 255) | 0;
      const greenVal = min(255, mesh[n + 4] * (intensity + 0.53 * glow) * 255) | 0;
      const blueVal = min(255, mesh[n + 5] * (intensity + 0.24 * glow) * 255) | 0;
      const value = 0xff000000 | (blueVal << 16) | (greenVal << 8) | redVal;
      if (!near) {
        rasterize(value, kind === 5);
        continue;
      }
      // Clip triangles against the near plane before perspective division.
      let len = 0;
      for (let k = 0, k0 = 6; k < 9; k0 = k, k += 3) {
        const d0 = raw[k0 + 2],
          d1 = raw[k + 2];
        if (d0 < 1 !== d1 < 1) {
          const t = (1 - d0) / (d1 - d0);
          clip[len++] = w / 2 + mix(raw[k0], raw[k], t);
          clip[len++] = h / 2 + mix(raw[k0 + 1], raw[k + 1], t);
          clip[len++] = 1;
        }
        if (d1 >= 1) {
          clip[len++] = q[k];
          clip[len++] = q[k + 1];
          clip[len++] = q[k + 2];
        }
      }
      if (len >= 9) {
        q.set(clip.subarray(0, 9));
        rasterize(value, kind === 5);
        if (len === 12) {
          q.set(clip.subarray(6, 12), 3);
          rasterize(value, kind === 5);
        }
      }
    }
  }
  return (cam, objects) => {
    rgb.fill(0xff211910);
    depth.fill(0);
    draw(landscape, cam);
    draw(objects.data, cam);
    ctx.putImageData(img, 0, 0);
  };
}
