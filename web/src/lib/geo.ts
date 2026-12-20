import type { Line, LineDetail, Vehicle } from '../api/types';

export const DEFAULT_COLOR = '#1f4e79';

export interface VehiclePoint {
  id: string;
  lon: number;
  lat: number;
  bearing: number | null;
  color: string;
  line?: string;
}

export interface Path {
  coordinates: [number, number][];
  color: string;
}

export interface StopPoint {
  id: string;
  name: string;
  lon: number;
  lat: number;
}

export function vehiclePoints(vehicles: Vehicle[], lines: Line[]): VehiclePoint[] {
  const colors = new Map(lines.map((line) => [line.id, line.color]));
  return vehicles.map((vehicle) => ({
    id: vehicle.vehicle_id,
    lon: vehicle.lon,
    lat: vehicle.lat,
    bearing: vehicle.bearing,
    color: colors.get(vehicle.line_id ?? '') ?? DEFAULT_COLOR,
    ...(vehicle.line_id !== null && { line: vehicle.line_id }),
  }));
}

export function paths(line: LineDetail | undefined): Path[] {
  return (line?.patterns ?? []).map((pattern) => ({
    coordinates: pattern.shape.coordinates,
    color: line?.color ?? DEFAULT_COLOR,
  }));
}

export function stopPoints(line: LineDetail | undefined): StopPoint[] {
  const found = new Map<string, StopPoint>();
  for (const pattern of line?.patterns ?? []) {
    for (const stop of pattern.stops) {
      found.set(stop.id, { id: stop.id, name: stop.name, lon: stop.lon, lat: stop.lat });
    }
  }
  return [...found.values()];
}

/** [west, south, east, north] of the points, or null without any. */
export function bounds(points: [number, number][]): [number, number, number, number] | null {
  const [first, ...rest] = points;
  if (!first) {
    return null;
  }
  let [west, south] = first;
  let [east, north] = first;
  for (const [lon, lat] of rest) {
    west = Math.min(west, lon);
    south = Math.min(south, lat);
    east = Math.max(east, lon);
    north = Math.max(north, lat);
  }
  return [west, south, east, north];
}

/** Positions part of the way (0 to 1) from where each vehicle was to where it is now. */
export function between(
  before: Map<string, [number, number]>,
  vehicles: VehiclePoint[],
  part: number,
): VehiclePoint[] {
  return vehicles.map((vehicle) => {
    const from = before.get(vehicle.id);
    return from
      ? {
          ...vehicle,
          lon: from[0] + (vehicle.lon - from[0]) * part,
          lat: from[1] + (vehicle.lat - from[1]) * part,
        }
      : vehicle;
  });
}
