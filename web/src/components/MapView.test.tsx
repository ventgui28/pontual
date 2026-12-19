import { render, screen } from '@testing-library/react';
import { act } from 'react';
import { describe, expect, it, vi } from 'vitest';

import MapView from './MapView';

interface Event {
  features: { properties: { id: string } }[];
  point: object;
}

const fake = vi.hoisted(() => {
  const state = {
    handlers: new Map<string, (event: Event) => void>(),
    data: new Map<string, { features: unknown[] }>(),
    images: [] as string[],
    fits: [] as unknown[],
    busAtPoint: false,
    removed: false,
  };
  class FakeMap {
    addControl = vi.fn();
    addLayer = vi.fn();
    addSource = vi.fn();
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
      return { setData: (data: { features: unknown[] }) => state.data.set(id, data) };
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
  setWorkerUrl: vi.fn(),
}));

const click = (id: string): Event => ({ features: [{ properties: { id } }], point: {} });

describe('MapView', () => {
  // jsdom has no canvas: the arrow icon is skipped.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);

  it('draws the data, fits the view once and reports clicks', () => {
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
    expect(fake.state.data.get('vehicles')?.features).toHaveLength(1);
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

    view.unmount();
    expect(fake.state.removed).toBe(true);
  });
});
