const PATHS = {
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.35-4.35',
  close: 'M6 6l12 12M18 6 6 18',
  list: 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm0-14v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Zm6-3v15m6-12v15',
  bus: 'M6 3h12a2 2 0 0 1 2 2v12H4V5a2 2 0 0 1 2-2ZM4 11h16M8 17v3m8-3v3M8 14h.01M16 14h.01M8 7h8',
  pin: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21Zm0-9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z',
  chart: 'M5 20v-6m7 6V4m7 16V9',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-10v5m0-8h.01',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-14v5l3 2',
  check: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm-4-9 3 3 6-6',
  gauge: 'M4 18a9 9 0 1 1 16 0M12 15l4-5',
  refresh: 'M20 7v5h-5M4 17v-5h5M6 9a7 7 0 0 1 12-1l2 4M4 12l2 4a7 7 0 0 0 12-1',
  trophy: 'M7 4h10v5a5 5 0 0 1-10 0V4ZM7 6H4a3 3 0 0 0 3 5m10-5h3a3 3 0 0 1-3 5m-5 3v4m-4 2h8',
  chevron: 'm9 5 7 7-7 7',
  home: 'M3 11 12 4l9 7M6 10v10h4v-6h4v6h4V10',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  filter: 'M3 5h18l-7 8v6l-4 2v-8L3 5Z',
  layers: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5',
  database: 'M4 6c0-4 16-4 16 0s-16 4-16 0Zm0 0v12c0 4 16 4 16 0V6M4 12c0 4 16 4 16 0',
  award: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm-4-1-1 7 5-3 5 3-1-7',
  code: 'm8 7-5 5 5 5m8-10 5 5-5 5',
  book: 'M12 6c-3-2-6-2-9-1v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14',
  activity: 'M3 12h4l3-8 4 16 3-8h4',
  cloud: 'M7 18h10a4 4 0 0 0 1-7.900A6 6 0 0 0 6.300 9 4.500 4.500 0 0 0 7 18Z',
  gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0-12v3m0 12v3M3 12h3m12 0h3M5.600 5.600l2.200 2.200m8.400 8.400 2.200 2.200m0-12.800-2.200 2.200m-8.400 8.400-2.200 2.200',
  monitor: 'M3 4h18v12H3V4Zm5 17h8m-4-5v5m-5-9 3-3 3 2 4-4',
  file: 'M6 3h8l4 4v14H6V3Zm8 0v4h4M9 12h6m-6 4h6',
  external: 'M14 4h6v6m0-6-9 9M18 14v6H4V6h6',
  alert: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v5m0 3h.01',
  trend: 'm3 17 6-6 4 4 8-8m-6 0h6v6',
  star: 'm12 3 2.8 5.7 6.2.9-4.500 4.4 1 6.2-5.500-2.900-5.500 2.9 1-6.200L3 9.6l6.200-.9L12 3Z',
  share:
    'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm12 7a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM8.600 13.500l6.800 4M15.400 6.500l-6.800 4',
  calendar: 'M4 5h16v16H4V5Zm0 5h16M8 3v4m8-4v4',
  swap: 'M4 8h15m-4-4 4 4-4 4M20 16H5m4-4-4 4 4 4',
  target:
    'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-4a5 5 0 1 0 0-10 5 5 0 0 0 0 10Zm0-4a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-8 9a8 8 0 0 1 16 0',
  ruler: 'M5 19 19 5m-14 9v5h5m4-14h5v5',
} as const;

export type IconName = keyof typeof PATHS;

/** Decorative only: the element around it must carry the accessible name. */
export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={PATHS[name]} />
    </svg>
  );
}
