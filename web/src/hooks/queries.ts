import { useQuery } from '@tanstack/react-query';

import { getJson } from '../api/client';
import type { Arrivals, Line, LineDetail, Stop, StopDetail, Vehicles } from '../api/types';

export const VEHICLES_EVERY_MS = 10_000;
const ARRIVALS_EVERY_MS = 30_000;
const STATIC_STALE_MS = 3_600_000;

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

export function useStop(stopId: string) {
  return useQuery({
    queryKey: ['stop', stopId],
    queryFn: ({ signal }) => getJson<StopDetail>(`/stops/${encodeURIComponent(stopId)}`, signal),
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
