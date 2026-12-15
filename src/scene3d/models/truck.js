import {
  place,
  cuboid,
  carbon,
  paint,
  iron,
  rod,
  tire,
  rubber,
  coral,
  trim,
  rail,
  black,
  steel,
  glass,
  teal,
  identity,
  blend,
  rd,
  chunk,
  mul,
} from '../geometry.js';
import { tau, cos, sin, toRad, abs } from '../../shared/math.js';

export function haulTruck(truck) {
  const t = truck,
    p = t.pose,
    f = place(p.x, p.y, 0, p.a);
  const part = (...args) => cuboid(f, ...args);
  part(0, 0, 9, 57, 22, 6, carbon);
  part(12, 0, 13, 34, 30, 4, paint);
  part(29, 0, 9, 5, 31, 6, iron);
  part(-28, 0, 9, 3, 26, 5, iron);
  for (const side of [-1, 1]) {
    for (const x of [-21, -7, 19]) {
      const hub = place(x, side * 13, 6.9, 0, (t.odo || 0) / 6.9, f);
      rod(hub, [0, -3.3, 0], [0, 3.3, 0], 6.8, tire, 15);
      rod(hub, [0, side * 3, 0], [0, side * 3.7, 0], 4.5, iron, 14);
      rod(hub, [0, side * 3.65, 0], [0, side * 4, 0], 3.1, paint, 12);
      rod(hub, [0, side * 3.95, 0], [0, side * 4.3, 0], 1.4, carbon);
      for (let i = 0; i < 14; i++) {
        const a = (i * tau) / 14;
        cuboid(place(6.6 * cos(a), 0, 6.6 * sin(a), 0, a, hub), 0, 0, 0, 0.76, 6.85, 1.55, rubber);
      }
    }
    part(26, side * 12, 16, 5, 5, 4, carbon);
    part(28.65, side * 12, 16, 0.8, 4.5, 2.3, [1, 0.97, 0.79], 4);
    part(-29.6, side * 10, 10, 0.8, 3, 2, coral, 4);
    part(13, side * 15, 15, 29, 1.4, 2, trim);
    for (const x of [2, 13, 26]) rail(f, [x, side * 15, 15], [x, side * 15, 21], 0.44);
    rail(f, [2, side * 15, 21], [27, side * 15, 21], 0.43);
  }
  part(22, 0, 18, 12, 17, 7, paint);
  part(28, 0, 18, 1, 16, 6, black);
  for (let i = 0; i < 5; i++) part(28.6, 0, 16 + i, 1, 15, 0.35, steel);
  part(10, -4.5, 17, 14, 16, 5, paint);
  part(10, -4.5, 23.5, 13, 15, 9, glass);
  part(10, -4.5, 28.7, 15, 17, 1.5, trim);
  for (const x of [3.6, 16.4]) for (const y of [-11.8, 2.8]) part(x, y, 23, 1.2, 1.2, 9, carbon);
  for (const y of [-12.1, 3.1]) part(10, y, 23, 0.8, 0.65, 9, carbon);
  part(10, 9, 19, 13, 9, 8, paint);
  for (let i = 0; i < 5; i++) part(5 + i * 2, 9, 23.1, 1, 7, 0.25, carbon);
  rod(f, [12, 11, 20], [12, 11, 31], 1.4, iron);
  rod(f, [10, -4, 29], [10, -4, 31], 2.2, carbon);
  rod(f, [10, -4, 31], [10, -4, 31.7], 2, teal, 10, 4);
  part(0, 0, 19, 2, 29, 11, iron);
  // The bed pivots about the rear hinge as the controller raises it.
  const tip = place(-30, 0, 14, 0, t.bed * toRad(48), f);
  cuboid(tip, 15, 0, 0, 31, 30, 2, paint);
  cuboid(tip, 15, 0, 1, 29, 28, 1, iron);
  cuboid(tip, 30, 0, 7, 2, 30, 14, trim);
  cuboid(tip, 33, 0, 14, 8, 31, 1, trim);
  for (let s of [-1, 1]) {
    cuboid(tip, 15, 14.5 * s, 6, 31, 1.4, 12, paint);
    cuboid(tip, 15, 14.5 * s, 12, 32, 2.1, 1.3, trim);
    for (let i = 0; i < 5; i++) cuboid(tip, 2 + i * 6, 15.3 * s, 6, 1.2, 1, 11, trim);
    const anchor = f([-8, 8 * s, 10]),
      end = tip([22, 8 * s, -1]);
    rod(identity, anchor, end, 1.2, steel);
    rod(identity, anchor, blend(anchor, end, 0.55), 1.7, paint);
  }
  if (t.cargo > 0) {
    cuboid(tip, 15, 0, 1 + 4.5 * t.cargo, 28, 27, 9 * t.cargo, black);
    for (let i = 0; i < 56; i++) {
      let u = 3 + rd() * 23,
        v = rd() * 22 - 11;
      chunk(
        tip,
        u,
        v,
        1 + 7 * t.cargo,
        3 + rd() * 2.6,
        (6 - abs(v) * 0.25 + rd() * 4) * t.cargo,
        mul(carbon, 0.72 + 0.8 * rd()),
        5,
      );
    }
  }
  if (t.delivered > 0) {
    for (let j = 0; j < 32 * t.delivered; j++)
      chunk(identity, 380 + rd() * 46, 157 + 33 * rd(), 11, 4 + rd() * 3, rd() * 6 + 1, carbon, 5);
  }
  if (t.state === 'tip' && t.wait > 1.3 && t.wait < 3.1) {
    for (let j = 0; j < 30; j++) {
      const q = (t.t * 1.5 + rd()) % 1;
      chunk(identity, 367 + q * 19, 164 + rd() * 19, 16 + q * 11 - q * q * 15, 1.8, 2.5, carbon, 4);
    }
  }
}
