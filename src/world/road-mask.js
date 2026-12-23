import { width, height, edges, spurs } from './route-map.js';

// Render the lane footprint once. The geometry and sensor models use the same map.
export function createRoadMask(createCanvas) {
  const mask = createCanvas(width, height);
  const context = mask.getContext('2d');
  context.lineJoin = context.lineCap = 'round';
  context.strokeStyle = 'white';
  context.lineWidth = 114;
  for (const edge of edges) {
    context.beginPath();
    for (const [i, p] of edge.pts.entries()) context[i ? 'lineTo' : 'moveTo'](p.x, p.y);
    context.stroke();
  }
  context.lineWidth = 92;
  for (const e of spurs) {
    context.beginPath();
    for (const p of e.pts) if (p.s >= e.entry - 0.01 && p.s <= e.join) context.lineTo(p.x, p.y);
    context.stroke();
  }
  context.fillStyle = 'white';
  for (const bounds of [
    [738, 471, 334, 258, 74],
    [214, 54, 243, 200, 65],
  ]) {
    context.beginPath();
    context.roundRect(...bounds);
    context.fill();
  }
  const pixels = context.getImageData(0, 0, width, height).data;
  return function roadAt(x, y) {
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    return pixels[4 * (Math.floor(y) * width + Math.floor(x)) + 3] > 128;
  };
}
