import { describe, expect, test } from 'vitest';

import { formatFinishedRelativeTime, formatMonthYear } from './format-date';

describe('formatMonthYear', () => {
  test('given ISO instant, should include calendar year', () => {
    const s = formatMonthYear('2026-12-31T00:00:00.000Z');
    expect(s).toContain('2026');
    expect(s.length).toBeGreaterThan(3);
  });

  test('given invalid string, should echo input', () => {
    expect(formatMonthYear('not-a-date')).toBe('not-a-date');
  });

  test('given UTC midnight on the first of a month, should keep that month', () => {
    expect(formatMonthYear('2026-07-01T00:00:00.000Z')).toBe(
      new Date('2026-07-01T12:00:00.000Z').toLocaleDateString(undefined, {
        month: 'short',
        year: 'numeric',
      }),
    );
  });
});

describe('formatFinishedRelativeTime', () => {
  const now = new Date('2026-05-31T14:00:00.000Z');

  test('given under one minute, should return just now', () => {
    expect(
      formatFinishedRelativeTime('2026-05-31T13:59:30.000Z', now),
    ).toBe('just now');
  });

  test('given under one hour, should return minutes ago', () => {
    expect(
      formatFinishedRelativeTime('2026-05-31T13:45:00.000Z', now),
    ).toBe('15m ago');
  });

  test('given same calendar day, should return hours ago', () => {
    expect(
      formatFinishedRelativeTime('2026-05-31T10:00:00.000Z', now),
    ).toBe('4h ago');
  });

  test('given previous calendar day, should return Yesterday', () => {
    expect(
      formatFinishedRelativeTime('2026-05-30T20:00:00.000Z', now),
    ).toBe('Yesterday');
  });

  test('given older than yesterday, should return short date', () => {
    const result = formatFinishedRelativeTime('2026-05-28T12:00:00.000Z', now);
    expect(result).toContain('2026');
    expect(result).toContain('28');
  });

  test('given invalid string, should echo input', () => {
    expect(formatFinishedRelativeTime('not-a-date', now)).toBe('not-a-date');
  });

  test('given a future timestamp, should return a formatted date', () => {
    expect(
      formatFinishedRelativeTime('2026-06-01T00:00:00.000Z', now),
    ).toBe('Jun 1, 2026');
  });
});
