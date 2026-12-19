import 'maplibre-gl/dist/maplibre-gl.css';

import {
  type GeoJSONSource,
  Map as MapLibreMap,
  NavigationControl,
  setWorkerUrl,
} from 'maplibre-gl';
import type { Feature, FeatureCollection, GeoJsonProperties } from 'geojson';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useRef, useState } from 'react';

import { bounds, type Path, type StopPoint, type VehiclePoint } from '../lib/geo';

setWorkerUrl(workerUrl);

export const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';
const LISBON: [number, number] = [-9.14, 38.72];
// Not just "arrow": the map style already has an image with that name.
const ARROW = 'vehicle-arrow';

export interface MapViewProps {
  label: string;
  vehicles?: VehiclePoint[];
  paths?: Path[];
  stops?: StopPoint[];
  onSelectVehicle?: (id: string) => void;
  onSelectStop?: (id: string) => void;
}

const NONE: never[] = [];

function collection(features: Feature[]): FeatureCollection {
  return { type: 'FeatureCollection', features };
}

function point(lon: number, lat: number, properties: GeoJsonProperties): Feature {
  return { type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties };
}

/** A white triangle pointing north, rotated per vehicle by its bearing. */
function arrowImage(): ImageData | null {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 40;
  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }
  context.beginPath();
  context.moveTo(20, 8);
  context.lineTo(30, 30);
  context.lineTo(20, 25);
  context.lineTo(10, 30);
  context.closePath();
  context.fillStyle = '#ffffff';
  context.fill();
  return context.getImageData(0, 0, 40, 40);
}

function addLayers(map: MapLibreMap) {
  for (const id of ['paths', 'stops', 'vehicles']) {
    map.addSource(id, { type: 'geojson', data: collection([]) });
  }
  map.addLayer({
    id: 'paths',
    type: 'line',
    source: 'paths',
    paint: { 'line-color': ['get', 'color'], 'line-width': 4, 'line-opacity': 0.8 },
  });
  map.addLayer({
    id: 'stops',
    type: 'circle',
    source: 'stops',
    paint: {
      'circle-radius': 4,
      'circle-color': '#ffffff',
      'circle-stroke-color': '#222222',
      'circle-stroke-width': 2,
    },
  });
  map.addLayer({
    id: 'vehicles',
    type: 'circle',
    source: 'vehicles',
    paint: {
      'circle-radius': 9,
      'circle-color': ['get', 'color'],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 1.5,
    },
  });
  const arrow = arrowImage();
  if (arrow) {
    map.addImage(ARROW, arrow, { pixelRatio: 2 });
    map.addLayer({
      id: 'vehicle-arrows',
      type: 'symbol',
      source: 'vehicles',
      filter: ['has', 'bearing'],
      layout: {
        'icon-image': ARROW,
        'icon-rotate': ['get', 'bearing'],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    });
  }
}

export default function MapView({
  label,
  vehicles = NONE,
  paths = NONE,
  stops = NONE,
  onSelectVehicle,
  onSelectStop,
}: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const handlers = useRef({ onSelectVehicle, onSelectStop });
  const fitted = useRef('');

  useEffect(() => {
    handlers.current = { onSelectVehicle, onSelectStop };
  }, [onSelectVehicle, onSelectStop]);

  useEffect(() => {
    if (!container.current) {
      return;
    }
    const created = new MapLibreMap({
      container: container.current,
      style: STYLE_URL,
      center: LISBON,
      zoom: 10,
    });
    created.addControl(new NavigationControl(), 'top-right');
    created.on('load', () => {
      addLayers(created);
      for (const layer of ['vehicles', 'stops'] as const) {
        created.on('click', layer, (event) => {
          // A bus on top of a stop wins the click.
          const onBus = () => created.queryRenderedFeatures(event.point, { layers: ['vehicles'] });
          if (layer === 'stops' && onBus().length > 0) {
            return;
          }
          const id = (event.features?.[0]?.properties as { id?: string } | undefined)?.id;
          const { onSelectVehicle: vehicle, onSelectStop: stop } = handlers.current;
          if (id !== undefined) {
            (layer === 'vehicles' ? vehicle : stop)?.(id);
          }
        });
        created.on('mouseenter', layer, () => {
          created.getCanvas().style.cursor = 'pointer';
        });
        created.on('mouseleave', layer, () => {
          created.getCanvas().style.cursor = '';
        });
      }
      setMap(created);
    });
    return () => {
      fitted.current = '';
      setMap(null);
      created.remove();
    };
  }, []);

  useEffect(() => {
    void map
      ?.getSource<GeoJSONSource>('vehicles')
      ?.setData(
        collection(
          vehicles.map(({ lon, lat, bearing, ...rest }) =>
            point(lon, lat, bearing === null ? rest : { ...rest, bearing }),
          ),
        ),
      );
  }, [map, vehicles]);

  useEffect(() => {
    void map
      ?.getSource<GeoJSONSource>('stops')
      ?.setData(collection(stops.map(({ lon, lat, ...rest }) => point(lon, lat, rest))));
  }, [map, stops]);

  useEffect(() => {
    void map?.getSource<GeoJSONSource>('paths')?.setData(
      collection(
        paths.map(({ coordinates, color }): Feature => ({
          type: 'Feature',
          geometry: { type: 'LineString', coordinates },
          properties: { color },
        })),
      ),
    );
  }, [map, paths]);

  // Move the view only when what is being shown changes, not on every position update.
  useEffect(() => {
    const box = bounds([
      ...paths.flatMap((path) => path.coordinates),
      ...stops.map((stop): [number, number] => [stop.lon, stop.lat]),
    ]);
    const key = box?.join() ?? '';
    if (map && box && key !== fitted.current) {
      fitted.current = key;
      map.fitBounds(box, { padding: 40, maxZoom: 16, animate: false });
    }
  }, [map, paths, stops]);

  return <div ref={container} className="map" role="region" aria-label={label} />;
}
