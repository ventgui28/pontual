/** Where the person is, and what is around. The position never leaves the browser as such. */

export interface Position {
  lat: number;
  lon: number;
}

/** Half the side of the square searched for stops, about 650 m. */
const REACH = 0.006;

/** minLon,minLat,maxLon,maxLat, rounded so that small GPS wobbles ask nothing new. */
export function around({ lat, lon }: Position): string {
  const wide = REACH / Math.cos((lat * Math.PI) / 180);
  return [lon - wide, lat - REACH, lon + wide, lat + REACH].map((n) => n.toFixed(3)).join(',');
}

/** Straight-line distance: walking there is usually longer. */
export function metresBetween(a: Position, b: Position): number {
  const rad = Math.PI / 180;
  const x = (b.lon - a.lon) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  const y = (b.lat - a.lat) * rad;
  return Math.hypot(x, y) * 6_371_000;
}

const HOUR = new Intl.DateTimeFormat('pt-PT', {
  timeZone: 'Europe/Lisbon',
  hour: 'numeric',
  hourCycle: 'h23',
});

export function greeting(now: Date): string {
  const hour = Number.parseInt(HOUR.format(now), 10);
  if (hour >= 6 && hour < 12) {
    return 'Bom dia';
  }
  return hour >= 12 && hour < 20 ? 'Boa tarde' : 'Boa noite';
}
