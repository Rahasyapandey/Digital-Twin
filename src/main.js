import { newCanvas } from './frontend/canvas.js';
import { createDisplay } from './frontend/display.js';
import { attachCamera } from './frontend/camera-controls.js';
import { bindControls, drawDashboard } from './frontend/controls.js';
import { createRoadMask } from './world/road-mask.js';
import { createSimulation, STEP_SECONDS } from './simulation/workflow.js';
import { createView, resetCam, followHeading } from './scene3d/camera.js';

// Browser entry point. One map feeds both the virtual sensors and the mine mesh.
const el = (id) => document.getElementById(id);
const canvas = el('map');
const roadAt = createRoadMask(newCanvas);
const drawScene = createDisplay(canvas.getContext('2d'), roadAt);
const view = createView(el('camera').value);
const visibility = { showScan: true, showRoute: true };
let sim, running, dirty, finishedAt, accumulator, lastTime;
function invalidate() {
  dirty = true;
}

function restart() {
  resetCam(view);
  sim = createSimulation(el('scenario').value, roadAt, el('auto').checked);
  running = true;
  finishedAt = 0;
  accumulator = 0;
  lastTime = 0;
  invalidate();
}

function toggle() {
  if (sim.truck.state === 'complete') restart();
  else running = !running;
  invalidate();
}

// The simulation always takes 1/60 s steps, even when the display rate varies.
function frame(now) {
  const elapsed = lastTime ? Math.min((now - lastTime) / 1000, 0.2) : 0;
  lastTime = now;
  if (running && sim.truck.state !== 'complete') {
    accumulator += elapsed * Number(el('rate').value);
    while (accumulator >= STEP_SECONDS) {
      if (sim.truck.state !== 'complete') {
        sim.step();
        followHeading(view, sim.truck.pose.a);
      }
      accumulator -= STEP_SECONDS;
    }
    if (sim.truck.state === 'complete') finishedAt = now;
    invalidate();
  } else if (running && el('repeat').checked && finishedAt && now - finishedAt > 2000) restart();
  if (dirty) {
    drawDashboard(canvas, drawScene, sim, view, visibility, running);
    dirty = false;
  }
  requestAnimationFrame(frame);
}

attachCamera(canvas, el('camera'), view, () => sim.truck, invalidate);
bindControls({
  restart,
  toggle,
  invalidate,
  visibility,
  getSimulation: () => sim,
  isRunning: () => running,
  setRunning(value) {
    running = value;
    lastTime = 0;
    invalidate();
  },
});
restart();
frame(0);
