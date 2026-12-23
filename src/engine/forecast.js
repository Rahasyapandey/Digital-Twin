// Simple trend display for component readings, separate from drive control.
export function forecast(asset, key) {
  const rows = asset.history.slice(-41);
  const samples = rows.map((r) => r.values[key]);
  const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
  const mid = rows.reduce((s, r) => s + r.time, 0) / rows.length;
  let xy = 0,
    xx = 0;
  for (const r of rows) {
    xy += (r.time - mid) * (r.values[key] - avg);
    xx += (r.time - mid) ** 2;
  }
  return {
    min: Math.min(...samples),
    max: Math.max(...samples),
    next: avg + (xx ? xy / xx : 0) * (rows.at(-1).time + 5 - mid),
  };
}
