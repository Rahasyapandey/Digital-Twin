import { n, speed, deg, D } from './trace-values.js';
// Summarise the same captured controller decision used by the geometry.
// Keep underlying values unrounded until the last display conversion.
function explain(f, t) {
  const c = f.control,
    o = c.obs,
    h = f.mechanism.hoist;
  if (t.mode === 'hoist')
    return h.flow > 0
      ? 'The truck is parked. The pump sends oil into both cylinders, raising the bed.'
      : h.flow < 0
        ? 'The valve lets oil return to the tank. Gravity lowers the bed.'
        : 'The pump is off. The stroke sensors report the bed position.';
  if (t.mode === 'dock')
    return c.dock.blocked
      ? 'The rear scan detects an obstruction. The truck holds the brakes.'
      : c.gear === 'D'
        ? 'The truck pulls forward to make room for reversing.'
        : c.gear === 'N'
          ? 'The truck stops in neutral before changing direction.'
          : c.brake
            ? 'The controller slows the truck to stop at the dumping mark.'
            : 'The rear sensor checks the gap as the truck reverses towards the dumping mark.';
  if (t.mode === 'load')
    return 'The brakes hold the truck under the excavator. Load cells measure the material added to the bed.';
  if (f.rerouted)
    return 'The original route is blocked. The planner selects an open bypass before the truck moves again.';
  if (o.obstacle)
    return o.evidence.quality === 'Lost'
      ? 'The range scan is unavailable. The controller requests a stop.'
      : 'An object is ' +
          n(o.evidence.range / 10, 2) +
          ' m ahead, inside the ' +
          n(o.evidence.stopRange / 10, 2) +
          ' m stop limit. The controller cuts power and applies the brakes.';
  if (f.staged)
    return f.depotHold || f.dispatchHeld
      ? 'Dispatch is on hold. The truck stays parked in its workshop slot.'
      : 'The truck waits for its departure slot and a clear exit. The brakes keep it still.';
  if (f.yieldTo)
    return (
      f.yieldTo +
      ' has priority at the station. The controller holds this truck until the exit clears.'
    );
  if (o.noRoute)
    return 'No open route reaches the destination. The truck waits for a road to reopen.';
  if (t.mode === 'steering')
    return (
      'The next point is ' +
      n(Math.abs(c.error), 1) +
      '° to the ' +
      (c.error > 0 ? 'right' : 'left') +
      ' of the current heading. The servo moves the rack to turn the front wheels.'
    );
  if (c.brake)
    return o.speed
      ? 'The truck is above its ' + speed(c.target, 1) + ' target. Brake pressure slows the wheels.'
      : 'The speed target is zero. The brakes hold the truck in place.';
  return c.throttle
    ? 'The speed is below the ' +
        speed(c.target, 1) +
        ' target. Two traction motors drive the rear wheels.'
    : 'Speed matches the target. The wheel encoder reports the speed for the next decision.';
}

export function cutawayReadings(f, trace) {
  const c = f.control,
    v = c.actuation,
    p = f.after,
    t = trace,
    r = t.rows,
    h = f.mechanism.hoist;
  const steering = t.mode === 'steering',
    lift = t.mode === 'hoist';
  const short = (x) => String(x).split(' · ')[0];
  const sensor = t.sample.split(' · ');
  const input = sensor[0],
    raw = sensor.slice(1).join(' · ');
  const actuator = lift
    ? 'Lift cylinders'
    : steering
      ? 'Steering rack'
      : c.brake
        ? 'Disc brakes'
        : 'Traction motors';
  const reaction = lift
    ? n(p.bed * 48, 2) + '° bed angle'
    : steering
      ? n(v.servo.rack * 1000, 1) + ' mm'
      : c.brake
        ? n(v.brakeBar, 1) + ' bar'
        : n(v.motorNm, 1) + ' N·m each';
  const cmd = lift
    ? n(h.rpm, 0) + ' rpm pump'
    : steering
      ? deg(c.steer * D, 2)
      : c.brake
        ? 'Brake ' + n(c.brake, 1) + '%'
        : 'Drive ' + n(c.throttle, 1) + '%';
  const measured = short(r[6].output.value);
  const tags = [
    [input, raw],
    ['Control unit', cmd],
    [actuator, reaction],
    [r[6].output.label, measured],
  ];
  const vals = [
    raw,
    short(r[1].output.value),
    short(r[2].output.value),
    steering
      ? r[3].output.value.split(' · ').at(-1)
      : t.mode === 'dock'
        ? r[3].output.value
        : short(r[3].output.value),
    cmd,
    reaction,
    measured,
  ];

  return { tags, vals, reason: explain(f, t) };
}
