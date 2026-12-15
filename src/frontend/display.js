import { buildMine } from '../scene3d/models/mine.js';
import { newCanvas, drawingContext } from './canvas.js';
import { makeRenderer } from '../scene3d/renderers/webgl.js';
import { camera } from '../scene3d/camera.js';
import { buildFrame } from '../scene3d/frame.js';
import { overlay } from './overlay.js';
import { panel } from './instruments.js';

// Upload the static terrain once and rebuild the moving objects each frame.
export function createDisplay(ctx, roadAt) {
  const { landscape, lamps } = buildMine(roadAt);
  const gpuSurface = newCanvas(1200, 760);
  const renderScene = makeRenderer(gpuSurface, landscape);
  const draw = drawingContext(ctx);
  return function drawFrame(sim, view, visibility, scale) {
    const cam = camera(sim.truck, view, lamps);
    renderScene(cam, buildFrame(sim.truck, sim.scene, visibility));
    ctx.save();
    ctx.scale(scale, scale);
    ctx.drawImage(gpuSurface, 0, 0, 1200, 760);
    overlay(cam, sim.truck, sim.scene, view.cameraMode, draw);
    panel(sim.truck, draw);
    ctx.restore();
  };
}
