import { project } from '../scene3d/camera.js';
import { clamp, tau } from '../shared/math.js';
import { gold, mint, cyan, ivory, red } from './colors.js';
import { edges } from '../world/route-map.js';

export function overlay(cam, truck, scene, cameraMode, draw) {
  const { g, glow, stroke, rect, local, path, circle, fill, done, label } = draw;
  g.save();
  g.beginPath();
  g.rect(0, 0, 1200, 760);
  g.clip();
  const t = truck,
    p = t.pose;
  if (cameraMode !== 'map') {
    for (const lamp of cam.lampList) {
      const loc = project(lamp, cam);
      if (!loc || loc[2] < 45 || loc[2] > 300) continue;
      if (!cam.cab && loc[2] < 90) continue;
      glow(loc[0], loc[1], clamp(5300 / loc[2], 10, 55), '#ffb54741');
    }
  }

  if (cameraMode === 'map') {
    for (const [x, y, z, title, c] of [
      [336, 107, 63, 'UNLOADING BAY', gold],
      [920, 487, 84, 'LOADING BAY', gold],
      [235, 657, 58, 'TRUCK START', mint],
      [556, 276, 80, 'BYPASS', cyan],
      [588, 683, 64, 'MAIN TUNNEL', ivory],
      [898, 721, 54, 'EXCAVATOR', gold],
      [369, 590, 2, 'A', mint],
      [768, 590, 2, 'B', mint],
    ]) {
      const q = project([x, y, z], cam);
      if (q && q[0] > 42 && q[0] < 1150 && q[1] > 18 && q[1] < 742) marker(title, q[0], q[1], c);
    }
    const q = project([p.x, p.y, 38], cam);
    if (q) {
      g.beginPath();
      g.arc(q[0], q[1], 25, 0, tau);
      stroke(mint, 2);
    }
  } else {
    const x = 937,
      y = 19;
    rect(x, y, 245, 156, '#061219de', 10);
    local(x + 12, y + 7);
    g.scale(0.184, 0.184);
    g.lineCap = 'round';
    for (const e of edges) {
      path(e.pts);
      stroke('#445763', 42);
    }
    for (const e of t.route) {
      path(e.pts);
      stroke(t.cargo ? gold : mint, 10);
    }
    for (const [u, v] of [
      [338, 174],
      [962, 574],
    ]) {
      circle(u, v, 23, gold);
      circle(u, v, 11, '#141e22');
    }
    if (scene.rock) circle(scene.rock[0], scene.rock[1], 27, red);
    local(p.x, p.y, p.a);
    path(
      [
        [42, 0],
        [-30, -28],
        [-20, 0],
        [-30, 28],
      ],
      true,
    );
    fill(ivory);
    stroke('#0b191e', 6);
    done();
    done();
    if (t.quality === 'Dust') marker('DUST   /   RADAR ACTIVE', 154, 52, gold);
    if (!t.scans.length) marker('SENSOR SIGNAL LOST', 160, 52, red);
    if (t.state === 'replan') marker('BYPASS ACTIVE', 118, 52, mint);
    if (t.block && scene.rock)
      marker('OBSTACLE   ' + (t.range / 10).toFixed(1) + ' m', 595, 62, red);
    if (t.state === 'loading' || t.state === 'ready') marker('BED ALIGNED', 600, 60, mint);
    if (t.state === 'tip' || t.state === 'lower') marker('UNLOADING', 600, 60, gold);
    if (cameraMode === 'cab') {
      const arc = g.createLinearGradient(0, 680, 0, 760);
      arc.addColorStop(0, '#0d171900');
      arc.addColorStop(1, '#0b1115df');
      rect(0, 680, 1200, 80, arc);
    }
  }
  marker(
    cameraMode === 'map' ? 'MINE OVERVIEW' : cameraMode === 'cab' ? 'CAB VIEW' : 'FOLLOW TRUCK',
    118,
    720,
    ivory,
  );
  if (t.state === 'complete') marker('CYCLE COMPLETE', 600, 340, mint, 25);
  done();

  function marker(str, x, y, c, sz = 16) {
    g.font = 'bold ' + sz + 'px Arial, "Liberation Sans", sans-serif';
    const w = g.measureText(str).width + 30;
    rect(x - w / 2, y - sz - 2, w, sz * 2 + 4, '#08151dee', 5);
    label(str, x, y + 1, sz, c, 700, 'center');
  }
}
