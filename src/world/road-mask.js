import { width, height, edges, spurs } from './route-map.js';

// Render the lane footprint once. The geometry and sensor models use the same map.
export function createRoadMask(createCanvas) {
  const mask = createCanvas(width, height);
  const context = mask.getContext('2d');
  context.lineJoin = context.lineCap = 'round';
  context.strokeStyle = 'white';
  context.lineWidth = 85;
  for (const edge of edges) {
    context.beginPath();
    for (const [i, p] of edge.pts.entries()) context[i ? 'lineTo' : 'moveTo'](p.x, p.y);
    context.stroke();
  }
  context.lineWidth = 78;
  for (const e of spurs) {
    context.beginPath();
    for (const p of e.pts) if (p.s >= e.entry - 0.01 && p.s <= e.join) context.lineTo(p.x, p.y);
    context.stroke();
  }
  context.fillStyle = 'white';
  for (const bounds of [
    [925, 730, 414, 280, 60],
    [225, 1516, 908, 136, 22],
    [2306, 1060, 148, 259, 30],
    [2472, 1310, 126, 245, 14],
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
