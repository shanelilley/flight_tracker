import { describe, expect, it } from 'vitest';
import { airframeFor } from './airframes';
import { callsignAirline, liveryFor, type LiveryInput } from './liveries';

const ac = (x: Partial<LiveryInput>): LiveryInput => ({ hex: '7c1234', cls: 'narrowbody', ...x });

describe('liveryFor', () => {
  it('reads the airline from an ICAO callsign', () => {
    expect(callsignAirline(' jst526 ')).toBe('JST');
    expect(callsignAirline('VH-ABC')).toBeUndefined();
    expect(liveryFor(ac({ callsign: 'JST526' })).name).toBe('Jetstar');
    expect(liveryFor(ac({ callsign: 'JJP123' })).name).toBe('Jetstar');
    expect(liveryFor(ac({ callsign: 'QLK41D' })).name).toBe('Qantas');
  });

  it('falls back to enrichment, then the registered operator', () => {
    expect(liveryFor(ac({ callsign: 'VHXYZ', airlineIcao: 'voz' })).name).toBe('Virgin Australia');
    expect(liveryFor(ac({ operator: 'Regional Express Pty Ltd' })).name).toBe('Rex');
    // A name must match whole words, not just a prefix of one.
    expect(liveryFor(ac({ operator: 'Rexford Aviation' })).id).toBe('generic');
  });

  it('prefers the callsign over a conflicting operator', () => {
    expect(liveryFor(ac({ callsign: 'QFA1', operator: 'Virgin Australia' })).name).toBe('Qantas');
  });

  it('uses military, private and generic schemes for everyone else', () => {
    expect(liveryFor(ac({ military: true, cls: 'widebody' })).id).toBe('military');
    const ga = liveryFor(ac({ cls: 'light', registration: 'VH-ABC' }));
    expect(ga.id).toMatch(/^ga-\d$/);
    expect(liveryFor(ac({ cls: 'light', registration: 'VH-ABC' }))).toBe(ga);
    expect(liveryFor(ac({ cls: 'widebody' })).id).toBe('generic');
  });
});

describe('airframeFor', () => {
  it('matches exact types and families', () => {
    expect(airframeFor('A20N', 'narrowbody')?.id).toBe('A20N');
    expect(airframeFor('dh8d', 'turboprop')?.id).toBe('DH8D');
    expect(airframeFor('A321', 'narrowbody')?.id).toMatch(/^A32/);
    expect(airframeFor('B73X', 'narrowbody')?.id).toBe('B738');
  });

  it('falls back to a class model and skips unmodelled classes', () => {
    expect(airframeFor(undefined, 'widebody')?.id).toBe('B789');
    expect(airframeFor('ZZZZ', 'regional')?.id).toBe('E190');
    expect(airframeFor('C182', 'light')?.id).toBe('C172');
    expect(airframeFor('SR22', 'light')?.id).toBe('P28A');
    expect(airframeFor('EC35', 'helicopter')).toBeUndefined();
  });
});
