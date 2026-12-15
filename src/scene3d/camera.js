import { angle, smooth, clamp, hypot, PI, cos, sin } from '../shared/math.js';
import { cross, sub, mul, dot } from './geometry.js';

export function createView(mode = 'track') {
  return { cameraMode: mode, orbit: 0, elevation: 0, zoom: 1, direction: 0 };
}
export function resetCam(view) {
  Object.assign(view, createView(view.cameraMode));
}
export function followHeading(view, heading) {
  view.direction += angle(heading - view.direction) * 0.085;
}
export function camera(truck, view, lamps) {
  const { cameraMode, orbit, elevation, zoom, direction } = view;
  const t = truck,
    p = t.pose;
  const cab = cameraMode === 'cab',
    overview = cameraMode === 'map';
  const baseAngle = direction;
  const nearLoad = 1 - smooth(clamp((hypot(p.x - 962, p.y - 574) - 25) / 120));
  const nearTip = 1 - smooth(clamp((hypot(p.x - 338, p.y - 174) - 16) / 120));
  const auto = nearLoad * 0.97 + nearTip * 0.56;
  const theta = overview ? -PI / 2 + orbit : cab ? p.a + orbit : baseAngle - 0.46 - auto + orbit;
  const pitch = clamp(
    (overview ? 1.04 : cab ? 0.095 : 0.46 + nearLoad * 0.13) + elevation,
    cab ? -0.5 : 0.22,
    1.53,
  );
  const f = overview ? 1550 : cab ? 740 : 855;
  const target = overview
    ? [600, 380, 8]
    : [
        p.x + cos(p.a) * 26 * (1 - nearLoad - nearTip) - 20 * nearLoad,
        p.y + sin(p.a) * 26 + 27 * nearLoad,
        14 + nearLoad * 5,
      ];
  const forward = [cos(theta) * cos(pitch), sin(theta) * cos(pitch), -sin(pitch)];
  const right = [-sin(theta), cos(theta), 0],
    up = cross(forward, right);
  const eye = cab
    ? [p.x + 19 * cos(p.a), p.y + 19 * sin(p.a), 26]
    : sub(target, mul(forward, zoom * (overview ? 1860 : 174 + nearLoad * 61 + nearTip * 32)));
  const lampList = lamps
    .slice()
    .sort((a, b) => hypot(...sub(a, target)) - hypot(...sub(b, target)))
    .slice(0, 8);
  return {
    eye,
    right,
    up,
    forward,
    f,
    vehicle: [p.x, p.y, p.a],
    cab: +cab,
    dust: +(t.quality === 'Dust'),
    lampList,
  };
}
export function project(v, cam) {
  const d = sub(v, cam.eye),
    z = dot(d, cam.forward);
  if (z < 2) return null;
  return [600 + (dot(d, cam.right) * cam.f) / z, 380 - (dot(d, cam.up) * cam.f) / z, z];
}
