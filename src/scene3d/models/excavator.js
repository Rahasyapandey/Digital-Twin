import {
  place,
  cuboid,
  tire,
  iron,
  rod,
  carbon,
  paint,
  black,
  steel,
  glass,
  trim,
  add,
  blend,
  chunk,
  identity,
  rd,
} from '../geometry.js';
import { smooth, clamp, mix, PI, tau, atan2 } from '../../shared/math.js';

export function excavator(truck) {
  const t = truck,
    base = place(898, 661, 0);
  for (const s of [-1, 1]) {
    cuboid(base, 0, s * 14, 5.5, 47, 9, 10, tire);
    for (let i = 0; i < 18; i++) cuboid(base, -22 + i * 2.6, s * 14, 6, 1.6, 9.4, 10.1, iron);
    for (let i = -2; i <= 2; i++)
      rod(base, [i * 9, s * 18, 5.5], [i * 9, s * 19, 5.5], 4, carbon, 10);
  }
  rod(base, [0, 0, 5], [0, 0, 14], 15, iron, 15);
  // The controller allows two three-second bucket cycles.
  const k = t.state === 'loading' ? (t.wait - 1) % 3 : 0;
  const reach = smooth(clamp((k - 0.19) / 1.1)) - smooth(clamp((k - 1.91) / 1.06));
  const lift = smooth(clamp(k / 0.6)) - smooth(clamp((k - 2.52) / 0.48));
  const theta = mix(PI + 0.09, tau + atan2(-87, 49), reach);
  const arm = place(898, 661, 13, theta);
  cuboid(arm, -4, 0, 4, 39, 32, 9, paint);
  cuboid(arm, -13, 0, 11, 21, 30, 8, paint);
  cuboid(arm, -13, 0, 15, 14, 17, 0.7, black);
  for (let i = -3; i <= 3; i++) cuboid(arm, -13, 2.2 * i, 15.6, 13, 1, 0.6, steel);
  cuboid(arm, -23, 0, 10, 2, 28, 4, carbon);
  cuboid(arm, 9, -9, 12, 13, 12, 15, glass);
  cuboid(arm, 9, -9, 20, 15, 14, 1.5, trim);
  for (const x of [3, 15]) for (const y of [-15, -3]) cuboid(arm, x, y, 13, 1, 1, 14, carbon);
  const root = [9, 3, 11],
    bend = [35, 2, 32 + lift * 10],
    elbow = [57 + 7 * reach, 0, 36 + lift * 13],
    end = [73 + 27 * reach, 0, 13 + lift * 19];
  for (const [a, b, r] of [
    [root, bend, 6],
    [bend, elbow, 5.7],
    [elbow, end, 4.7],
  ]) {
    rod(arm, a, b, r, paint, 6, 0, r * 0.72);
    rod(arm, add(b, [0, -r, 0]), add(b, [0, r, 0]), r * 0.63, iron, 10);
  }
  const piston = [19, 2, 6],
    link = add(bend, [4, 0, -4]);
  rod(arm, piston, link, 1.45, steel);
  rod(arm, piston, blend(piston, link, 0.58), 2.5, paint);
  rod(arm, add(bend, [0, 0, 6]), add(elbow, [3, 0, 4]), 1.3, steel);
  const shovel = place(
    ...end,
    0,
    mix(-0.15, -1.0, smooth(clamp((k - 1.2) / 0.34)) - smooth(clamp((k - 1.95) / 0.36))),
    arm,
  );
  cuboid(shovel, 0, 0, -3, 9, 14, 5, iron);
  cuboid(shovel, 3, 0, -5, 11, 14, 2, carbon);
  for (let i = -2; i <= 2; i++) cuboid(shovel, 9, 3 * i, -5.3, 5, 1.4, 1.4, steel);
  if (lift && k < 1.5) chunk(shovel, 3, 0, -2, 6, 5, black);
  if (t.state === 'loading' && k > 1.35 && k < 1.92) {
    for (let i = 0; i < 24; i++)
      chunk(identity, 944 + rd() * 10, 568 + rd() * 12, 26 + rd() * 12, 1.2, 1.5, carbon, 4);
  }
}
