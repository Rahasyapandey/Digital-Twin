import { profiles, channels } from '../src/engine/catalog.js';
import { writeFile, mkdir } from 'node:fs/promises';
const fields = [
  ['time_s', 'Simulation time', 's'],
  ['truck_id', 'Vehicle identifier', ''],
  ['state', 'Current activity', ''],
  ['target', 'Assigned destination', ''],
  ['fault_types', 'Injected fault types in activation order', ''],
  ['fault_channels', 'Corresponding channel IDs in activation order', ''],
  ['fault_level', 'Response level 0 normal or observing / 1 limit / 2 hold', ''],
  ['health_pct', 'Synthetic condition index', '%'],
  ['speed_cap_kmh', 'Cap imposed by asset health before traffic and route limits', 'km/h'],
  ['delivered_t', 'Cumulative delivered mass after tipping', 't'],
];
const rows = [
  ['column', 'group', 'name', 'unit', 'applies_to'],
  ...fields.map(([id, label, unit]) => [id, 'Context', label, unit, 'All']),
];
const all = profiles.flatMap((p) => channels(p));
for (const id of new Set(all.map((c) => c.id))) {
  const c = all.find((x) => x.id === id);
  rows.push([
    c.id,
    c.group,
    c.name,
    c.unit,
    channels(profiles[0]).some((x) => x.id === c.id) ? 'All' : 'HT-02',
  ]);
}
await mkdir('docs', { recursive: true });
await writeFile('docs/telemetry-dictionary.csv', rows.map((row) => row.join(',')).join('\n') + '\n');
