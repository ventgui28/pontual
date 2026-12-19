import { lazy, Suspense } from 'react';

import type { MapViewProps } from './MapView';

// MapLibre is most of the bundle: load it apart from the pages.
const MapView = lazy(() => import('./MapView'));

export function LazyMap(props: MapViewProps) {
  return (
    <Suspense fallback={<p className="map">A carregar o mapa…</p>}>
      <MapView {...props} />
    </Suspense>
  );
}
