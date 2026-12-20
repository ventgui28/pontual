/** Responses of /api/v1 (see backend/src/pontual/api/schemas.py). */

export interface Line {
  id: string;
  short_name: string;
  long_name: string;
  color: string | null;
  text_color: string | null;
}

export interface Stop {
  id: string;
  name: string;
  lat: number;
  lon: number;
  municipality: string | null;
}

export interface PatternStop extends Stop {
  sequence: number;
  dist_traveled_m: number | null;
}

export interface Pattern {
  id: string;
  direction: number | null;
  headsign: string | null;
  shape: { type: 'LineString'; coordinates: [number, number][] };
  stops: PatternStop[];
}

export interface LineDetail extends Line {
  patterns: Pattern[];
}

export interface StopDetail extends Stop {
  lines: Line[];
}

export interface Status {
  data_age_s: number | null;
  active_vehicles: number;
}

export interface Arrival {
  trip_id: string;
  pattern_id: string;
  line_id: string;
  headsign: string | null;
  scheduled_arrival: string;
}

export interface Arrivals {
  generated_at: string;
  stop_id: string;
  arrivals: Arrival[];
}

export interface Vehicle {
  vehicle_id: string;
  line_id: string | null;
  trip_id: string | null;
  pattern_id: string | null;
  headsign: string | null;
  lat: number;
  lon: number;
  bearing: number | null;
  speed_kmh: number | null;
  occupancy: string | null;
  observed_at: string;
}

export interface Vehicles {
  generated_at: string;
  data_age_s: number | null;
  vehicles: Vehicle[];
}
