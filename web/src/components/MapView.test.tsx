import { render, screen } from '@testing-library/react';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { setTheme } from '../lib/theme';
import MapView, { STYLE_URLS } from './MapView';

interface Event {
  features: {
    properties: { id?: string; cluster_id?: number };
    geometry?: { type: 'Point'; coordinates: [number, number] };
  }[];
  point: object;
}

const fake = vi.hoisted(() => {
  const state = {
    handlers: new Map<string, (event: Event) => void>(),
    data: new Map<string, { features: unknown[] }>(),
    images: [] as string[],
    fits: [] as unknown[],
    labels: [] as [string, unknown][],
    eases: [] as unknown[],
    paints: [] as [string, unknown][],
    options: [] as { style: string; zoom: number }[],
    busAtPoint: false,
    removed: false,
  };
  class FakeMap {
    constructor(options: { style: string; zoom: number }) {
      state.options.push(options);
    }
    getCenter() {
      return { lng: -9, lat: 38 };
    }
    getZoom() {
      return 13;
    }
    addControl = vi.fn();
    addLayer = vi.fn();
    addSource = vi.fn();
    getStyle() {
      const layer = (id: string, field: string) => ({
        id,
        type: 'symbol',
        layout: { 'text-field': ['get', field] },
      });
      const water = { id: 'water', type: 'fill', 'source-layer': 'water' };
      return { layers: [layer('places', 'name_en'), layer('shields', 'ref'), water] };
    }
    setLayoutProperty(id: string, _property: string, value: unknown) {
      state.labels.push([id, value]);
    }
    addImage(name: string) {
      state.images.push(name);
    }
    on(type: string, layer: string | (() => void), handler?: (event: Event) => void) {
      if (typeof layer === 'string' && handler) {
        state.handlers.set(`${type} ${layer}`, handler);
      } else if (typeof layer === 'function') {
        state.handlers.set(type, layer);
      }
    }
    getSource(id: string) {
      return {
        setData: (data: { features: unknown[] }) => state.data.set(id, data),
        getClusterExpansionZoom: (cluster: number) => Promise.resolve(cluster + 5),
      };
    }
    setPaintProperty(id: string, _property: string, value: unknown) {
      state.paints.push([id, value]);
    }
    easeTo(options: unknown) {
      state.eases.push(options);
    }
    getCanvas() {
      return { style: {} };
    }
    queryRenderedFeatures() {
      return state.busAtPoint ? [{}] : [];
    }
    fitBounds(box: unknown) {
      state.fits.push(box);
    }
    remove() {
      state.removed = true;
    }
  }
  return { state, FakeMap };
});

vi.mock('maplibre-gl', () => ({
  Map: fake.FakeMap,
  NavigationControl: vi.fn(),
  GeolocateControl: vi.fn(),
  AttributionControl: vi.fn(),
  Marker: class {
    setLngLat() {
      return this;
    }
    addTo() {
      return this;
    }
    remove = vi.fn();
  },
  setWorkerUrl: vi.fn(),
}));

const click = (id: string): Event => ({ features: [{ properties: { id } }], point: {} });

describe('MapView', () => {
  // jsdom has no canvas: the arrow icon is skipped.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

  it('draws the data, fits the view once and reports clicks', async () => {
    const onVehicle = vi.fn();
    const onStop = vi.fn();
    const props = {
      label: 'Mapa',
      stops: [{ id: 's1', name: 'Escola', lon: -9, lat: 38 }],
      paths: [{ coordinates: [[-8, 39]] as [number, number][], color: '#000' }],
      onSelectVehicle: onVehicle,
      onSelectStop: onStop,
    };
    const vehicles = [{ id: 'v1', lon: -9, lat: 38, bearing: null, color: '#000' }];

    const view = render(<MapView {...props} vehicles={vehicles} />);
    act(() => {
      fake.state.handlers.get('load')?.(click(''));
    });
    view.rerender(<MapView {...props} vehicles={[...vehicles]} />);

    expect(screen.getByRole('region', { name: 'Mapa' })).toBeInTheDocument();
    expect(fake.state.labels).toEqual([
      ['places', ['coalesce', ['get', 'name:pt'], ['get', 'name']]],
    ]);
    view.rerender(<MapView {...props} vehicles={vehicles} selectedVehicle="v1" />);
    // The open bus moves to its own source, outside the groups.
    expect(fake.state.data.get('selected')?.features).toHaveLength(1);
    expect(fake.state.data.get('vehicles')?.features).toHaveLength(0);
    expect(fake.state.data.get('stops')?.features).toHaveLength(1);
    expect(fake.state.data.get('paths')?.features).toHaveLength(1);
    expect(fake.state.fits).toEqual([[-9, 38, -8, 39]]);

    fake.state.handlers.get('click vehicles')?.(click('v1'));
    fake.state.handlers.get('click stops')?.(click('s1'));
    fake.state.busAtPoint = true;
    fake.state.handlers.get('click stops')?.(click('s1'));
    expect(onVehicle).toHaveBeenCalledExactlyOnceWith('v1');
    // The second click on the stop had a bus on top.
    expect(onStop).toHaveBeenCalledExactlyOnceWith('s1');

    fake.state.handlers.get('click clusters')?.({
      features: [
        { properties: { cluster_id: 7 }, geometry: { type: 'Point', coordinates: [-9, 38] } },
      ],
      point: {},
    });
    await act(() => Promise.resolve());
    expect(fake.state.eases).toEqual([{ center: [-9, 38], zoom: 12 }]);

    act(() => {
      setTheme('dark');
    });
    // The dark map replaces the light one and keeps the view.
    expect(fake.state.options.map((o) => [o.style, o.zoom])).toEqual([
      [STYLE_URLS.light, 10.8],
      [STYLE_URLS.dark, 13],
    ]);

    act(() => {
      fake.state.handlers.get('load')?.(click(''));
    });
    expect(fake.state.paints).toEqual([['water', '#10213c']]);

    view.unmount();
    expect(fake.state.removed).toBe(true);
  });
});
