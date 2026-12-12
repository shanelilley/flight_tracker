import type { AircraftClass } from '@flight-tracker/shared';

/**
 * Scale top-down planforms of real aircraft types, in metres. `y` runs from the nose (0) to the
 * tail (`length`) and `x` from the centreline to the right wingtip; everything is mirrored.
 */
export type TipDevice = 'none' | 'winglet' | 'sharklet' | 'blended' | 'split' | 'raked' | 'fence';

export interface Engine {
  /** Lateral position of the nacelle centreline (0 = nose-mounted propeller). */
  x: number;
  /** Wing engines: metres the nacelle protrudes ahead of the wing leading edge. */
  fwd?: number;
  /** Rear-mounted engines: nacelle front, measured forward from the tail. */
  fromEnd?: number;
  len: number;
  dia: number;
  /** Propeller diameter. */
  prop?: number;
}

export interface Airframe {
  id: string;
  length: number;
  span: number;
  width: number;
  /** Length of the tapering nose and tail cone. */
  nose: number;
  tailCone: number;
  wing: {
    /** Root leading edge as a fraction of the length. */
    at: number;
    root: number;
    tip: number;
    /** Leading-edge sweep, degrees. */
    sweep: number;
    /** Fraction of the semi-span where the trailing edge kinks (airliners). */
    kink?: number;
    high?: boolean;
    device: TipDevice;
  };
  tailplane: { fromEnd: number; root: number; tip: number; span: number; sweep: number; tTail?: boolean };
  fin: { fromEnd: number; root: number; tip: number; height: number; sweep: number };
  engines: Engine[];
  /** 747 upper deck length. */
  hump?: number;
}

type Spec = Omit<Airframe, 'id'>;

const A320: Spec = {
  length: 37.6,
  span: 34.1,
  width: 3.95,
  nose: 5.5,
  tailCone: 10,
  wing: { at: 0.355, root: 6.6, tip: 1.6, sweep: 27, kink: 0.36, device: 'fence' },
  tailplane: { fromEnd: 6.6, root: 3.5, tip: 1.2, span: 12.45, sweep: 32 },
  fin: { fromEnd: 7.8, root: 6, tip: 2.4, height: 5.9, sweep: 35 },
  engines: [{ x: 5.75, fwd: 2.4, len: 4.4, dia: 2 }],
};
const A320NEO_ENGINE: Engine = { x: 5.75, fwd: 2.9, len: 5, dia: 2.35 };

const B737: Spec = {
  length: 39.5,
  span: 35.8,
  width: 3.76,
  nose: 5.2,
  tailCone: 10,
  wing: { at: 0.37, root: 6.8, tip: 1.3, sweep: 27, kink: 0.35, device: 'winglet' },
  tailplane: { fromEnd: 6.8, root: 3.8, tip: 1.1, span: 14.35, sweep: 33 },
  fin: { fromEnd: 8.5, root: 6.5, tip: 2.2, height: 6.6, sweep: 38 },
  engines: [{ x: 4.95, fwd: 2.6, len: 4, dia: 1.9 }],
};
const MAX_ENGINE: Engine = { x: 4.95, fwd: 3.1, len: 4.5, dia: 2.2 };

const B757: Spec = {
  length: 47.3,
  span: 38.05,
  width: 3.76,
  nose: 5.6,
  tailCone: 11,
  wing: { at: 0.36, root: 8, tip: 1.7, sweep: 27, kink: 0.33, device: 'none' },
  tailplane: { fromEnd: 7.5, root: 4.5, tip: 1.4, span: 15.2, sweep: 32 },
  fin: { fromEnd: 9.5, root: 7, tip: 2.6, height: 7.5, sweep: 38 },
  engines: [{ x: 7.3, fwd: 2.8, len: 5.4, dia: 2.3 }],
};

const B767: Spec = {
  length: 54.9,
  span: 47.6,
  width: 5.03,
  nose: 6.5,
  tailCone: 13,
  wing: { at: 0.37, root: 9.3, tip: 2.2, sweep: 33, kink: 0.32, device: 'none' },
  tailplane: { fromEnd: 8.7, root: 5, tip: 1.6, span: 18.6, sweep: 34 },
  fin: { fromEnd: 11, root: 8, tip: 3, height: 9, sweep: 40 },
  engines: [{ x: 7.7, fwd: 3, len: 6, dia: 2.7 }],
};

const B777: Spec = {
  length: 63.7,
  span: 60.9,
  width: 6.2,
  nose: 7.5,
  tailCone: 15,
  wing: { at: 0.37, root: 12.5, tip: 2.9, sweep: 33, kink: 0.3, device: 'none' },
  tailplane: { fromEnd: 10, root: 6.3, tip: 2, span: 21.5, sweep: 34 },
  fin: { fromEnd: 13, root: 10, tip: 3.5, height: 9.5, sweep: 40 },
  engines: [{ x: 9.6, fwd: 4, len: 7.3, dia: 3.9 }],
};

const B787: Spec = {
  length: 62.8,
  span: 60.1,
  width: 5.77,
  nose: 7,
  tailCone: 14,
  wing: { at: 0.38, root: 11, tip: 2, sweep: 34, kink: 0.3, device: 'raked' },
  tailplane: { fromEnd: 9, root: 5.6, tip: 1.8, span: 19.6, sweep: 35 },
  fin: { fromEnd: 12, root: 9, tip: 3.2, height: 9, sweep: 40 },
  engines: [{ x: 9.6, fwd: 3.6, len: 6.5, dia: 3.3 }],
};

const B747: Spec = {
  length: 70.6,
  span: 64.4,
  width: 6.5,
  nose: 8,
  tailCone: 16,
  wing: { at: 0.33, root: 15, tip: 4, sweep: 40, kink: 0.3, device: 'winglet' },
  tailplane: { fromEnd: 11, root: 7, tip: 2.5, span: 22.2, sweep: 37 },
  fin: { fromEnd: 15, root: 11, tip: 4, height: 9.5, sweep: 42 },
  engines: [
    { x: 12, fwd: 3.6, len: 6, dia: 2.9 },
    { x: 21.1, fwd: 3.4, len: 6, dia: 2.9 },
  ],
  hump: 26,
};

const A330: Spec = {
  length: 63.7,
  span: 60.3,
  width: 5.64,
  nose: 7,
  tailCone: 14,
  wing: { at: 0.38, root: 11, tip: 2.5, sweep: 32, kink: 0.3, device: 'winglet' },
  tailplane: { fromEnd: 9.6, root: 5.7, tip: 1.9, span: 19.4, sweep: 33 },
  fin: { fromEnd: 12, root: 9, tip: 3.3, height: 8.6, sweep: 40 },
  engines: [{ x: 9.4, fwd: 3.6, len: 6.2, dia: 3 }],
};

const A340: Spec = {
  ...A330,
  engines: [
    { x: 10, fwd: 3.2, len: 5, dia: 2.3 },
    { x: 19, fwd: 3, len: 5, dia: 2.3 },
  ],
};

const A350: Spec = {
  length: 66.8,
  span: 64.75,
  width: 5.96,
  nose: 7,
  tailCone: 14,
  wing: { at: 0.38, root: 11.5, tip: 2.5, sweep: 33, kink: 0.3, device: 'blended' },
  tailplane: { fromEnd: 9.6, root: 6, tip: 2, span: 19.4, sweep: 34 },
  fin: { fromEnd: 13, root: 10, tip: 3.4, height: 9, sweep: 40 },
  engines: [{ x: 9.6, fwd: 3.8, len: 6.6, dia: 3.6 }],
};

const A380: Spec = {
  length: 72.7,
  span: 79.8,
  width: 7.14,
  nose: 8,
  tailCone: 16,
  wing: { at: 0.36, root: 17, tip: 4, sweep: 35, kink: 0.3, device: 'fence' },
  tailplane: { fromEnd: 12, root: 8, tip: 2.5, span: 30.4, sweep: 35 },
  fin: { fromEnd: 17, root: 13, tip: 5, height: 12, sweep: 42 },
  engines: [
    { x: 14.7, fwd: 4, len: 7, dia: 3.4 },
    { x: 25.6, fwd: 3.6, len: 7, dia: 3.4 },
  ],
};

const A300: Spec = {
  length: 54.1,
  span: 44.8,
  width: 5.64,
  nose: 6.5,
  tailCone: 13,
  wing: { at: 0.38, root: 9.5, tip: 2.8, sweep: 30, kink: 0.3, device: 'fence' },
  tailplane: { fromEnd: 8.5, root: 5, tip: 1.8, span: 16.3, sweep: 34 },
  fin: { fromEnd: 11, root: 8, tip: 3, height: 8.5, sweep: 40 },
  engines: [{ x: 7.6, fwd: 3, len: 5.8, dia: 2.7 }],
};

const A220: Spec = {
  length: 38.7,
  span: 35.1,
  width: 3.7,
  nose: 5.2,
  tailCone: 10,
  wing: { at: 0.38, root: 6.6, tip: 1.4, sweep: 27, kink: 0.35, device: 'raked' },
  tailplane: { fromEnd: 6.5, root: 3.4, tip: 1.2, span: 11.5, sweep: 32 },
  fin: { fromEnd: 8, root: 6, tip: 2.4, height: 6, sweep: 38 },
  engines: [{ x: 5.4, fwd: 3, len: 4.6, dia: 2.2 }],
};

const EJET: Spec = {
  length: 36.2,
  span: 28.7,
  width: 3,
  nose: 4.5,
  tailCone: 9,
  wing: { at: 0.38, root: 5.6, tip: 1.4, sweep: 27, kink: 0.35, device: 'winglet' },
  tailplane: { fromEnd: 5.5, root: 2.9, tip: 1, span: 10, sweep: 32 },
  fin: { fromEnd: 7, root: 5, tip: 2, height: 5.4, sweep: 38 },
  engines: [{ x: 4.6, fwd: 2.4, len: 3.6, dia: 1.7 }],
};

/** Rear-engined, T-tailed jets: CRJ, ERJ, Fokker, DC-9/MD-80/717, business jets. */
const rearJet = (length: number, span: number, width: number, engineDia: number): Spec => ({
  length,
  span,
  width,
  nose: width * 1.6,
  tailCone: length * 0.24,
  wing: { at: 0.43, root: span * 0.2, tip: span * 0.05, sweep: 26, kink: 0.3, device: 'winglet' },
  tailplane: {
    fromEnd: length * 0.09,
    root: span * 0.1,
    tip: span * 0.05,
    span: span * 0.34,
    sweep: 33,
    tTail: true,
  },
  fin: { fromEnd: length * 0.17, root: span * 0.17, tip: span * 0.11, height: span * 0.17, sweep: 40 },
  engines: [{ x: width / 2 + engineDia * 0.62, fromEnd: length * 0.3, len: engineDia * 2.6, dia: engineDia }],
});

const BAE146: Spec = {
  length: 28.6,
  span: 26.3,
  width: 3.56,
  nose: 4.5,
  tailCone: 7,
  wing: { at: 0.4, root: 4.6, tip: 1.5, sweep: 15, device: 'none', high: true },
  tailplane: { fromEnd: 3.5, root: 2.6, tip: 1.4, span: 11.1, sweep: 25, tTail: true },
  fin: { fromEnd: 6.5, root: 4.6, tip: 3, height: 4.8, sweep: 38 },
  engines: [
    { x: 3.6, fwd: 2, len: 3.2, dia: 1.25 },
    { x: 6.1, fwd: 2, len: 3.2, dia: 1.25 },
  ],
};

/** High-wing, T-tailed twin turboprops (ATR, Dash 8). */
const highTurboprop = (length: number, span: number, engineX: number, prop: number): Spec => ({
  length,
  span,
  width: 2.65,
  nose: 3.4,
  tailCone: length * 0.27,
  wing: { at: 0.4, root: 2.7, tip: 1.4, sweep: 3, device: 'none', high: true },
  tailplane: { fromEnd: 2.3, root: 1.9, tip: 1.1, span: span * 0.28, sweep: 15, tTail: true },
  fin: { fromEnd: 5.2, root: 4.2, tip: 2.4, height: 4.1, sweep: 36 },
  engines: [{ x: engineX, fwd: 3.4, len: 5.2, dia: 1.15, prop }],
});

/** Low-wing twin turboprops (Saab, King Air, Beech 1900, Jetstream). */
const lowTurboprop = (length: number, span: number, prop: number, tTail = false): Spec => ({
  length,
  span,
  width: length * 0.11,
  nose: length * 0.13,
  tailCone: length * 0.28,
  wing: { at: 0.37, root: span * 0.12, tip: span * 0.055, sweep: 4, device: 'none' },
  tailplane: {
    fromEnd: length * 0.07,
    root: length * 0.09,
    tip: length * 0.05,
    span: span * 0.42,
    sweep: 14,
    tTail,
  },
  fin: { fromEnd: length * 0.2, root: length * 0.2, tip: length * 0.1, height: length * 0.18, sweep: 38 },
  engines: [{ x: span * 0.17, fwd: length * 0.13, len: length * 0.22, dia: length * 0.055, prop }],
});

/** Single nose propeller types. */
const single = (length: number, span: number, high: boolean, tTail = false): Spec => ({
  length,
  span,
  width: length * 0.13,
  nose: length * 0.2,
  tailCone: length * 0.4,
  wing: { at: high ? 0.3 : 0.33, root: span * 0.14, tip: span * 0.1, sweep: 1, device: 'none', high },
  tailplane: {
    fromEnd: length * 0.02,
    root: length * 0.11,
    tip: length * 0.08,
    span: span * 0.32,
    sweep: 6,
    tTail,
  },
  fin: { fromEnd: length * 0.1, root: length * 0.15, tip: length * 0.08, height: length * 0.16, sweep: 30 },
  engines: [{ x: 0, fwd: 0, len: 0, dia: 0, prop: length * 0.24 }],
});

const DHC6: Spec = {
  ...single(15.8, 19.8, true),
  engines: [{ x: 3.1, fwd: 2.4, len: 3.4, dia: 0.85, prop: 2.6 }],
};

const make = (id: string, base: Spec, over: Partial<Spec> = {}): Airframe => ({ id, ...base, ...over });
const wingWith = (base: Spec, w: Partial<Spec['wing']>): Spec['wing'] => ({ ...base.wing, ...w });

const TYPES: Airframe[] = [
  // Airbus single-aisle
  make('A318', A320, { length: 31.4 }),
  make('A319', A320, { length: 33.8 }),
  make('A320', A320),
  make('A321', A320, { length: 44.5 }),
  make('A19N', A320, {
    length: 33.8,
    span: 35.8,
    wing: wingWith(A320, { device: 'sharklet' }),
    engines: [{ ...A320NEO_ENGINE }],
  }),
  make('A20N', A320, {
    span: 35.8,
    wing: wingWith(A320, { device: 'sharklet' }),
    engines: [{ ...A320NEO_ENGINE }],
  }),
  make('A21N', A320, {
    length: 44.5,
    span: 35.8,
    wing: wingWith(A320, { device: 'sharklet' }),
    engines: [{ ...A320NEO_ENGINE }],
  }),
  // Boeing 737
  ...['B731', 'B732', 'B733', 'B734', 'B735'].map((id) =>
    make(id, B737, {
      length: id === 'B734' ? 36.4 : id === 'B735' ? 31 : 33.4,
      span: 28.9,
      wing: wingWith(B737, { device: 'none', root: 6 }),
      engines: [{ x: 4.9, fwd: 2.2, len: 3.6, dia: 1.6 }],
    }),
  ),
  make('B736', B737, { length: 31.2 }),
  make('B737', B737, { length: 33.6 }),
  make('B738', B737),
  make('B739', B737, { length: 42.1 }),
  make('B37M', B737, {
    length: 35.6,
    wing: wingWith(B737, { device: 'split' }),
    engines: [{ ...MAX_ENGINE }],
  }),
  make('B38M', B737, { wing: wingWith(B737, { device: 'split' }), engines: [{ ...MAX_ENGINE }] }),
  make('B39M', B737, {
    length: 42.2,
    wing: wingWith(B737, { device: 'split' }),
    engines: [{ ...MAX_ENGINE }],
  }),
  make('B3XM', B737, {
    length: 43.8,
    wing: wingWith(B737, { device: 'split' }),
    engines: [{ ...MAX_ENGINE }],
  }),
  // Boeing twins and the 747
  make('B752', B757),
  make('B753', B757, { length: 54.5 }),
  make('B762', B767, { length: 48.5 }),
  make('B763', B767),
  make('B764', B767, { length: 61.4, span: 51.9, wing: wingWith(B767, { device: 'raked' }) }),
  make('B772', B777),
  make('B77L', B777, { span: 64.8, wing: wingWith(B777, { device: 'raked' }) }),
  make('B773', B777, { length: 73.9 }),
  make('B77W', B777, { length: 73.9, span: 64.8, wing: wingWith(B777, { device: 'raked' }) }),
  make('B778', B777, {
    length: 70.9,
    span: 71.8,
    wing: wingWith(B777, { device: 'raked' }),
    engines: [{ x: 9.8, fwd: 4.4, len: 7.8, dia: 4.3 }],
  }),
  make('B779', B777, {
    length: 76.7,
    span: 71.8,
    wing: wingWith(B777, { device: 'raked' }),
    engines: [{ x: 9.8, fwd: 4.4, len: 7.8, dia: 4.3 }],
  }),
  make('B788', B787, { length: 56.7 }),
  make('B789', B787),
  make('B78X', B787, { length: 68.3 }),
  make('B742', B747, { span: 59.6, wing: wingWith(B747, { device: 'none' }) }),
  make('B744', B747),
  make('B748', B747, { length: 76.3, span: 68.4, wing: wingWith(B747, { device: 'raked' }) }),
  // Airbus wide-bodies
  make('A306', A300),
  make('A310', A300, { length: 46.7, span: 43.9 }),
  make('A332', A330, { length: 58.8 }),
  make('A333', A330),
  make('A338', A330, {
    length: 58.8,
    span: 64,
    wing: wingWith(A330, { device: 'sharklet' }),
    engines: [{ x: 9.6, fwd: 4, len: 6.8, dia: 3.4 }],
  }),
  make('A339', A330, {
    span: 64,
    wing: wingWith(A330, { device: 'sharklet' }),
    engines: [{ x: 9.6, fwd: 4, len: 6.8, dia: 3.4 }],
  }),
  make('A342', A340, { length: 59.4 }),
  make('A343', A340),
  make('A345', A340, { length: 67.9, span: 63.5 }),
  make('A346', A340, { length: 75.4, span: 63.5 }),
  make('A359', A350),
  make('A35K', A350, { length: 73.8 }),
  make('A388', A380),
  // Regional jets
  make('BCS1', A220, { length: 35 }),
  make('BCS3', A220),
  make('E170', EJET, { length: 29.9, span: 26 }),
  make('E75S', EJET, { length: 31.7, span: 28.65 }),
  make('E75L', EJET, { length: 31.7, span: 28.65 }),
  make('E190', EJET),
  make('E195', EJET, { length: 38.7 }),
  make('E290', EJET, { span: 33.7, engines: [{ x: 4.8, fwd: 2.8, len: 4, dia: 2 }] }),
  make('E295', EJET, { length: 41.5, span: 35.1, engines: [{ x: 4.8, fwd: 2.8, len: 4, dia: 2 }] }),
  make('CRJ1', rearJet(26.8, 21.2, 2.7, 1.35)),
  make('CRJ2', rearJet(26.8, 21.2, 2.7, 1.35)),
  make('CRJ7', rearJet(32.3, 23.2, 2.7, 1.45)),
  make('CRJ9', rearJet(36.2, 24.9, 2.7, 1.45)),
  make('CRJX', rearJet(39.1, 26.2, 2.7, 1.45)),
  make('E135', rearJet(26.3, 20, 2.28, 1.3)),
  make('E145', rearJet(29.9, 20, 2.28, 1.3)),
  make('F70', rearJet(30.9, 28.1, 3.3, 1.6)),
  make('F100', rearJet(35.5, 28.1, 3.3, 1.6)),
  make('B712', rearJet(37.8, 28.5, 3.34, 1.8)),
  make('DC93', rearJet(36.4, 28.5, 3.34, 1.5)),
  ...['MD81', 'MD82', 'MD83', 'MD87', 'MD88'].map((id) =>
    make(id, rearJet(id === 'MD87' ? 39.7 : 45.1, 32.9, 3.34, 1.6)),
  ),
  make('MD90', rearJet(46.5, 32.9, 3.34, 1.9)),
  make('B461', BAE146, { length: 26.2 }),
  make('B462', BAE146),
  make('B463', BAE146, { length: 31 }),
  make('RJ70', BAE146, { length: 26.2 }),
  make('RJ85', BAE146),
  make('RJ1H', BAE146, { length: 31 }),
  // Turboprops
  make('AT43', highTurboprop(22.7, 24.6, 4.05, 3.93)),
  make('AT45', highTurboprop(22.7, 24.6, 4.05, 3.93)),
  make('AT46', highTurboprop(22.7, 24.6, 4.05, 3.93)),
  make('AT72', highTurboprop(27.2, 27.05, 4.1, 3.93)),
  make('AT75', highTurboprop(27.2, 27.05, 4.1, 3.93)),
  make('AT76', highTurboprop(27.2, 27.05, 4.1, 3.93)),
  make('DH8A', highTurboprop(22.3, 25.9, 3.9, 3.7)),
  make('DH8B', highTurboprop(22.3, 25.9, 3.9, 3.7)),
  make('DH8C', highTurboprop(25.7, 27.4, 3.9, 3.7)),
  make('DH8D', highTurboprop(32.8, 28.4, 4.2, 4.1)),
  make('SF34', lowTurboprop(19.7, 21.4, 3.35)),
  make('SB20', lowTurboprop(27.3, 24.8, 3.8)),
  make('JS41', lowTurboprop(19.3, 18.3, 2.9)),
  make('JS32', lowTurboprop(14.4, 15.9, 2.7)),
  make('B190', lowTurboprop(17.6, 17.7, 2.8, true)),
  make('BE20', lowTurboprop(13.4, 16.6, 2.5, true)),
  make('B350', lowTurboprop(14.2, 17.7, 2.7, true)),
  make('BE9L', lowTurboprop(10.8, 15.3, 2.4)),
  make('SW4', lowTurboprop(18.1, 17.4, 2.7)),
  make('E120', lowTurboprop(20, 19.8, 3.2, true)),
  make('D328', highTurboprop(21.3, 20.98, 3.6, 3.6)),
  make('DHC6', DHC6),
  make('PC12', single(14.4, 16.3, false, true)),
  make('C208', single(11.5, 15.9, true)),
  make('KODI', single(10.4, 13.7, true)),
  make('TBM9', single(10.7, 12.8, false)),
  // Business jets
  ...['GLF5', 'GLF6', 'GL5T', 'GL7T', 'GLEX', 'GL8T'].map((id) => make(id, rearJet(30, 29, 2.5, 1.5))),
  ...['GLF4', 'G280', 'CL60', 'CL35', 'CL30', 'FA7X', 'FA8X', 'F2TH', 'F900', 'C750', 'C700', 'C68A'].map(
    (id) => make(id, rearJet(22, 20, 2.3, 1.2)),
  ),
  ...[
    'C56X',
    'C560',
    'C25A',
    'C25B',
    'C25C',
    'C525',
    'C510',
    'E55P',
    'E50P',
    'PC24',
    'LJ45',
    'LJ75',
    'HDJT',
    'H25B',
  ].map((id) => make(id, rearJet(15.5, 15.5, 1.7, 0.95))),
  // Light aircraft
  make('C172', single(8.3, 11, true)),
  make('P28A', single(7.3, 10.7, false)),
];

const BY_ID = new Map(TYPES.map((t) => [t.id, t]));

/** Representative airframe per class, used when the exact type is unknown. */
const CLASS_DEFAULT: Partial<Record<AircraftClass, string>> = {
  widebody: 'B789',
  narrowbody: 'A320',
  regional: 'E190',
  turboprop: 'DH8D',
  bizjet: 'CL60',
  light: 'C172',
};

/** Classes drawn as detailed scale models; the rest keep their simple silhouettes. */
export const MODELLED_CLASSES = new Set<AircraftClass>(Object.keys(CLASS_DEFAULT) as AircraftClass[]);

const HIGH_WING_LIGHT = /^(C1[5-9]|C2[0-1]|C82|GA8|P92|CH7|CRUZ)/;

export function airframeFor(typeCode: string | undefined, cls: AircraftClass): Airframe | undefined {
  if (!MODELLED_CLASSES.has(cls)) return undefined;
  const type = (typeCode ?? '').toUpperCase();
  const exact = BY_ID.get(type);
  if (exact) return exact;
  if (cls === 'light') return BY_ID.get(HIGH_WING_LIGHT.test(type) ? 'C172' : 'P28A');
  if (type.startsWith('A32') || type.startsWith('A31')) return BY_ID.get('A320');
  if (type.startsWith('B73')) return BY_ID.get('B738');
  if (type.startsWith('B74')) return BY_ID.get('B744');
  if (type.startsWith('B77')) return BY_ID.get('B77W');
  if (type.startsWith('B78')) return BY_ID.get('B789');
  if (type.startsWith('A33')) return BY_ID.get('A333');
  if (type.startsWith('A34')) return BY_ID.get('A343');
  if (type.startsWith('A35')) return BY_ID.get('A359');
  if (type.startsWith('AT')) return BY_ID.get('AT76');
  if (type.startsWith('DH8')) return BY_ID.get('DH8D');
  if (type.startsWith('CRJ')) return BY_ID.get('CRJ9');
  if (type.startsWith('E1') || type.startsWith('E7')) return BY_ID.get('E190');
  return BY_ID.get(CLASS_DEFAULT[cls]!);
}

/** Leading-edge y of the wing at lateral position `x`. */
export function wingLeadingEdge(a: Airframe, x: number): number {
  return a.wing.at * a.length + Math.max(0, x - a.width / 2) * Math.tan((a.wing.sweep * Math.PI) / 180);
}
