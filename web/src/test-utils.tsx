import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { vi } from 'vitest';

import type { Line, LineDetail, StopDetail, Vehicle } from './api/types';
import { AppRoutes } from './App';

export const line: Line = {
  id: '4600',
  short_name: '4600',
  long_name: 'Alcochete - Barreiro',
  color: '#C61D23',
  text_color: '#FFFFFF',
};

const stop = { id: '310009', name: 'Escola', lat: 38.75, lon: -8.96, municipality: 'Alcochete' };

export const lineDetail: LineDetail = {
  ...line,
  patterns: [
    {
      id: 'p1',
      direction: 0,
      headsign: 'Barreiro',
      shape: {
        type: 'LineString',
        coordinates: [
          [-8.96, 38.75],
          [-9.07, 38.66],
        ],
      },
      stops: [{ ...stop, sequence: 1, dist_traveled_m: 0 }],
    },
  ],
};

export const stopDetail: StopDetail = { ...stop, lines: [line] };

export const vehicle: Vehicle = {
  vehicle_id: 'v1',
  line_id: '4600',
  trip_id: 't1',
  pattern_id: 'p1',
  headsign: 'Barreiro',
  lat: 38.7,
  lon: -9,
  bearing: 90,
  speed_kmh: 23.6,
  occupancy: null,
  observed_at: '2026-12-19T18:40:00Z',
};

export const vehicles = (list: Vehicle[] = [vehicle], age: number | null = 4) => ({
  generated_at: '2026-12-19T18:40:04Z',
  data_age_s: age,
  vehicles: list,
});

/** Replaces fetch. Unknown paths answer with a 404 problem. */
export function stubApi(responses: Record<string, unknown>) {
  const fetch = vi.fn((url: string) => {
    const path = url.replace('/api/v1', '');
    const found = path in responses;
    const body = found ? responses[path] : { detail: 'Não existe.' };
    return Promise.resolve(new Response(JSON.stringify(body), { status: found ? 200 : 404 }));
  });
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

export function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
