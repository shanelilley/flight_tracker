import { describe, expect, it } from 'vitest';
import { classifyAircraft, isEmergency } from '../src/classify';
import { countryFromHex } from '../src/countries';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../src/settings';

const base = { flags: {}, onGround: false } as const;

describe('classifyAircraft', () => {
  it('recognises helicopters by type, category and description', () => {
    expect(classifyAircraft({ ...base, typeCode: 'EC35' })).toBe('helicopter');
    expect(classifyAircraft({ ...base, category: 'A7' })).toBe('helicopter');
    expect(classifyAircraft({ ...base, typeDesc: 'AIRBUS HELICOPTERS H-160' })).toBe('helicopter');
  });

  it('distinguishes airliner sizes and GA', () => {
    expect(classifyAircraft({ ...base, typeCode: 'A388' })).toBe('widebody');
    expect(classifyAircraft({ ...base, typeCode: 'B38M' })).toBe('narrowbody');
    expect(classifyAircraft({ ...base, typeCode: 'E190' })).toBe('regional');
    expect(classifyAircraft({ ...base, typeCode: 'DH8D' })).toBe('turboprop');
    expect(classifyAircraft({ ...base, typeCode: 'GLF6' })).toBe('bizjet');
    expect(classifyAircraft({ ...base, typeCode: 'C172' })).toBe('light');
    expect(classifyAircraft({ ...base, typeCode: 'SR22' })).toBe('light');
  });

  it('falls back to category then kinematics', () => {
    expect(classifyAircraft({ ...base, category: 'A5' })).toBe('widebody');
    expect(classifyAircraft({ ...base, altBaroFt: 36000, gsKt: 450 })).toBe('narrowbody');
    expect(classifyAircraft({ ...base, altBaroFt: 1500, gsKt: 95 })).toBe('light');
    expect(classifyAircraft({ ...base })).toBe('unknown');
  });

  it('flags emergencies', () => {
    expect(isEmergency({ squawk: '7700' })).toBe(true);
    expect(isEmergency({ squawk: '1200' })).toBe(false);
    expect(isEmergency({ emergency: 'none' })).toBe(false);
    expect(isEmergency({ emergency: 'lifeguard' })).toBe(true);
  });
});

describe('countryFromHex', () => {
  it.each([
    ['7c6b2d', 'AU'],
    ['a1b2c3', 'US'],
    ['406a3b', 'GB'],
    ['c81e2f', 'NZ'],
    ['3c6444', 'DE'],
    ['896180', 'AE'],
  ])('maps %s to %s', (hex, iso) => {
    expect(countryFromHex(hex)?.iso).toBe(iso);
  });

  it('ignores non-ICAO and unallocated addresses', () => {
    expect(countryFromHex('~2f0001')).toBeUndefined();
    expect(countryFromHex('f00000')).toBeUndefined();
    expect(countryFromHex('zz')).toBeUndefined();
  });
});

describe('sanitizeSettings', () => {
  it('returns defaults for garbage input', () => {
    expect(sanitizeSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitizeSettings('nope')).toEqual(DEFAULT_SETTINGS);
  });

  it('clamps numbers and rejects unknown enum values', () => {
    const s = sanitizeSettings({
      refreshIntervalS: 0.5,
      staleTimeoutS: 9999,
      theme: 'neon',
      units: 'metric',
    });
    expect(s.refreshIntervalS).toBe(2);
    expect(s.staleTimeoutS).toBe(300);
    expect(s.theme).toBe('system');
    expect(s.units).toBe('metric');
  });

  it('merges onto a base settings object', () => {
    const current = { ...DEFAULT_SETTINGS, theme: 'dark' as const };
    expect(sanitizeSettings({ units: 'metric' }, current)).toMatchObject({ theme: 'dark', units: 'metric' });
  });
});
