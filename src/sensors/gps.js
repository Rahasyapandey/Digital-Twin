// Fixed, illustrative geographic reference for the virtual mine only.
// Local x points east, local y points south, in decimetres.
const origin = { lat: 23.8, lon: 86.4 };
const dmPerLat = 1113200;
const dmPerLon = dmPerLat * Math.cos((origin.lat * Math.PI) / 180);

export function gpsFix(pose) {
  return { lat: origin.lat - pose.y / dmPerLat, lon: origin.lon + pose.x / dmPerLon };
}
export function toLocal(fix) {
  return { x: (fix.lon - origin.lon) * dmPerLon, y: (origin.lat - fix.lat) * dmPerLat };
}
