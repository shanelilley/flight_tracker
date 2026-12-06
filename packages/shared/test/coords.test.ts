import { describe, expect, it } from 'vitest';
import { parseCoordinates } from '../src/coords';

describe('parseCoordinates', () => {
  it.each([
    ['-33.8688, 151.2093', -33.8688, 151.2093],
    ['-33.8688 151.2093', -33.8688, 151.2093],
    ['51.4700;-0.4543', 51.47, -0.4543],
    ['33.8688S 151.2093E', -33.8688, 151.2093],
    ['S33.8688 E151.2093', -33.8688, 151.2093],
    [`33°52'07.7"S 151°12'33.5"E`, -(33 + 52 / 60 + 7.7 / 3600), 151 + 12 / 60 + 33.5 / 3600],
    ['40 26 46 N 79 58 56 W', 40 + 26 / 60 + 46 / 3600, -(79 + 58 / 60 + 56 / 3600)],
    ['https://www.google.com/maps/@-33.8568,151.2153,15z', -33.8568, 151.2153],
  ])('parses %s', (input, lat, lon) => {
    const p = parseCoordinates(input);
    expect(p).not.toBeNull();
    expect(p!.lat).toBeCloseTo(lat, 5);
    expect(p!.lon).toBeCloseTo(lon, 5);
  });

  it.each(['10 Downing Street', 'Sydney', '1 2 3', '95, 10', '10, 200', '', 'N10 N20', '123 Main St'])(
    'rejects %s',
    (input) => {
      expect(parseCoordinates(input)).toBeNull();
    },
  );
});
