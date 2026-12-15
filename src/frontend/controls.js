import { round, PI } from '../shared/math.js';
import { drawingContext } from './canvas.js';
import { titles, station } from '../world/scenarios.js';
import { mint, ivory, gold, cyan } from './colors.js';
import { clock } from './instruments.js';
import { toCsv } from '../data/telemetry.js';

const el = (id) => document.getElementById(id);
let oldKey = '';
export function drawDashboard(canvas, drawScene, sim, view, visibility, running) {
  const display = canvas.getContext('2d');
  const { truck: t, scene, events: history } = sim;
  const autoRoute = el('auto').checked;
  const progress = Array.from(document.querySelectorAll('.progress span'));
  const mobile = window.innerWidth < 730;
  const ratio = Math.min(
    2,
    Math.max(1, (canvas.clientWidth * devicePixelRatio) / (mobile ? 1200 : 1560)),
  );
  const w = round((mobile ? 1200 : 1560) * ratio),
    h = round((mobile ? 1000 : 760) * ratio);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  drawScene(sim, view, visibility, ratio);
  if (mobile) {
    const { g, local, rect, label, done } = drawingContext(display);
    local(0, 0);
    g.scale(ratio, ratio);
    rect(0, 760, 1200, 240, '#101a20');
    label(titles[t.state], 26, 817, 42, mint);
    label(station[t.target], 26, 878, 34, ivory);
    label('Speed ' + (t.v * 0.36).toFixed(1) + ' km/h', 26, 943, 32, ivory);
    label('Load ' + round(t.cargo * 100) + '%', 450, 818, 34, gold);
    label('Bed ' + round(t.bed * 48) + '°', 450, 878, 32, ivory);
    label('Yaw ' + ((-t.yawRate * 180) / PI).toFixed(0) + '°/s', 450, 943, 32, ivory);
    const val = (v) =>
      t.quality === 'Lost' ? 'Offline' : v === null ? 'Clear' : (v / 10).toFixed(1) + ' m';
    label('LiDAR   ' + (t.quality === 'Dust' ? 'Limited' : val(t.front)), 787, 818, 32, mint);
    label('Radar   ' + val(t.radar), 787, 878, 32, gold);
    label('Rear   ' + val(t.rear), 787, 943, 32, cyan);
    done();
  }
  const stage = progressStage(t);
  const key = [
    stage,
    t.state,
    history[0][1],
    scene.fault,
    !!scene.rock,
    running,
    t.pose.x < 396,
    autoRoute,
  ].join();
  if (key !== oldKey) {
    progress.forEach((s, i) => (s.className = i === stage ? 'now' : i < stage ? 'past' : ''));
    el('status').textContent =
      t.state === 'blocked'
        ? 'Stopped · ' +
          (autoRoute && t.route[0]?.to === 'A' ? 'checking bypass' : 'remove rock to continue')
        : t.state === 'fault'
          ? 'Stopped · restore sensors'
          : history[0][1];
    el('rock').textContent = scene.fault
      ? 'Restore sensors'
      : scene.rock
        ? 'Remove rock'
        : 'Add rock';
    el('rock').disabled =
      !scene.fault && !scene.rock && (t.target !== 'load' || t.pose.x >= 396 || t.diverted);
    el('play').textContent = t.state === 'complete' ? 'Replay' : running ? 'Pause' : 'Resume';
    oldKey = key;
  }
  const time = clock(t.t);
  if (el('time').textContent !== time) el('time').textContent = time;
}

export function progressStage(truck) {
  if (truck.state === 'complete') return 6;
  if (truck.target === 'start') return 5;
  if (truck.target === 'dump') return truck.route.length ? 3 : 4;
  if (!truck.route.length) return 2;
  return truck.t < 0.25 ? 0 : 1;
}

function download(contents, type, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([contents], { type }));
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}

export function bindControls({
  restart,
  toggle,
  invalidate,
  visibility,
  getSimulation,
  isRunning,
  setRunning,
}) {
  let initialHTML;
  window.addEventListener('DOMContentLoaded', () => {
    initialHTML = '<!doctype html>\n' + document.documentElement.outerHTML;
  });
  el('offline').onclick = () =>
    download(initialHTML, 'text/html;charset=utf-8', 'MineShift-3D.html');
  el('scenario').onchange = restart;
  el('reset').onclick = restart;
  el('play').onclick = toggle;
  el('rock').onclick = () => {
    getSimulation().toggleObstacle();
    invalidate();
  };
  function bindLayer(id, key) {
    const button = el(id);
    visibility[key] = button.getAttribute('aria-pressed') === 'true';
    button.onclick = () => {
      visibility[key] = !visibility[key];
      button.setAttribute('aria-pressed', String(visibility[key]));
      invalidate();
    };
  }
  bindLayer('scan', 'showScan');
  bindLayer('route', 'showRoute');
  el('auto').onchange = (e) => {
    getSimulation().setAutoRoute(e.target.checked);
    invalidate();
  };
  el('repeat').onchange = (e) => {
    if (e.target.checked && getSimulation().truck.state === 'complete') restart();
  };
  el('full').onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      el('full').textContent = 'Use browser full screen';
    }
  };
  document.onfullscreenchange = () => {
    el('full').textContent = document.fullscreenElement ? 'Exit full screen' : 'Full screen';
    invalidate();
  };
  let resume = false;
  el('help').onclick = () => {
    resume = isRunning();
    setRunning(false);
    el('guide').showModal();
  };
  el('closeGuide').onclick = () => el('guide').close();
  el('guide').onclose = () => setRunning(resume);
  el('csv').onclick = () => {
    const { truck, rows } = getSimulation();
    download(toCsv(rows), 'text/csv', 'haulage-' + truck.mode + '-' + Date.now() + '.csv');
  };
  window.addEventListener('resize', invalidate);
  window.addEventListener('keydown', (e) => {
    if (e.target === document.body && e.code === 'Space') {
      e.preventDefault();
      toggle();
    }
  });
}
