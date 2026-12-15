import { tau } from '../shared/math.js';
import { ivory } from './colors.js';

const newCanvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export function drawingContext(g) {
  function path(pts, close = false) {
    g.beginPath();
    for (const [i, p] of pts.entries()) g[i ? 'lineTo' : 'moveTo'](p.x ?? p[0], p.y ?? p[1]);
    if (close) g.closePath();
  }
  function stroke(c, w = 1) {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.stroke();
  }
  function fill(c) {
    g.fillStyle = c;
    g.fill();
  }
  function rect(x, y, w, h, col, r = 0) {
    if (r) {
      g.beginPath();
      g.roundRect(x, y, w, h, r);
      fill(col);
    } else {
      g.fillStyle = col;
      g.fillRect(x, y, w, h);
    }
  }
  function circle(x, y, r, c) {
    g.beginPath();
    g.arc(x, y, r, 0, tau);
    fill(c);
  }
  function seg(x, y, u, v, c, w = 1) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(u, v);
    stroke(c, w);
  }
  function glow(x, y, r, c) {
    const a = g.createRadialGradient(x, y, 0, x, y, r);
    a.addColorStop(0, c);
    a.addColorStop(1, 'rgba(0,0,0,0)');
    circle(x, y, r, a);
  }
  function label(t, x, y, sz, col = ivory, b = 600, align = 'left', mono = false) {
    g.fillStyle = col;
    g.font =
      b +
      ' ' +
      sz +
      'px ' +
      (mono ? '"DejaVu Sans Mono",monospace' : 'Arial, "Liberation Sans", sans-serif');
    g.textAlign = align;
    g.textBaseline = 'middle';
    g.fillText(t, x, y);
  }
  function local(x, y, a = 0) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
  }
  function done() {
    g.restore();
  }
  return { g, path, stroke, fill, rect, circle, seg, glow, label, local, done };
}
export { newCanvas };
