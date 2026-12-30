import { feedPlant } from './shift-cycle.js';
// In-session operator records. The material balance is in tonnes, all clocks in simulated seconds.
export function setupOperator(f) {
  f.dumped = 0;
  f.notices = [];
  f.sequence = 0;
  for (const a of f.assets)
    a.shift = {
      reverse: 0,
      braking: 0,
      idle: 0,
      deliveries: 0,
      reviews: 0,
      frames: 0,
      received: 0,
      loading: 0,
      active: 0,
    };
}
function emit(f, a, r, message, type = 'info') {
  const event = {
    state: r.state,
    check: r.ok,
    reason: r.control.reason,
    brake: r.control.brake,
    reference: r.control.dock?.referenceGap,
    shaft: r.control.actuation.motorNm,
    stroke: r.mechanism.hoist.stroke,
    rpm: r.mechanism.hoist.rpm,
    flow: r.mechanism.hoist.flow,
    id: ++f.sequence,
    time: r.time,
    tick: r.tick,
    truck: r.truck,
    type,
    message,
    gear: r.control.gear,
    speed: r.after.speed * 0.36,
    bed: r.after.bed * 48,
    payload: r.after.cargo * r.mechanism.capacity,
    ack: false,
  };
  f.notices.unshift(event);
  if (f.notices.length > 2000) f.notices.pop();
}
export function recordStep(f, a, r, old) {
  const z = a.shift,
    c = r.control,
    t = a.run.truck,
    dt = c.dt;
  z.frames++;
  if (!r.ok) {
    z.reviews++;
    if (a.frames.at(-2)?.ok !== false) emit(f, a, r, 'Frame validation needs review', 'warn');
  }
  if (!r.after.speed) z.idle += dt;
  else z.active += dt;
  if (r.state === 'loading') z.loading += dt;
  if (c.gear === 'R') z.reverse += r.travel;
  if (c.brake && c.obs.speed > 0) z.braking += dt;
  const transfer = c.dock
    ? 0
    : r.mechanism.hoist.permit
      ? Math.max(0, r.cargoBefore - r.after.cargo) * r.mechanism.capacity
      : 0;
  const plant = r.target === 'plant';
  if (plant) feedPlant(f, a, transfer);
  f.dumped += transfer;
  z.received += transfer;
  if (!t.ringNotified && t.route[0]?.from === 'load' && t.s > 1950) {
    t.ringNotified = true;
    emit(f, a, r, 'Loaded truck entered pit ring');
  }
  if (r.bedBefore < 0.5 - 1e-8 && r.after.bed >= 0.5 - 1e-8 && r.mechanism.hoist.flow > 0)
    emit(f, a, r, 'Half lift · hydraulic feedback', 'ok');
  if (transfer > 0 && r.cargoBefore === 1)
    emit(f, a, r, plant ? 'Feed entering wash plant hopper' : 'Ore flowing into bay');
  if (a.departed === f.time) emit(f, a, r, 'Workshop dispatch released');
  if (old !== r.state || z.frames === 1) {
    const labels = {
      dumpBay: plant ? 'Wash plant reserved' : 'Dumping bay reserved',
      select: 'Stopped · selecting reverse',
      reverse: plant ? 'Reversing to wash plant hopper' : 'Reversing to dumping bay',
      dumpHold: 'Hold · ' + c.reason,
      docked: 'Dock verified · hoist available',
      tip: 'Lift sequence started',
      lower: 'Ore received · lowering bed',
      complete: 'Truck returned to workshop',
      offDuty: 'Off shift · parked at workshop',
      ready: 'Truck aligned beside drill pad',
      loading: 'Bucket loading started',
      held: 'Operator hold',
      blocked: 'Road blocked',
      replan: 'Route updated',
    };
    if (r.state === 'lower') z.deliveries++;
    if (labels[r.state])
      emit(
        f,
        a,
        r,
        labels[r.state],
        ['blocked', 'dumpHold'].includes(r.state)
          ? 'warn'
          : ['lower', 'complete', 'docked'].includes(r.state)
            ? 'ok'
            : 'info',
      );

    if (old === 'loading' && r.state === 'drive')
      emit(
        f,
        a,
        r,
        t.target === 'plant' ? 'Loaded · heading to wash plant' : 'Loaded · heading to dumping bay',
      );
  }
  if (c.action === 'Brake' && c.obs.obstacle && a.frames.at(-2)?.control.action !== 'Brake')
    emit(f, a, r, 'Obstacle detected · brake applied', 'warn');
}
export function shiftCsv(f) {
  const header =
    'as_of_s,truck,cycles,bay_deliveries,received_t,distance_m,reverse_m,moving_s,stopped_s,braking_s,loading_s,frame_checks,review_frames,fleet_dumped_t,plant_feed_t,bay_t,plant_clean_fleet_t,plant_reject_fleet_t,plant_stock_fleet_t';
  return [
    header,
    ...f.assets.map((a) => {
      const z = a.shift;
      return [
        f.time,
        a.p.id,
        a.trips,
        z.deliveries,
        z.received,
        a.distance,
        z.reverse,
        z.active,
        z.idle,
        z.braking,
        z.loading,
        z.frames,
        z.reviews,
        f.dumped,
        a.atPlant,
        z.received - a.atPlant,
        f.plant.clean,
        f.plant.reject,
        f.plant.stock,
      ]
        .map((v) => (typeof v === 'number' ? +v.toFixed(6) : v))
        .join(',');
    }),
  ].join('\n');
}
