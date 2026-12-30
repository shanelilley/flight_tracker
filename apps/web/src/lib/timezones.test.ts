import { describe, expect, it } from 'vitest';
import { daypart, formatOffset, gridLines, gridStep, localTime } from './timezones';

describe('formatOffset', () => {
  it('formats positive offsets', () => {
    expect(formatOffset(330)).toBe('+05:30');
    expect(formatOffset(0)).toBe('+00:00');
  });
  it('formats negative offsets with a minus sign', () => {
    expect(formatOffset(-180)).toBe('−03:00');
    expect(formatOffset(-570)).toBe('−09:30');
  });
});

describe('localTime', () => {
  const utc = Date.UTC(2026, 0, 15, 12, 0, 0);
  it('shifts UTC by the zone offset', () => {
    expect(localTime({ name: 'x', offsetMinutes: 660, dst: false }, utc)).toBe('23:00');
    expect(localTime({ name: 'x', offsetMinutes: -300, dst: false }, utc)).toBe('07:00');
  });
  it('handles day rollover', () => {
    expect(localTime({ name: 'x', offsetMinutes: 720, dst: false }, utc)).toBe('00:00');
  });
});

describe('daypart', () => {
  it('buckets hours', () => {
    expect(daypart(2)).toBe('night');
    expect(daypart(6)).toBe('dawn');
    expect(daypart(12)).toBe('day');
    expect(daypart(18)).toBe('dusk');
    expect(daypart(22)).toBe('night');
  });
});

describe('gridLines', () => {
  it('emits meridians and parallels on the step grid', () => {
    const lines = gridLines({ west: -10, south: -5, east: 10, north: 5 }, 5, 5);
    const meridians = lines.filter((l) => l.kind === 'meridian').map((l) => l.value);
    const parallels = lines.filter((l) => l.kind === 'parallel').map((l) => l.value);
    expect(meridians).toEqual([-10, -5, 0, 5, 10]);
    expect(parallels).toEqual([-5, 0, 5]);
  });
  it('resolves real civil zones, not solar time (Sydney in January)', () => {
    // 150°E is solar +10:00, but the sample latitude falls in the
    // Australia/Sydney zone which is UTC+11 during DST.
    const ts = Date.UTC(2026, 0, 15, 12, 0, 0);
    const lines = gridLines({ west: 149, south: -35, east: 151, north: -33 }, 1, 1, ts);
    const meridian = lines.find((l) => l.kind === 'meridian' && l.value === 150);
    expect(meridian?.zone).toBe('Australia/Sydney');
    expect(meridian?.offsetMinutes).toBe(660);
  });
  it('resolves fixed ocean zones near the dateline', () => {
    const ts = Date.UTC(2026, 5, 15, 12, 0, 0);
    const lines = gridLines({ west: -140, south: -2, east: -138, north: 2 }, 1, 1, ts);
    const meridian = lines.find((l) => l.kind === 'meridian' && l.value === -140);
    expect(meridian?.zone).toBe('Etc/GMT+9');
    expect(meridian?.offsetMinutes).toBe(-540);
  });
});

describe('gridStep', () => {
  it('gets finer as the zoom increases', () => {
    expect(gridStep(1).lonStep).toBeGreaterThan(gridStep(6).lonStep);
    expect(gridStep(6).lonStep).toBeGreaterThan(gridStep(10).lonStep);
  });
});