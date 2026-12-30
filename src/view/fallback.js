import * as T from 'three';
// Depth-buffered fallback for browsers without GPU acceleration.
// The same meshes, camera transforms and picking code are used in both modes.
export function software(canvas) {
  const ctx = canvas.getContext('2d'),
    vp = new T.Matrix4(),
    mvp = new T.Matrix4(),
    normal = new T.Matrix3(),
    n = new T.Vector3(),
    dir = new T.Vector3(-0.35, 0.86, 0.38);
  let image, pixels, depth;
  function setSize(w, h) {
    canvas.width = Math.round(w);
    canvas.height = Math.round(h);
    image = ctx.createImageData(canvas.width, canvas.height);
    pixels = new Uint32Array(image.data.buffer);
    depth = new Float32Array(pixels.length);
  }
  function render(scene, cam) {
    const w = canvas.width,
      h = canvas.height;
    pixels.fill(0);
    depth.fill(Infinity);
    scene.updateMatrixWorld();
    cam.updateMatrixWorld();
    vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const q = new Float32Array(9);
    scene.traverseVisible((obj) => {
      if (!obj.isMesh || obj.userData.skip) return;
      const geo = obj.geometry,
        attr = geo.attributes.position;
      if (!attr) return;
      // Textured equipment plates remain legible on the CPU renderer.
      const label = obj.userData.signCanvas;
      if (label && !obj.userData.signPixels)
        obj.userData.signPixels = new Uint32Array(
          label.getContext('2d').getImageData(0, 0, label.width, label.height).data.buffer,
        );
      const vert = attr.array,
        colors = geo.attributes.color?.array;
      const def =
        obj.material.color
          ?.clone()
          .add(obj.material.emissive || new T.Color(0, 0, 0))
          .convertLinearToSRGB() || new T.Color(0.25, 0.28, 0.3);
      def.r = Math.min(1, def.r);
      def.g = Math.min(1, def.g);
      def.b = Math.min(1, def.b);
      const en = mvp.multiplyMatrices(vp, obj.matrixWorld).elements;
      normal.getNormalMatrix(obj.matrixWorld);
      for (let i = 0; i < Math.min(geo.drawRange.count, geo.index?.count || attr.count); i += 3) {
        let behind = false,
          idx;
        for (let k = 0; k < 3; k++) {
          idx = (geo.index ? geo.index.array[i + k] : i + k) * 3;
          const x = vert[idx],
            y = vert[idx + 1],
            z = vert[idx + 2],
            d = en[3] * x + en[7] * y + en[11] * z + en[15];
          if (d <= 0) {
            behind = true;
            break;
          }
          q[k * 3] = (0.5 + (0.5 * (en[0] * x + en[4] * y + en[8] * z + en[12])) / d) * w;
          q[k * 3 + 1] = (0.5 - (0.5 * (en[1] * x + en[5] * y + en[9] * z + en[13])) / d) * h;
          q[k * 3 + 2] = (en[2] * x + en[6] * y + en[10] * z + en[14]) / d;
        }
        if (behind) continue;
        const x = q[0],
          y = q[1],
          ax = q[3] - x,
          ay = q[4] - y,
          bx = q[6] - x,
          by = q[7] - y,
          det = ax * by - ay * bx;
        if (Math.abs(det) < 0.02) continue;
        const lo = Math.max(0, Math.ceil(Math.min(x, q[3], q[6]))),
          hi = Math.min(w - 1, Math.floor(Math.max(x, q[3], q[6]))),
          top = Math.max(0, Math.ceil(Math.min(y, q[4], q[7]))),
          bottom = Math.min(h - 1, Math.floor(Math.max(y, q[4], q[7])));
        if (lo > hi || top > bottom) continue;
        let br = 0.87;
        if (geo.attributes.normal && !colors)
          br =
            0.53 +
            0.54 *
              n
                .fromArray(geo.attributes.normal.array, idx)
                .applyMatrix3(normal)
                .normalize()
                .dot(dir) +
            0.18;
        const rgb = colors ? new T.Color().fromArray(colors, idx).convertLinearToSRGB() : def;
        const ch = (v) => Math.min(255, Math.max(0, v * br * 255)) | 0;
        const packed = 0xff000000 | ch(rgb.r) | (ch(rgb.g) << 8) | (ch(rgb.b) << 16);
        let uv;
        if (label) {
          const coords = geo.attributes.uv;
          uv = [0, 1, 2].map((k) => {
            const j = geo.index ? geo.index.array[i + k] : i + k;
            return [coords.getX(j) * (label.width - 1), (1 - coords.getY(j)) * (label.height - 1)];
          });
        }
        for (let yy = top; yy <= bottom; yy++) {
          let a = ((lo - x) * by - (yy - y) * bx) / det,
            b = ((yy - y) * ax - (lo - x) * ay) / det;
          for (let xx = lo; xx <= hi; xx++, a += by / det, b -= ay / det) {
            if (a < 0 || b < 0 || a + b > 1) continue;
            const z = q[2] + a * (q[5] - q[2]) + b * (q[8] - q[2]),
              offset = yy * w + xx;
            if (z < depth[offset]) {
              depth[offset] = z;
              if (uv) {
                const tx = Math.round((1 - a - b) * uv[0][0] + a * uv[1][0] + b * uv[2][0]);
                const ty = Math.round((1 - a - b) * uv[0][1] + a * uv[1][1] + b * uv[2][1]);
                pixels[offset] = obj.userData.signPixels[ty * label.width + tx];
              } else pixels[offset] = packed;
            }
          }
        }
      }
    });
    ctx.putImageData(image, 0, 0);
  }
  return { setSize, render, setPixelRatio() {}, soft: true };
}
