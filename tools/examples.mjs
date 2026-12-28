import { newFleet, advance, rock, csv } from '../src/engine/fleet.js';
import { frameCsv } from '../src/engine/frames.js';
import { writeFileSync } from 'node:fs';
// Wall-free fixtures isolate the effect of the rock on the South haul road.
const f = newFleet(() => true, true);
rock(f);
for (let i = 0; i < 520; i++) advance(f);
const frames = f.assets[0].frames;
writeFileSync('examples/junction-frames.csv', frameCsv(frames) + '\n');
for (const command of ['Brake', 'Stop', 'Reroute']) {
  const r = frames.find((r) => (command === 'Reroute' ? r.rerouted : r.control.action === command));
  console.log(
    command,
    r.tick,
    r.control.obs.range / 10,
    r.control.obs.speed * 0.36,
    r.after.speed * 0.36,
    r.travel,
  );
}
const g = newFleet(() => true);
rock(g);
for (let i = 0; i < 40 * 60; i++) advance(g);
writeFileSync(
  'examples/ht03-control.csv',
  csv(g)
    .split('\n')
    .filter((l, i) => !i || l.split(',')[1] === 'HT-03')
    .join('\n') + '\n',
);
