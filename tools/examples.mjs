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

// A genuine left-to-right transition on the existing road, without a steering override.
import { profiles } from '../src/engine/catalog.js';
import { startLab } from '../src/engine/lab.js';
const bend = startLab(() => true, profiles[0], 'bend');
for (let i = 1; i < 500; i++) advance(bend);
writeFileSync('examples/steering-frames.csv', frameCsv(bend.assets[0].frames) + '\n');
import { shiftCsv } from '../src/engine/operator.js';
const dumpBay = startLab(() => true, profiles[0], 'dumpBay'),
  sequence = [];
for (let i = 0; i < 820; i++) {
  const r = dumpBay.assets[0].frames.at(-1);
  if (!r.ok) throw Error('Unexpected validation failure at dumping frame ' + r.tick);
  sequence.push(r);
  if (i < 819) advance(dumpBay);
}
writeFileSync('examples/dump-cycle.csv', frameCsv(sequence) + '\n');
writeFileSync('examples/dump-shift.csv', shiftCsv(dumpBay) + '\n');

// Match the seven displayed handoffs with the braking tick in junction-frames.
import { signalPath } from '../src/ui/signal.js';
const selected = frames.findIndex((r) => r.control.action === 'Brake');
const trace = signalPath(frames[selected], frames[selected + 1]);
const rows = [
  [
    'truck',
    'frame',
    'scan',
    'module',
    'input',
    'output',
    'recipient',
    'explanation',
    'calculation',
  ],
  ...trace.rows.map((row) => [
    frames[selected].truck,
    frames[selected].tick,
    frames[selected].scanTick,
    row.name,
    row.input.value,
    row.output.value,
    row.recipient,
    row.why,
    row.math,
  ]),
];
writeFileSync(
  'examples/braking-trace.csv',
  rows
    .map((line) => line.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','))
    .join('\n') + '\n',
);

// A wash run shares the same dry-tonnage transfer and waiting queue as the fleet.
const washing = startLab(() => true, profiles[1], 'plant');
const balance = ['time_s,truck,feed_t,waiting_t,clean_t,rejects_t,rate_t_s'];
for (let i = 0; i < 60 * 60; i++) {
  advance(washing);
  if (washing.ticks % 60 === 0) {
    const { feed, stock, clean, reject, rate } = washing.plant;
    if (Math.abs(feed - stock - clean - reject) > 1e-5) throw Error('Unbalanced plant mass');
    balance.push(
      [
        washing.time,
        profiles[1].id,
        ...[feed, stock, clean, reject, rate].map((v) => v.toFixed(5)),
      ].join(','),
    );
  }
}
writeFileSync('examples/wash-balance.csv', balance.join('\n') + '\n');
