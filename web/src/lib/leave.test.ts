import { describe, expect, it } from 'vitest';

import { delayMinutes, leaveAdvice, walkMinutes } from './leave';

const now = '2026-12-19T18:00:00Z';
const bus = (time: string, estimated: string | null = null) => ({
  scheduled_arrival: `2026-12-19T${time}:00Z`,
  estimated_arrival: estimated === null ? null : `2026-12-19T${estimated}:00Z`,
});

describe('walking time', () => {
  it('allows for streets that are not straight, and is never zero', () => {
    expect(walkMinutes(0)).toBe(1);
    expect(walkMinutes(300)).toBe(6);
  });
});

describe('when to leave', () => {
  it('counts the walk and the margin back from the bus', () => {
    expect(leaveAdvice([bus('18:12')], now, 5, 3)).toMatchObject({ wait: 12, leaveIn: 4 });
  });

  it('skips a bus that can no longer be caught', () => {
    const advice = leaveAdvice([bus('18:04'), bus('18:20')], now, 5, 0);

    expect(advice).toMatchObject({ wait: 20, leaveIn: 15, missed: 1 });
  });

  it('uses the official estimate when there is one', () => {
    expect(leaveAdvice([bus('18:12', '18:18')], now, 5, 0)).toMatchObject({
      wait: 18,
      leaveIn: 13,
      estimated: true,
    });
  });

  it('says nothing when no bus can be caught', () => {
    expect(leaveAdvice([bus('18:02')], now, 5, 0)).toBeNull();
    expect(leaveAdvice([], now, 5, 0)).toBeNull();
  });
});

describe('delay from the official estimate', () => {
  it('is the difference to the timetable, and unknown without an estimate', () => {
    expect(delayMinutes(bus('18:12', '18:15'))).toBe(3);
    expect(delayMinutes(bus('18:12', '18:10'))).toBe(-2);
    expect(delayMinutes(bus('18:12'))).toBeNull();
  });
});
