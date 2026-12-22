// Least-squares fit to the most recent 8 s of observations following onset.
// No injected slope or simulated time-to-failure enters the calculation.
export function forecast(a, f) {
  const data = a.history.filter(
    (h) => h.time >= Math.max(f.start, a.now - 8) && Number.isFinite(h.values[f.key]),
  );
  if (!f.rate || data.length < 10) return null;
  const t0 = data[0].time;
  let sx = 0,
    sy = 0,
    sxy = 0,
    sxx = 0;
  for (const h of data) {
    const x = h.time - t0,
      y = h.values[f.key];
    sx += x;
    sy += y;
    sxy += x * y;
    sxx += x * x;
  }
  const n = data.length,
    slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
  const last = data[n - 1].values[f.key];
  const eta = (f.threshold - last) / slope;
  return { slope, eta: f.level === 2 ? 0 : eta > 0 && eta < 600 ? eta : null, last };
}
