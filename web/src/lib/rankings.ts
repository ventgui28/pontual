/** Illustrative rankings: see demo.ts. */
import { demoPunctuality } from './demo';

export interface Ranked<T> {
  item: T;
  score: number;
  /** Mean delay in minutes. */
  delay: number;
  /** Change in punctuality against the period before, in points. */
  change: number;
}

export type Kind = 'lines' | 'stops' | 'delay' | 'better' | 'worse';

/** `salt` makes the figures differ between periods and filters; '' matches the other pages. */
export function rank<T extends { id: string }>(items: T[], salt: string): Ranked<T>[] {
  return items.map((item) => {
    const score = demoPunctuality(item.id + salt);
    return {
      item,
      score,
      delay: (100 - score) / 6,
      change: (demoPunctuality(`${item.id}${salt}change`) - 85.5) / 4,
    };
  });
}

/** Best first for the chosen kind of ranking. */
export function order<T>(ranked: Ranked<T>[], kind: Kind): Ranked<T>[] {
  const by: Record<Kind, (a: Ranked<T>, b: Ranked<T>) => number> = {
    lines: (a, b) => b.score - a.score,
    stops: (a, b) => b.score - a.score,
    delay: (a, b) => a.delay - b.delay,
    better: (a, b) => b.change - a.change,
    worse: (a, b) => a.change - b.change,
  };
  return [...ranked].sort(by[kind]);
}

export const DAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const HOURS = Array.from({ length: 15 }, (_, i) => `${String(i + 6).padStart(2, '0')}h`);

/** Punctuality for a weekday and hour: worse at the peaks, better early in the afternoon. */
export function heat(day: number, hour: number, salt: string): number {
  const shape = [93, 88, 80, 88, 93, 93, 94, 97, 93, 91, 88, 83, 81, 89, 93];
  const weekend = day > 4 ? 1.5 : 0;
  const noise = (demoPunctuality(`${String(day)}-${String(hour)}${salt}`) - 85.5) / 5;
  return Math.min(99, (shape[hour] ?? 90) + weekend + noise);
}

export function heatLevel(value: number): number {
  if (value >= 95) {
    return 5;
  }
  if (value >= 90) {
    return 4;
  }
  if (value >= 85) {
    return 3;
  }
  return value >= 80 ? 2 : 1;
}
