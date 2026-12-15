// Optional Linux renderer for the demonstration video.
import fs from 'node:fs';
import { createCanvas, ImageData } from '@napi-rs/canvas';
import { createRoadMask } from '../../src/world/road-mask.js';
import { createSimulation } from '../../src/simulation/workflow.js';
import { buildMine } from '../../src/scene3d/models/mine.js';
import { buildFrame } from '../../src/scene3d/frame.js';
import { camera, createView, followHeading } from '../../src/scene3d/camera.js';
import { textureData } from '../../src/scene3d/renderers/webgl.js';
import { vertex, fragment } from '../../src/scene3d/renderers/shaders.js';
import { drawingContext } from '../../src/frontend/canvas.js';
import { panel, clock } from '../../src/frontend/instruments.js';
import { overlay } from '../../src/frontend/overlay.js';
import { progressStage } from '../../src/frontend/controls.js';
import { gold, ivory, mint, muted } from '../../src/frontend/colors.js';

const roadAt = createRoadMask(createCanvas);
const { landscape, lamps } = buildMine(roadAt);
const sim = createSimulation('block', roadAt);
const { truck, scene, events } = sim;
const view = createView();
const raw = (b) => Buffer.from(b.buffer, b.byteOffset, b.byteLength);
fs.writeFileSync('noise.bin', textureData());
fs.writeFileSync('ground.bin', raw(landscape));
fs.writeFileSync('vs.glsl', vertex);
fs.writeFileSync('fs.glsl', fragment);
if (process.argv.includes('setup')) process.exit(0);
const movie = process.argv.includes('movie'),
  compose = process.argv.includes('compose');
const shotTimes = movie ? null : [0, 3.5, 10.5, 32, 34, 35, 40, 49, 67, 75];
let k = 0;
for (let tick = 0; tick <= 5400; tick++) {
  if (tick > 0 && truck.state !== 'complete') {
    sim.step();
    followHeading(view, truck.pose.a);
  }
  const sec = tick / 60;
  if (movie ? tick % 9 === 0 : shotTimes.includes(sec)) {
    view.cameraMode = movie
      ? sec < 4
        ? 'track'
        : sec < 10
          ? 'map'
          : sec > 14 && sec < 18
            ? 'cab'
            : sec > 42 && sec < 46
              ? 'cab'
              : sec > 47 && sec < 55
                ? 'map'
                : sec > 81
                  ? 'map'
                  : 'track'
      : sec === 10.5
        ? 'map'
        : sec === 35
          ? 'cab'
          : 'track';
    const cam = camera(truck, view, lamps),
      o = buildFrame(truck, scene);
    if (!compose) {
      for (const a of [
        new Float32Array([
          ...cam.eye,
          ...cam.right,
          ...cam.forward,
          ...cam.up,
          ...cam.vehicle,
          cam.f,
          cam.dust,
          cam.cab,
          ...cam.lampList.flat(),
        ]),
        new Int32Array([o.data.length, o.opaque]),
        o.data,
      ]) {
        let b = raw(a);
        while (b.length) b = b.subarray(fs.writeSync(1, b));
      }
    } else {
      const num = String(k).padStart(5, '0');
      const data = fs.readFileSync('raw/' + num + '.dat');
      const image = new ImageData(
        new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
        1200,
        760,
      );
      const cv = createCanvas(1560, 920);
      const draw = drawingContext(cv.getContext('2d'));
      const { g, rect, label, local, done, circle } = draw;
      rect(0, 0, 1560, 920, '#0a1217');
      g.putImageData(image, 0, 80);
      label('MineShift 3D', 30, 40, 30, ivory, 700);
      label('UNDERGROUND HAULAGE SIMULATION', 274, 41, 16, muted);
      label('Rock in lane', 1190, 41, 21, gold, 600, 'right');
      label('SIM   ' + clock(truck.t) + '    3×', 1527, 41, 19, mint, 600, 'right', true);
      local(0, 80);
      overlay(cam, truck, scene, view.cameraMode, draw);
      panel(truck, draw);
      done();
      const sts = ['Start', 'Approach', 'Load', 'Haul', 'Unload', 'Return'];
      const idx = Math.min(5, progressStage(truck));
      sts.forEach((st, j) => {
        circle(36 + j * 148, 882, 5, j <= idx ? mint : '#405059');
        label(st, 50 + j * 148, 882, 18, j <= idx ? ivory : muted, 600);
      });
      label(events[0][1], 1528, 881, 18, gold, 500, 'right');
      fs.writeFileSync('stills/' + num + '.jpg', cv.toBuffer('image/jpeg', 93));
    }
    k++;
  }
}
