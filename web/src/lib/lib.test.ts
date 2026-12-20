import { afterEach, describe, expect, it, vi } from 'vitest';

import { getJson } from '../api/client';
import { lineDetail, vehicle } from '../test-utils';
import { ageText, lisbonTime } from './format';
import { between, bounds, DEFAULT_COLOR, paths, stopPoints, vehiclePoints } from './geo';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('format', () => {
  it('shows UTC instants in Lisbon time, summer time included', () => {
    expect(lisbonTime('2026-12-19T18:40:00Z')).toBe('18:40');
    expect(lisbonTime('2026-07-01T18:40:00Z')).toBe('19:40');
  });

  it.each([
    [45, '45 segundos'],
    [60, '1 minuto'],
    [150, '2 minutos'],
    [3600, '1 hora'],
    [7300, '2 horas'],
  ])('describes %i seconds', (seconds, text) => {
    expect(ageText(seconds)).toBe(text);
  });
});

describe('geo', () => {
  it('colours vehicles by line', () => {
    expect(vehiclePoints([vehicle], [lineDetail])[0]?.color).toBe('#C61D23');
    expect(vehiclePoints([{ ...vehicle, line_id: null }], [])[0]?.color).toBe(DEFAULT_COLOR);
  });

  it('turns a line into paths and unique stops', () => {
    const twice = { ...lineDetail, patterns: [...lineDetail.patterns, ...lineDetail.patterns] };

    expect(paths(twice)).toHaveLength(2);
    expect(stopPoints(twice)).toHaveLength(1);
    expect(paths(undefined)).toEqual([]);
  });

  it('moves vehicles part of the way, and leaves new ones where they are', () => {
    const points = vehiclePoints([vehicle], []);
    const before = new Map<string, [number, number]>([['v1', [-10, 38]]]);

    expect(between(before, points, 0.5)[0]).toMatchObject({ lon: -9.5, lat: 38.35 });
    expect(between(new Map(), points, 0.5)).toEqual(points);
  });

  it('computes the bounds of points', () => {
    expect(
      bounds([
        [-9, 39],
        [-8, 38],
      ]),
    ).toEqual([-9, 38, -8, 39]);
    expect(bounds([])).toBeNull();
  });
});

describe('getJson', () => {
  it('falls back to the status when the error is not a problem', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('<html>', { status: 502 })));

    await expect(getJson('/lines')).rejects.toThrow('O servidor respondeu com o erro 502.');
  });
});
