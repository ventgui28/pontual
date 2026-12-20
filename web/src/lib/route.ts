import type { Line, Pattern, PatternStop, Vehicle } from '../api/types';

/** Where the vehicle comes from and goes to, as far as the line name and headsign tell. */
export function direction(line: Line | undefined, headsign: string | null): [string, string] {
  const ends = line?.long_name.split(' - ') ?? [];
  const first = ends[0] ?? '';
  const last = ends.at(-1) ?? '';
  if (headsign === null) {
    return [first, ends.length > 1 ? last : '—'];
  }
  const from = headsign === first ? last : first;
  return [from === headsign ? '' : from, headsign];
}

/** The stop after the one closest to the vehicle: an approximation from positions alone. */
export function nextStop(pattern: Pattern | undefined, vehicle: Vehicle): PatternStop | undefined {
  const stops = pattern?.stops ?? [];
  let nearest = -1;
  let best = Infinity;
  stops.forEach((stop, index) => {
    const distance = (stop.lat - vehicle.lat) ** 2 + (stop.lon - vehicle.lon) ** 2;
    if (distance < best) {
      best = distance;
      nearest = index;
    }
  });
  return stops[nearest + 1] ?? stops[nearest];
}

/** The vehicle on a known path that is closest to the centre of the default view. */
export function central(vehicles: Vehicle[]): Vehicle | undefined {
  const distance = (v: Vehicle) => (v.lat - 38.76) ** 2 + (v.lon + 9.15) ** 2;
  const known = vehicles.filter((v) => v.pattern_id !== null);
  return [...(known.length > 0 ? known : vehicles)].sort((a, b) => distance(a) - distance(b))[0];
}

/** Metres along a [longitude, latitude] path. */
export function length(path: [number, number][]): number {
  const rad = Math.PI / 180;
  return path.slice(1).reduce((total, [lon, lat], i) => {
    const [previousLon, previousLat] = path[i] ?? [lon, lat];
    const x = (lon - previousLon) * rad * Math.cos(((lat + previousLat) / 2) * rad);
    const y = (lat - previousLat) * rad;
    return total + Math.hypot(x, y) * 6_371_000;
  }, 0);
}
