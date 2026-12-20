import { useQuery } from '@tanstack/react-query';

import { getJson } from '../api/client';
import type {
  Alerts,
  Arrivals,
  Line,
  LineDetail,
  Stop,
  Stats,
  Status,
  StopDetail,
  Vehicles,
} from '../api/types';

export const VEHICLES_EVERY_MS = 10_000;
const ARRIVALS_EVERY_MS = 30_000;
const STATIC_STALE_MS = 3_600_000;

export function useStatus() {
  return useQuery({
    queryKey: ['status'],
    queryFn: ({ signal }) => getJson<Status>('/status', signal),
    refetchInterval: ARRIVALS_EVERY_MS,
  });
}

export function useLines() {
  return useQuery({
    queryKey: ['lines'],
    queryFn: ({ signal }) => getJson<Line[]>('/lines', signal),
    staleTime: STATIC_STALE_MS,
  });
}

export function useLine(lineId: string | null) {
  return useQuery({
    queryKey: ['line', lineId],
    queryFn: ({ signal }) =>
      getJson<LineDetail>(`/lines/${encodeURIComponent(lineId ?? '')}`, signal),
    enabled: lineId !== null,
    staleTime: STATIC_STALE_MS,
  });
}

/** Shown before any search: stops at stations, the busy ones. */
export const HUBS = '(Estação';

export function useStopList(q: string) {
  const path = `q=${encodeURIComponent(q.length >= 2 ? q : HUBS)}`;
  return useQuery({
    queryKey: ['stop-list', path],
    queryFn: ({ signal }) => getJson<Stop[]>(`/stops?${path}&limit=100`, signal),
    staleTime: STATIC_STALE_MS,
  });
}

export function useStop(stopId: string) {
  return useQuery({
    queryKey: ['stop', stopId],
    enabled: stopId !== '',
    queryFn: ({ signal }) => getJson<StopDetail>(`/stops/${encodeURIComponent(stopId)}`, signal),
    staleTime: STATIC_STALE_MS,
  });
}

/** Stops inside "minLon,minLat,maxLon,maxLat"; nothing is asked while there is no box. */
export function useStopsIn(bbox: string | null) {
  return useQuery({
    queryKey: ['stops-in', bbox],
    queryFn: ({ signal }) => getJson<Stop[]>(`/stops?bbox=${bbox ?? ''}&limit=100`, signal),
    enabled: bbox !== null,
    staleTime: STATIC_STALE_MS,
  });
}

export function useStopSearch(q: string) {
  return useQuery({
    queryKey: ['stops', q],
    queryFn: ({ signal }) => getJson<Stop[]>(`/stops?q=${encodeURIComponent(q)}`, signal),
    enabled: q.length >= 2,
    staleTime: STATIC_STALE_MS,
  });
}

export function useArrivals(stopId: string) {
  return useQuery({
    queryKey: ['arrivals', stopId],
    enabled: stopId !== '',
    queryFn: ({ signal }) =>
      getJson<Arrivals>(`/stops/${encodeURIComponent(stopId)}/arrivals`, signal),
    refetchInterval: ARRIVALS_EVERY_MS,
  });
}

export function useVehicles(lineId: string | null) {
  return useQuery({
    queryKey: ['vehicles', lineId],
    queryFn: ({ signal }) =>
      getJson<Vehicles>(
        lineId === null ? '/vehicles' : `/vehicles?line_id=${encodeURIComponent(lineId)}`,
        signal,
      ),
    refetchInterval: VEHICLES_EVERY_MS,
  });
}

/** Service alerts that mention any of the lines or stops; nothing is asked without any. */
export function useAlerts(lineIds: string[], stopIds: string[]) {
  const query = [
    ...lineIds.map((id) => `line_id=${encodeURIComponent(id)}`),
    ...stopIds.map((id) => `stop_id=${encodeURIComponent(id)}`),
  ]
    .sort()
    .slice(0, 50)
    .join('&');
  return useQuery({
    queryKey: ['alerts', query],
    queryFn: ({ signal }) => getJson<Alerts>(`/alerts?${query}`, signal),
    enabled: query !== '',
    refetchInterval: 120_000,
  });
}

export function useStats(path: string) {
  return useQuery({
    queryKey: ['stats', path],
    queryFn: ({ signal }) => getJson<Stats>(path, signal),
    staleTime: 600_000,
  });
}
