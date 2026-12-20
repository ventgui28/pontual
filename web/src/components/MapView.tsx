import 'maplibre-gl/dist/maplibre-gl.css';

import {
  AttributionControl,
  GeolocateControl,
  type GeoJSONSource,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  setWorkerUrl,
} from 'maplibre-gl';
import type { Feature, FeatureCollection, GeoJsonProperties } from 'geojson';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { useEffect, useRef, useState } from 'react';

import { between, bounds, type Path, type StopPoint, type VehiclePoint } from '../lib/geo';
import { type Theme, useTheme } from '../lib/theme';

setWorkerUrl(workerUrl);

export const STYLE_URLS: Record<Theme, string> = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/fiord',
};
const LISBON: [number, number] = [-9.12, 38.745];

export interface MapViewProps {
  label: string;
  vehicles?: VehiclePoint[];
  paths?: Path[];
  stops?: StopPoint[];
  selectedVehicle?: string | null;
  /** Whether to move the view to the routes and stops shown. */
  fit?: boolean;
  /** A label pinned to a place. */
  flag?: { lon: number; lat: number; text: string };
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

const PIN_COLORS = {
  plain: '#12233f',
  selected: '#ffd233',
};
type Pin = keyof typeof PIN_COLORS;

/** A round pin with a bus on it and a small tip pointing at the position. */
function pinImage(kind: Pin): ImageData | null {
  const canvas = document.createElement('canvas');
  canvas.width = 72;
  canvas.height = 88;
  const context = canvas.getContext('2d');
  if (!context) {
    return null;
  }
  const circle = (radius: number, color: string) => {
    context.beginPath();
    context.arc(36, 36, radius, 0, Math.PI * 2);
    context.fillStyle = color;
    context.fill();
  };
  const box = (x: number, y: number, width: number, height: number, color: string) => {
    context.fillStyle = color;
    context.fillRect(x, y, width, height);
  };
  context.beginPath();
  context.moveTo(24, 62);
  context.lineTo(36, 86);
  context.lineTo(48, 62);
  context.fillStyle = '#111827';
  context.fill();
  context.shadowColor = 'rgba(0, 0, 0, 0.3)';
  context.shadowBlur = 6;
  circle(33, '#ffffff');
  context.shadowBlur = 0;
  circle(29, PIN_COLORS[kind]);
  const ink = kind === 'selected' ? '#111827' : '#ffffff';
  box(21, 19, 30, 29, ink);
  box(25, 24, 22, 11, PIN_COLORS[kind]);
  box(25, 39, 5, 4, PIN_COLORS[kind]);
  box(42, 39, 5, 4, PIN_COLORS[kind]);
  box(23, 48, 7, 6, ink);
  box(42, 48, 7, 6, ink);
  return context.getImageData(0, 0, 72, 88);
}

/** The dark style barely tells the river from the land. */
function darkWater(map: MapLibreMap) {
  for (const layer of map.getStyle().layers) {
    if (layer.type === 'fill' && layer['source-layer'] === 'water') {
      map.setPaintProperty(layer.id, 'fill-color', '#10213c');
    }
  }
}

function addLayers(map: MapLibreMap, theme: Theme) {
  for (const id of ['paths', 'stops', 'selected']) {
    map.addSource(id, { type: 'geojson', data: collection([]) });
  }
  // Zoomed out, hundreds of buses hide each other: group them and show how many.
  map.addSource('vehicles', {
    type: 'geojson',
    data: collection([]),
    cluster: true,
    clusterMaxZoom: 11,
    clusterRadius: 36,
  });
  map.addLayer({
    id: 'paths-casing',
    type: 'line',
    source: 'paths',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': '#ffffff', 'line-width': 10 },
  });
  map.addLayer({
    id: 'paths',
    type: 'line',
    source: 'paths',
    layout: { 'line-cap': 'round', 'line-join': 'round' },
    paint: { 'line-color': ['get', 'color'], 'line-width': 6 },
  });
  map.addLayer({
    id: 'stops',
    type: 'circle',
    source: 'stops',
    paint: {
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 9, 2, 11, 4, 14, 6],
      'circle-color': '#ffffff',
      'circle-stroke-color': '#111827',
      'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9, 1, 12, 2],
    },
  });
  map.addLayer({
    id: 'clusters',
    type: 'circle',
    source: 'vehicles',
    filter: ['has', 'point_count'],
    paint: {
      'circle-radius': ['step', ['get', 'point_count'], 14, 10, 17, 50, 22],
      'circle-color': '#ffffff',
      'circle-stroke-color': '#ffd233',
      'circle-stroke-width': 4,
    },
  });
  map.addLayer({
    id: 'cluster-counts',
    type: 'symbol',
    source: 'vehicles',
    filter: ['has', 'point_count'],
    layout: {
      'text-field': ['get', 'point_count_abbreviated'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 13,
      'text-allow-overlap': true,
    },
    paint: { 'text-color': '#111827' },
  });
  for (const kind of Object.keys(PIN_COLORS) as Pin[]) {
    const image = pinImage(kind);
    if (image) {
      map.addImage(`bus-${kind}`, image, { pixelRatio: 2 });
    }
  }
  const pin = {
    'icon-anchor': 'bottom',
    'icon-allow-overlap': true,
    'icon-ignore-placement': true,
  } as const;
  map.addLayer({
    id: 'vehicles',
    type: 'symbol',
    source: 'vehicles',
    filter: ['!', ['has', 'point_count']],
    layout: { ...pin, 'icon-image': 'bus-plain' },
  });
  // The bus whose details are open, drawn on top in yellow.
  map.addLayer({
    id: 'selected',
    type: 'symbol',
    source: 'selected',
    layout: { ...pin, 'icon-image': 'bus-selected', 'icon-size': 1.15 },
  });
  // Close up, each bus says which line it is.
  map.addLayer({
    id: 'vehicle-lines',
    type: 'symbol',
    source: 'vehicles',
    filter: ['!', ['has', 'point_count']],
    minzoom: 13,
    layout: {
      'text-field': ['get', 'line'],
      'text-font': ['Noto Sans Bold'],
      'text-size': 12,
      'text-offset': [0, 0.9],
    },
    paint: {
      'text-color': theme === 'dark' ? '#ffffff' : '#0f172a',
      'text-halo-color': theme === 'dark' ? '#0f172a' : '#ffffff',
      'text-halo-width': 2,
    },
  });
}

/** The base style labels places in English: prefer the Portuguese, then the local name. */
function portugueseLabels(map: MapLibreMap) {
  for (const layer of map.getStyle().layers) {
    if (layer.type !== 'symbol') {
      continue;
    }
    // Road shields show a reference number, not a name: leave those alone.
    if (JSON.stringify(layer.layout?.['text-field'] ?? '').includes('name')) {
      map.setLayoutProperty(layer.id, 'text-field', [
        'coalesce',
        ['get', 'name:pt'],
        ['get', 'name'],
      ]);
    }
  }
}

const GLIDE_MS = 1200;
const GLIDE_ZOOM = 13;

export default function MapView({
  label,
  vehicles = NONE,
  paths = NONE,
  stops = NONE,
  selectedVehicle = null,
  fit = true,
  flag,
  onSelectVehicle,
  onSelectStop,
}: MapViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<MapLibreMap | null>(null);
  const handlers = useRef({ onSelectVehicle, onSelectStop });
  const fitted = useRef('');
  // Where each bus is drawn now, so that it can glide from there.
  const shown = useRef(new Map<string, [number, number]>());
  const theme = useTheme();
  // Changing theme rebuilds the map: it should reopen where the person was looking.
  const camera = useRef<{ center: [number, number]; zoom: number }>({ center: LISBON, zoom: 10.8 });

  useEffect(() => {
    handlers.current = { onSelectVehicle, onSelectStop };
  }, [onSelectVehicle, onSelectStop]);

  useEffect(() => {
    if (!container.current) {
      return;
    }
    const created = new MapLibreMap({
      container: container.current,
      style: STYLE_URLS[theme],
      ...camera.current,
      attributionControl: false,
    });
    created.addControl(new AttributionControl({ compact: true }), 'bottom-left');
    created.addControl(new NavigationControl({ showCompass: false }), 'top-right');
    // Asks the browser for permission only when the person presses it.
    created.addControl(
      new GeolocateControl({ positionOptions: { enableHighAccuracy: true } }),
      'top-right',
    );
    created.on('load', () => {
      portugueseLabels(created);
      if (theme === 'dark') {
        darkWater(created);
      }
      addLayers(created, theme);
      for (const layer of ['vehicles', 'stops'] as const) {
        created.on('click', layer, (event) => {
          // A bus on top of a stop wins the click.
          const onBus = () =>
            created.queryRenderedFeatures(event.point, { layers: ['vehicles', 'clusters'] });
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
      // Opening a group zooms in just far enough to split it.
      created.on('click', 'clusters', (event) => {
        const cluster = event.features?.[0];
        const source = created.getSource<GeoJSONSource>('vehicles');
        const id = (cluster?.properties as { cluster_id?: number } | undefined)?.cluster_id;
        if (!source || id === undefined || cluster?.geometry.type !== 'Point') {
          return;
        }
        const center = cluster.geometry.coordinates as [number, number];
        void source.getClusterExpansionZoom(id).then((zoom) => created.easeTo({ center, zoom }));
      });
      created.on('mouseenter', 'clusters', () => {
        created.getCanvas().style.cursor = 'pointer';
      });
      created.on('mouseleave', 'clusters', () => {
        created.getCanvas().style.cursor = '';
      });
      setMap(created);
    });
    return () => {
      fitted.current = '';
      const { lng, lat } = created.getCenter();
      camera.current = { center: [lng, lat], zoom: created.getZoom() };
      setMap(null);
      created.remove();
    };
  }, [theme]);

  useEffect(() => {
    const features = (list: VehiclePoint[]) =>
      collection(
        list.map(({ lon, lat, bearing, ...rest }) =>
          point(lon, lat, bearing === null ? rest : { ...rest, bearing }),
        ),
      );
    const draw = (list: VehiclePoint[]) => {
      const open = list.filter((vehicle) => vehicle.id === selectedVehicle);
      const others = list.filter((vehicle) => vehicle.id !== selectedVehicle);
      void map?.getSource<GeoJSONSource>('vehicles')?.setData(features(others));
      void map?.getSource<GeoJSONSource>('selected')?.setData(features(open));
    };
    const before = shown.current;
    const remember = (list: VehiclePoint[]) => {
      shown.current = new Map(list.map((v) => [v.id, [v.lon, v.lat]]));
    };
    // Gliding only shows up close, and costs too much with every bus on screen.
    const moved = vehicles.some((v) => {
      const from = before.get(v.id);
      return from !== undefined && (from[0] !== v.lon || from[1] !== v.lat);
    });
    const glide =
      moved &&
      map !== null &&
      map.getZoom() >= GLIDE_ZOOM &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!glide) {
      remember(vehicles);
      draw(vehicles);
      return;
    }
    let frame = 0;
    let drawn = 0;
    const start = performance.now();
    const step = (time: number) => {
      const part = Math.min(1, (time - start) / GLIDE_MS);
      // About 20 redraws a second are enough, and kind to slow phones.
      if (part === 1 || time - drawn >= 50) {
        drawn = time;
        const list = between(before, vehicles, part);
        remember(list);
        draw(list);
      }
      if (part < 1) {
        frame = requestAnimationFrame(step);
      }
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [map, vehicles, selectedVehicle]);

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
    if (map && fit && box && key !== fitted.current) {
      fitted.current = key;
      map.fitBounds(box, { padding: 40, maxZoom: 16, animate: false });
    }
  }, [map, paths, stops, fit]);

  // A yellow flag with the line number over the selected bus.
  const flagged = vehicles.find((vehicle) => vehicle.id === selectedVehicle);
  const flagLine = flagged?.line;
  const flagLon = flagged?.lon;
  const flagLat = flagged?.lat;
  useEffect(() => {
    if (!map || flagLine === undefined || flagLon === undefined || flagLat === undefined) {
      return;
    }
    const element = document.createElement('div');
    element.className = 'flag';
    element.textContent = flagLine;
    const marker = new Marker({ element, anchor: 'bottom', offset: [0, -50] })
      .setLngLat([flagLon, flagLat])
      .addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, flagLine, flagLon, flagLat]);

  useEffect(() => {
    if (!map || !flag) {
      return;
    }
    const element = document.createElement('div');
    element.className = 'flag';
    element.textContent = flag.text;
    const marker = new Marker({ element, anchor: 'bottom', offset: [0, -12] })
      .setLngLat([flag.lon, flag.lat])
      .addTo(map);
    return () => {
      marker.remove();
    };
  }, [map, flag]);

  return <div ref={container} className="map" role="region" aria-label={label} />;
}
