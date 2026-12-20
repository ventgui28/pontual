/** "When should I leave?" Everything here is an estimate and is presented as one. */

import type { Arrival } from '../api/types';

type Times = Pick<Arrival, 'scheduled_arrival' | 'estimated_arrival'>;

const WALK_M_PER_MIN = 75;
/** Streets are longer than the straight line between two points. */
const DETOUR = 1.3;

export function walkMinutes(metres: number): number {
  return Math.max(1, Math.ceil((metres * DETOUR) / WALK_M_PER_MIN));
}

export interface Advice<T> {
  arrival: T;
  /** Minutes until the bus. */
  wait: number;
  /** Minutes until it is time to go. */
  leaveIn: number;
  estimated: boolean;
  /** Earlier buses that can no longer be caught. */
  missed: number;
}

/** The first bus, in the order given, that leaves time to walk there with the margin. */
export function leaveAdvice<T extends Times>(
  arrivals: T[],
  now: string,
  walk: number,
  margin: number,
): Advice<T> | null {
  for (const [missed, arrival] of arrivals.entries()) {
    const when = arrival.estimated_arrival ?? arrival.scheduled_arrival;
    const wait = Math.floor((Date.parse(when) - Date.parse(now)) / 60_000);
    const leaveIn = wait - walk - margin;
    if (leaveIn >= 0) {
      return { arrival, wait, leaveIn, estimated: arrival.estimated_arrival !== null, missed };
    }
  }
  return null;
}

/** Positive is late. Null when the operator gives no estimate. */
export function delayMinutes({ scheduled_arrival, estimated_arrival }: Times): number | null {
  return estimated_arrival === null
    ? null
    : Math.round((Date.parse(estimated_arrival) - Date.parse(scheduled_arrival)) / 60_000);
}

/** From this many minutes late, another bus is worth suggesting. */
export const VERY_LATE_MIN = 10;

type Going = Times & Pick<Arrival, 'trip_id' | 'headsign'>;

/**
 * For the first very late bus, another one to the same destination that is expected sooner.
 * This is not a journey planner: it only looks at this stop.
 */
export function alternative<T extends Going>(arrivals: T[]): { late: T; other: T } | null {
  const when = (a: T) => Date.parse(a.estimated_arrival ?? a.scheduled_arrival);
  const late = arrivals.find((a) => (delayMinutes(a) ?? 0) >= VERY_LATE_MIN);
  if (!late || late.headsign === null) {
    return null;
  }
  const other = arrivals.find(
    (a) => a.trip_id !== late.trip_id && a.headsign === late.headsign && when(a) < when(late),
  );
  return other ? { late, other } : null;
}
