import { resetMesh, vertexCount, meshData } from './geometry.js';
import { haulTruck } from './models/truck.js';
import { excavator } from './models/excavator.js';
import { drawRoute, drawRays } from './overlays.js';

// Opaque models are drawn before the semi-transparent range rays.
export function buildFrame(truck, scene, { showRoute = true, showScan = true } = {}) {
  resetMesh(3001);
  haulTruck(truck);
  excavator(truck);
  drawRoute(truck, scene, showRoute);
  const opaque = vertexCount();
  drawRays(truck, showScan);
  return { data: meshData(), opaque };
}
