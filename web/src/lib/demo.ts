/**
 * Illustrative numbers for what the project cannot measure yet (delays and punctuality).
 * Every screen that uses them says so. Delete this file once the API provides the real ones.
 */

export type DelayStatus = 'ok' | 'late' | 'very-late';

/** A stable made-up delay per vehicle, in minutes. */
export function demoDelay(vehicleId: string): number {
  let hash = 0;
  for (const char of vehicleId) {
    hash = (hash * 31 + char.charCodeAt(0)) % 997;
  }
  const values = [-1, 0, 0, 1, 1, 2, 3, 4, 6, 8];
  return values[hash % values.length] ?? 0;
}

export function delayStatus(minutes: number): DelayStatus {
  if (minutes <= 2) {
    return 'ok';
  }
  return minutes <= 5 ? 'late' : 'very-late';
}

export function delayText(minutes: number): string {
  return `${minutes > 0 ? '+' : ''}${String(minutes)} min`;
}

export const DEMO_STATS = {
  punctuality: '87,4%',
  punctualityChange: '+2,1 pp vs. ontem',
  meanDelay: '2,8 min',
  meanDelayChange: '-0,6 min',
} as const;

/** Mean delay in minutes for each hour from 06h to 20h. */
export const DEMO_HOURLY = [
  2.4, 4.2, 4.8, 4.1, 2.2, 1.7, 1.3, 1.5, 1.3, 1.8, 2.2, 2.8, 3.5, 4.4, 3.1,
];

function seed(text: string): number {
  let hash = 7;
  for (const char of text) {
    hash = (hash * 37 + char.charCodeAt(0)) % 9973;
  }
  return hash;
}

/** A stable made-up punctuality per line, in percent. */
export function demoPunctuality(lineId: string): number {
  return 76 + (seed(lineId) % 190) / 10;
}

/** The colour family of a punctuality figure. */
export function tone(punctuality: number): DelayStatus {
  if (punctuality >= 84) {
    return 'ok';
  }
  return punctuality >= 80 ? 'late' : 'very-late';
}

export function percent(value: number): string {
  return `${value.toLocaleString('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

export function demoLineStats(lineId: string) {
  const punctuality = demoPunctuality(lineId);
  const hash = seed(lineId);
  return {
    punctuality,
    meanDelay: ((100 - punctuality) / 4.5).toLocaleString('pt-PT', { maximumFractionDigits: 1 }),
    trips: (600 + (hash % 900)).toLocaleString('pt-PT', { useGrouping: 'always' }),
    duration: 25 + (hash % 35),
    // Monday to Sunday.
    week: [0.7, 0.2, -0.5, -0.2, -1.6, -7, -6.1].map((offset) => punctuality + offset),
  };
}
