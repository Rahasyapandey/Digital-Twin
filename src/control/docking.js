import { observe, vehicleControl, move } from './guidance.js';
import { angle } from '../shared/math.js';
import { stops } from '../world/route-map.js';

// The dumping bay uses a painted ground target. The open apron extends 5 m
// beyond the dump point. Lengths are in decimetres, speed is a magnitude.
export const apron = 50,
  rearOffset = 32,
  standoff = 6;
export const lipY = stops.dump.y - rearOffset - standoff;
export function baySensors(t, o) {
  const mark = stops[t.target] || stops.dump;
  const referenceGap = o.y - rearOffset * Math.sin(o.yaw) - (mark.y - rearOffset - standoff);
  const lateral = o.x - mark.x;
  const skew = angle(o.yaw - Math.PI / 2);
  const rear = o.evidence.central.rear * 10;
  const aligned = Math.abs(lateral) < 5 && Math.abs(skew) < Math.PI / 45;
  const granted = t.bayGranted !== false;
  return { referenceGap, lateral, skew, rear, aligned, granted };
}
export function enterDumpBay(t) {
  t.dock = 'approach';
  t.wait = 0;
  t.state = 'dumpBay';
  t.docked = false;
  t.nextScan = 0;
}
export function dockStep(t, dt, note) {
  const o = observe(t),
    sensor = baySensors(t, o);
  const phase = t.dock,
    reverse = phase === 'reverse',
    hold = phase === 'select';
  const remaining = Math.max(
    0,
    reverse ? sensor.referenceGap - standoff : stops[t.target].y + apron - o.y,
  );
  const blocked = !sensor.granted
    ? 'Platform occupied'
    : !sensor.aligned
      ? 'Check apron alignment'
      : o.evidence.quality === 'Lost'
        ? 'Waiting for scan'
        : reverse && sensor.rear < 16
          ? 'Rear clearance blocked'
          : !reverse && o.obstacle
            ? 'Forward path blocked'
            : t.bed > 0
              ? 'Bed not seated'
              : '';
  const atMark = remaining <= 0.03;
  const cruise = Math.min(t.limit ?? 52, reverse ? 14 : 18);
  const arrival = atMark ? 0 : Math.sqrt(2 * 16 * remaining);
  const target = blocked || hold ? 0 : Math.min(cruise, arrival);
  const path = {
    goal: o,
    preview: 0,
    remaining,
    holding: hold,
    stop: !!blocked || hold || atMark,
    road: t.target === 'plant' ? 'plant' : 'dumpBay',
  };
  const motion = {
    target,
    steer: 0,
    dx: 0,
    dy: 0,
    error: 0,
    bearing: o.heading,
    rawSteer: 0,
    lookahead: 0,
    limiting: blocked ? 'Interlock' : hold ? 'Shift' : arrival <= cruise ? 'Arrival' : 'Apron',
    limits: { Arrival: arrival, Traffic: Infinity, Route: cruise, Curve: Infinity },
  };
  const c = vehicleControl(o, path, motion, dt);
  c.dock = { ...sensor, phase, blocked, remaining, standoff, atMark };
  c.gear = hold ? 'N' : reverse ? 'R' : 'D';
  c.turn = 'Straight';
  c.action = c.brake ? (o.speed ? 'Brake' : 'Stop') : reverse ? 'Reverse' : 'Straight';
  c.reason =
    blocked ||
    (hold
      ? 'Stopped · selecting reverse'
      : reverse
        ? t.target === 'plant'
          ? 'Reverse to wash plant hopper'
          : 'Reverse to bay reference'
        : t.target === 'plant'
          ? 'Pull forward on plant apron'
          : 'Pull forward on dumping apron');
  t.control = c;
  move(t, c, dt);
  t.state = blocked ? 'dumpHold' : hold ? 'select' : reverse ? 'reverse' : 'dumpBay';
  if (blocked || t.v > 0) return;
  if (hold) {
    t.wait += dt;
    if (t.wait >= 0.4) {
      t.dock = 'reverse';
      t.wait = 0;
      t.nextScan = 0;
    }
  } else if (atMark) {
    if (reverse) {
      if (Math.abs(sensor.referenceGap - standoff) > 0.15) {
        t.state = 'dumpHold';
        return;
      }
      t.state = 'docked';
      t.docked = true;
      t.dock = null;
      t.wait = 0;
      note('Bay alignment confirmed');
    } else {
      t.dock = 'select';
      t.wait = 0;
    }
  }
}
