import { profiles, channels } from '../src/engine/catalog.js';
import { writeFile, mkdir } from 'node:fs/promises';
const fields = [
  ['time_s', 'Simulation time', 's'],
  ['truck_id', 'Vehicle identifier', ''],
  ['state', 'Current activity', ''],
  ['target', 'Current route destination', ''],
  ['assignment', 'Operator request active or queued', ''],
  ['command', 'Longitudinal or steering action', ''],
  ['turn', 'Steering direction', ''],
  ['reason', 'Decision explanation', ''],
  ['leader', 'Lead vehicle on the route when present', ''],
  ['completed_cycles', 'Completed unloads followed by workshop returns', ''],
  ['workshop_queue', 'Truck staged for dispatch', ''],
  ['service_zone', 'Reserved area approached by this truck', ''],
  ['yielding_to', 'Service area owner with priority', ''],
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
    channels(profiles[0]).some((x) => x.id === c.id) ? 'All' : 'HT-02 / HT-05',
  ]);
}
await mkdir('docs', { recursive: true });
await writeFile(
  'docs/telemetry-dictionary.csv',
  rows.map((row) => row.join(',')).join('\n') + '\n',
);
