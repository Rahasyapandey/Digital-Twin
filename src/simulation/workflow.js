import { dockStep } from '../control/docking.js';
import { applyActuators } from '../control/actuators.js';
import { edges, sample } from '../world/route-map.js';
import { scenarios } from '../world/scenarios.js';
import { readSensors } from '../sensors/range.js';
import { updateMotion } from '../sensors/motion.js';
import { perceive } from '../perception/perceive.js';
import { plan } from '../planning/shortest-path.js';
import { applyJunction } from '../planning/junction.js';
import { drive } from '../control/drive.js';
import { command, observe } from '../control/guidance.js';
import { park } from '../control/stations.js';
import { telemetryRow } from '../data/telemetry.js';

export const STEP_SECONDS = 1 / 60;
const SCAN_SECONDS = 1 / 20;
const LOG_SECONDS = 1 / 10;
const CLOCK_TOLERANCE = 0.00001;

// One independent run. The browser and the tests use this same entry point.
export function createSimulation(mode, roadAt, autoRoute = true) {
  if (!Object.hasOwn(scenarios, mode)) throw new Error('Unknown scenario ' + mode);
  const scene = { ...scenarios[mode] };
  const truck = {
    t: 0,
    mode,
    route: plan('start', 'load', 'none'),
    s: 0,
    v: 0,
    steer: 0,
    acc: 0,
    yawRate: 0,
    pose: sample(edges[0], 0),
    state: 'drive',
    cargo: 0,
    bed: 0,
    wait: 0,
    target: 'load',
    timeSample: 0,
    diverted: false,
    delivered: 0,
    stopCount: 0,
  };
  const events = [],
    rows = [];
  function note(text) {
    events.unshift([truck.t, text]);
    events.length = Math.min(events.length, 5);
  }
  function scan() {
    const frame = readSensors(truck, scene, roadAt);
    const result = perceive(frame, roadAt, truck.route, truck.s);
    result.evidence.at = frame.time;
    Object.assign(truck, result);
  }
  function toggleObstacle() {
    if (scene.rock) {
      scene.rock = null;
      note('Main lane cleared');
    } else {
      scene.rock = [1442, 1580];
      note('Rock added to main lane');
    }
    scan();
  }
  function step(dt = STEP_SECONDS) {
    if (truck.state === 'complete') return;
    truck.t += dt;

    const previousSpeed = truck.v,
      previousHeading = truck.pose.a;
    if (truck.t > 3600 && rows.length > 36000) rows.splice(0, 1000);

    truck.hoist = null;
    applyJunction(truck);
    // 1. Obtain a fresh perception result at each sensor sample.
    if (!truck.nextScan || truck.t >= truck.nextScan) {
      scan();
      truck.nextScan = truck.t + (SCAN_SECONDS - CLOCK_TOLERANCE);
    }
    truck.before = {
      path: truck.route.slice(),
      progress: truck.s,
      target: truck.target,
      known: !!truck.mainSeen,
      leaving: !!truck.leaving,
      wait: truck.wait,
      parked: !!truck.parked,
      bedBefore: truck.bed,
      cargoBefore: truck.cargo,
    };
    // 2. Move along the assigned route or handle the current station.
    if (truck.dock) dockStep(truck, dt, note);
    else if (truck.route.length) drive(truck, dt, autoRoute, note, scan);
    else {
      park(truck, dt, note);
      truck.control = command(truck, observe(truck), dt, 0, true);
      applyActuators(truck, truck.control, dt);
    }

    // 3. Measure the resulting motion, then persist the current CSV sample.
    truck.pumpTurns = (truck.pumpTurns || 0) + ((truck.hoist?.rpm || 0) * dt) / 60;
    const gear = truck.control.gear ?? (truck.control.holding ? 'N' : 'D');
    truck.control.gear = truck.gear = gear;
    truck.roll =
      (truck.roll ?? truck.odo ?? 0) + (gear === 'R' ? -1 : 1) * truck.control.actuation.distance;
    truck.odo = (truck.odo || 0) + truck.control.actuation.distance;
    updateMotion(truck, previousSpeed, previousHeading, dt);
    if (truck.t >= truck.timeSample || truck.state === 'complete') {
      rows.push(telemetryRow(truck, scene));
      truck.timeSample = truck.t + (LOG_SECONDS - CLOCK_TOLERANCE);
    }
  }
  note('Loading job assigned');
  scan();
  rows.push(telemetryRow(truck, scene));
  return {
    truck,
    scene,
    rows,
    events,
    step,
    toggleObstacle,
    setAutoRoute(enabled) {
      autoRoute = enabled;
    },
  };
}
