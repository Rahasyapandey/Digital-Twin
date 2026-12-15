import { resetCam } from '../scene3d/camera.js';
import { clamp } from '../shared/math.js';

export function attachCamera(canvas, picker, view, getTruck, invalidate) {
  view.cameraMode = picker.value;
  const orient = () => {
    resetCam(view);
    view.direction = getTruck().pose.a;
    invalidate();
  };
  picker.onchange = () => {
    view.cameraMode = picker.value;
    orient();
  };
  let drag = null;
  canvas.onpointerdown = (e) => {
    const r = canvas.getBoundingClientRect();
    if (e.clientX - r.left > r.width * (innerWidth < 730 ? 1 : 1200 / 1560)) return;
    drag = [e.clientX, e.clientY, view.orbit, view.elevation];
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (!drag) return;
    view.orbit = drag[2] - (e.clientX - drag[0]) * 0.007;
    view.elevation = clamp(drag[3] + (e.clientY - drag[1]) * 0.005, -0.7, 1.1);
    invalidate();
  };
  canvas.onpointercancel = canvas.onpointerup = () => (drag = null);
  canvas.ondblclick = orient;
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (view.cameraMode === 'cab') return;
      e.preventDefault();
      view.zoom = clamp(view.zoom * Math.exp(e.deltaY * 0.001), 0.6, 1.55);
      invalidate();
    },
    { passive: false },
  );
}
