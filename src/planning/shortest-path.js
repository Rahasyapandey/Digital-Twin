import { edges } from '../world/route-map.js';

// Directed shortest path over the open tunnel segments.
function plan(start, target, closed) {
  const pending = [{ at: start, d: 0, path: [] }],
    visited = new Set();
  while (pending.length) {
    pending.sort((a, b) => a.d - b.d);
    const node = pending.shift();
    if (node.at === target) return node.path;
    if (visited.has(node.at)) continue;
    visited.add(node.at);
    for (const edge of edges)
      if (edge.from === node.at && edge.name !== closed)
        pending.push({ at: edge.to, d: node.d + edge.len, path: [...node.path, edge] });
  }
  return [];
}

export { plan };
