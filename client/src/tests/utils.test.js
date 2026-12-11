import { describe, expect, test } from 'vitest';
import { startOfWeek, toLocalInput, validateBooking } from '../utils';

const now = new Date('2030-01-01T08:00:00');

describe('validateBooking', () => {
  test('requires start and end', () => {
    const e = validateBooking({ start: '', end: '' }, now);
    expect(e.start).toBeTruthy();
    expect(e.end).toBeTruthy();
  });
  test('end must be after start', () => {
    const e = validateBooking({ start: '2030-01-02T10:00', end: '2030-01-02T09:00' }, now);
    expect(e.end).toMatch(/after/);
  });
  test('max 4 hours', () => {
    const e = validateBooking({ start: '2030-01-02T10:00', end: '2030-01-02T15:00' }, now);
    expect(e.end).toMatch(/4 hours/);
  });
  test('cannot start in the past', () => {
    const e = validateBooking({ start: '2029-12-31T10:00', end: '2029-12-31T11:00' }, now);
    expect(e.start).toMatch(/past/);
  });
  test('valid booking has no errors', () => {
    expect(validateBooking({ start: '2030-01-02T10:00', end: '2030-01-02T12:00' }, now)).toEqual({});
  });
});

describe('date helpers', () => {
  test('startOfWeek returns a Sunday at midnight', () => {
    const s = startOfWeek(new Date('2030-01-09T15:30:00'));
    expect(s.getDay()).toBe(0);
    expect(s.getHours()).toBe(0);
  });
  test('toLocalInput formats for datetime-local', () => {
    expect(toLocalInput(new Date('2030-01-01T10:05:00'))).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  });
});
