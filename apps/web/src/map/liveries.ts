import type { AircraftClass } from '@flight-tracker/shared';

/**
 * Stylised airline liveries for the top-down aircraft art: fuselage crown, tail fin and its
 * emblem, engines and winglets. Colours follow each airline's published brand palette; emblems
 * are simplified so they still read at icon size.
 */
export type Motif =
  | 'star'
  | 'roo'
  | 'disc'
  | 'ring'
  | 'bird'
  | 'stripes'
  | 'band'
  | 'split'
  | 'cross'
  | 'script'
  | 'flower'
  | 'koru'
  | 'leaf'
  | 'tri'
  | 'globe'
  | 'flag';

/** An emblem layer on the fin: [motif, colour, optional second colour]. */
export type Emblem = [Motif, string, string?];

export interface Livery {
  /** Airline ICAO code, or a synthetic id for generic schemes. */
  id: string;
  name: string;
  /** Upper fuselage (what you see from above). */
  body: string;
  tail: string;
  art: Emblem[];
  engine: string;
  engineBand?: string;
  winglet: string;
  /** Nose section colour (e.g. Norwegian's red nose). */
  nose?: string;
  wing: string;
  tailplane: string;
}

const WHITE = '#f4f6f8';
const WING = '#c9d0d9';
const ENGINE = '#d5dbe2';

interface Extra {
  engine?: string;
  engineBand?: string;
  winglet?: string;
  nose?: string;
  wing?: string;
  tailplane?: string;
  /** More ICAO codes flying the same scheme. */
  also?: string[];
  /** Registry operator names that identify the airline (default: `name`). */
  names?: string[];
}

const luminance = (hex: string): number => {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

const ENTRIES: Array<{ livery: Livery; codes: string[]; names: string[] }> = [];

function L(code: string, name: string, body: string, tail: string, art: Emblem[] = [], x: Extra = {}): void {
  const accent = art[0]?.[1];
  const winglet = x.winglet ?? (luminance(tail) > 0.8 && accent ? accent : tail);
  ENTRIES.push({
    livery: {
      id: code,
      name,
      body,
      tail,
      art,
      engine: x.engine ?? ENGINE,
      engineBand: x.engineBand,
      winglet,
      nose: x.nose,
      wing: x.wing ?? WING,
      tailplane: x.tailplane ?? WING,
    },
    codes: [code, ...(x.also ?? [])],
    names: x.names ?? [name],
  });
}

// --- Australia, New Zealand and the Pacific ------------------------------------------------
L('QFA', 'Qantas', WHITE, '#e0001b', [['roo', '#ffffff']], {
  also: ['QLK', 'EAQ', 'SSQ', 'QJE', 'NWK'],
  names: [
    'Qantas',
    'QantasLink',
    'Eastern Australia Airlines',
    'Sunstate Airlines',
    'National Jet Systems',
    'Network Aviation',
  ],
});
L('JST', 'Jetstar', WHITE, '#c4c9d0', [['star', '#ff5a00']], { also: ['JJP', 'JSA'], winglet: '#ff5a00' });
L('VOZ', 'Virgin Australia', WHITE, '#ffffff', [['script', '#e10a0a', '#aab1bb']], {
  engineBand: '#e10a0a',
  winglet: '#e10a0a',
  names: ['Virgin Australia', 'Virgin Australia Regional', 'Virgin Australia International'],
});
L('RXA', 'Rex', WHITE, '#042c64', [['bird', '#f47c24']], { names: ['Regional Express', 'Rex'] });
L('UTY', 'Alliance Airlines', WHITE, '#0b2d5b', [['split', '#f39200']], {
  names: ['Alliance Airlines', 'Alliance'],
});
L('ANO', 'Airnorth', WHITE, '#f36f21', [['bird', '#ffffff']]);
L('BNZ', 'Bonza', '#f2eefa', '#6c2bd9', [['disc', '#ffd23f']]);
L('ANZ', 'Air New Zealand', WHITE, '#111214', [['koru', '#ffffff']], {
  also: ['RLK', 'NZM'],
  engine: '#2a2c30',
});
L('FJI', 'Fiji Airways', WHITE, '#2c211b', [['stripes', '#c49a6c', '#7a1e1e']]);
L('ANG', 'Air Niugini', WHITE, '#121212', [['bird', '#e4002b', '#ffcc00']]);
L('THT', 'Air Tahiti Nui', WHITE, '#00a0b0', [['flower', '#ffffff']]);
L('ACI', 'Aircalin', WHITE, '#00a3e0', [['flower', '#ffffff']]);
L('FDS', 'Royal Flying Doctor Service', WHITE, '#ffffff', [['band', '#d6001c', '#002f6c']], {
  names: ['Royal Flying Doctor', 'RFDS'],
});

// --- Asia ---------------------------------------------------------------------------------
L('SIA', 'Singapore Airlines', WHITE, '#1d3c78', [['bird', '#f3b31b']], { also: ['SLK'] });
L('TGW', 'Scoot', WHITE, '#ffd200', [['band', '#1a1a1a']]);
L('CPA', 'Cathay Pacific', '#f3f6f5', '#006564', [['bird', '#ffffff']], { also: ['HDA'] });
L('HKE', 'HK Express', WHITE, '#6b2c91', [['disc', '#ffffff']]);
L('MAS', 'Malaysia Airlines', WHITE, '#ffffff', [['bird', '#cc0000', '#1b3c8b']], { also: ['MWG'] });
L('AXM', 'AirAsia', WHITE, '#e3141c', [['script', '#ffffff']], { also: ['XAX', 'AIQ', 'AWQ', 'APG', 'XAI'] });
L('GIA', 'Garuda Indonesia', WHITE, '#08617d', [['bird', '#5bc2c8']]);
L('CTV', 'Citilink', WHITE, '#7ac143', [['band', '#ffffff']]);
L('LNI', 'Lion Air', WHITE, '#d71920', [['bird', '#ffffff']], { also: ['BTK', 'MXD'] });
L('THA', 'Thai Airways', WHITE, '#4a1d6b', [['flower', '#d4a017', '#c2185b']]);
L('VJC', 'VietJet Air', WHITE, '#e31b23', [['split', '#ffd200']], { also: ['TVJ'] });
L('HVN', 'Vietnam Airlines', WHITE, '#00657a', [['flower', '#d9a441']]);
L('PAL', 'Philippine Airlines', WHITE, '#ffffff', [
  ['stripes', '#0038a8', '#ce1126'],
  ['star', '#fcd116'],
]);
L('CEB', 'Cebu Pacific', WHITE, '#fdd100', [['split', '#0d4a9c']]);
L('EVA', 'EVA Air', WHITE, '#00664f', [['disc', '#f08300']]);
L('CAL', 'China Airlines', WHITE, '#ffffff', [['flower', '#e4007f']]);
L('SJX', 'Starlux', WHITE, '#3a3330', [['star', '#c9a46a']]);
L('CCA', 'Air China', WHITE, '#ffffff', [['bird', '#e60012']]);
L('CES', 'China Eastern', WHITE, '#ffffff', [
  ['split', '#1b3f94'],
  ['bird', '#c8102e'],
]);
L('CSN', 'China Southern', WHITE, '#3f86c8', [['flower', '#e30613']]);
L('CHH', 'Hainan Airlines', WHITE, '#d71920', [['bird', '#f2b100']]);
L('CXA', 'Xiamen Airlines', WHITE, '#00539f', [['bird', '#ffffff']]);
L('JAL', 'Japan Airlines', WHITE, '#ffffff', [
  ['disc', '#cc0000'],
  ['bird', '#ffffff'],
]);
L('ANA', 'All Nippon Airways', WHITE, '#1b3f8b', [['band', '#33a3dc']], { names: ['All Nippon', 'ANA'] });
L('APJ', 'Peach', WHITE, '#d7007f', [['disc', '#ffffff']]);
L('KAL', 'Korean Air', '#9fcfec', '#9fcfec', [['disc', '#c60c30', '#1f3f99']]);
L('AAR', 'Asiana Airlines', WHITE, '#ffffff', [['stripes', '#8b2a3e', '#e7b21b']]);
L('JNA', 'Jin Air', WHITE, '#a6cf38', [['disc', '#ffffff']]);
L('AIC', 'Air India', WHITE, '#a5162c', [['bird', '#c69a3f']]);
L('AXB', 'Air India Express', WHITE, '#ff6b00', [['bird', '#ffffff']]);
L('IGO', 'IndiGo', WHITE, '#001b94', [['stripes', '#ffffff']]);
L('SEJ', 'SpiceJet', WHITE, '#e3171d', [['disc', '#ffc20e']]);
L('ALK', 'SriLankan Airlines', WHITE, '#1c3f94', [['bird', '#e2a03f']]);

// --- Middle East and Africa ---------------------------------------------------------------
L('QTR', 'Qatar Airways', '#eeeeee', '#5c0632', [['bird', '#d4d4d4']]);
L('UAE', 'Emirates', WHITE, '#ffffff', [['flag', '#d71a21', '#00843d']], { winglet: '#d71a21' });
L('ETD', 'Etihad Airways', '#ece8e0', '#b08d57', [['stripes', '#7a5b3a']]);
L('SVA', 'Saudia', WHITE, '#0b7a3e', [['bird', '#d8c79c']]);
L('FDB', 'flydubai', WHITE, '#1a3e6e', [['split', '#f47b20']]);
L('ABY', 'Air Arabia', WHITE, '#e2231a', [['bird', '#ffffff']]);
L('GFA', 'Gulf Air', WHITE, '#ffffff', [['bird', '#c9a64b', '#7b2433']]);
L('OMA', 'Oman Air', WHITE, '#00a19a', [['disc', '#c7a34b']]);
L('THY', 'Turkish Airlines', WHITE, '#c70a0c', [
  ['disc', '#ffffff'],
  ['bird', '#c70a0c'],
]);
L('PGT', 'Pegasus', '#d9dde2', '#fdc300', [['split', '#e2001a']]);
L('ELY', 'El Al', WHITE, '#ffffff', [['stripes', '#14317e']]);
L('MSR', 'Egyptair', WHITE, '#003366', [['disc', '#d4a017']]);
L('ETH', 'Ethiopian Airlines', WHITE, '#008751', [['stripes', '#fcdd09', '#da121a']]);
L('KQA', 'Kenya Airways', WHITE, '#e3001b', [['disc', '#111111']]);
L('SAA', 'South African Airways', WHITE, '#002395', [['split', '#de3831']]);
L('RAM', 'Royal Air Maroc', WHITE, '#c8102e', [['star', '#006233']]);

// --- Europe -------------------------------------------------------------------------------
L('BAW', 'British Airways', WHITE, '#1b2e5c', [['stripes', '#ffffff', '#d1001c']], {
  also: ['SHT', 'CFE', 'EFW'],
});
L('VIR', 'Virgin Atlantic', WHITE, '#e10a0a', [['script', '#ffffff']], { engineBand: '#7b2a7e' });
L('EZY', 'easyJet', WHITE, '#ff6600', [['band', '#ffffff']], { also: ['EJU', 'EZS'], engine: '#ff6600' });
L('RYR', 'Ryanair', WHITE, '#073590', [['bird', '#f1c933']], { also: ['RUK', 'MAY', 'LDM', 'RYS'] });
L('WZZ', 'Wizz Air', WHITE, '#c6007e', [['split', '#2e1e6b']], { also: ['WUK', 'WAZ', 'WMT', 'WVL'] });
L(
  'DLH',
  'Lufthansa',
  WHITE,
  '#05164d',
  [
    ['ring', '#ffffff'],
    ['bird', '#ffffff'],
  ],
  { also: ['CLH', 'LHX', 'DLA'] },
);
L('SWR', 'Swiss', WHITE, '#e20613', [['cross', '#ffffff']], { also: ['EDW'] });
L('AUA', 'Austrian Airlines', WHITE, '#e30613', [['band', '#ffffff']]);
L('EWG', 'Eurowings', WHITE, '#8b1a5b', [['bird', '#ffffff']], { also: ['EWE'] });
L('BEL', 'Brussels Airlines', WHITE, '#002f5f', [['stripes', '#e1001a']]);
L('CFG', 'Condor', WHITE, '#ffb901', [['stripes', '#ffffff']]);
L('TOM', 'TUI', WHITE, '#70cbf4', [['disc', '#d40e14']], { also: ['TUI', 'JAF', 'TFL', 'TVS'] });
L('AFR', 'Air France', WHITE, '#ffffff', [['tri', '#002157', '#ed2939']], { also: ['HOP'] });
L('TVF', 'Transavia', WHITE, '#00d66c', [['band', '#ffffff']], { also: ['TRA'] });
L('KLM', 'KLM', '#00a1de', '#00a1de', [['disc', '#ffffff']], {
  also: ['KLC'],
  names: ['KLM', 'Royal Dutch Airlines'],
});
L('IBE', 'Iberia', WHITE, '#d7192d', [['split', '#ffcc00']], { also: ['IBS', 'ANE'] });
L('VLG', 'Vueling', WHITE, '#ffcc00', [['band', '#5a5a5a']]);
L('TAP', 'TAP Air Portugal', WHITE, '#00a651', [['split', '#e3001b']]);
L('ITY', 'ITA Airways', WHITE, '#1b3f94', [['band', '#ffffff']]);
L('SAS', 'SAS', '#f2f0e8', '#000c6e', [['band', '#ffffff']], {
  also: ['SZS', 'CMS'],
  names: ['Scandinavian Airlines', 'SAS'],
});
L('FIN', 'Finnair', WHITE, '#0b1560', [['band', '#ffffff']]);
L('NOZ', 'Norwegian', WHITE, '#ffffff', [['disc', '#3a4a5e']], {
  also: ['NAX', 'NSZ', 'IBK'],
  nose: '#d81939',
});
L('ICE', 'Icelandair', WHITE, '#003b7c', [['band', '#f7a800']]);
L('LOT', 'LOT Polish Airlines', WHITE, '#11397e', [['bird', '#ffffff']]);
L('AEE', 'Aegean', WHITE, '#003f7d', [['stripes', '#5eb6e4']]);
L('EIN', 'Aer Lingus', WHITE, '#006272', [['flower', '#7cc242']], { also: ['EUK'] });
L('AFL', 'Aeroflot', WHITE, '#ffffff', [['stripes', '#0039a6', '#d52b1e']]);
L('LGL', 'Luxair', WHITE, '#00a3e0', [['band', '#ffffff']]);
L('BTI', 'airBaltic', WHITE, '#c5d300', [['band', '#ffffff']]);

// --- The Americas -------------------------------------------------------------------------
L('UAL', 'United Airlines', WHITE, '#002244', [['globe', '#ffffff']], { engine: '#2a5caa' });
L('DAL', 'Delta Air Lines', WHITE, '#003268', [['split', '#c01933']]);
L('AAL', 'American Airlines', '#c6ccd4', '#0b3a75', [['stripes', '#ffffff', '#c30019']]);
L('SWA', 'Southwest Airlines', '#304cb2', '#304cb2', [
  ['split', '#c4161c'],
  ['band', '#ffbf27'],
]);
L('ASA', 'Alaska Airlines', WHITE, '#01426a', [['disc', '#ffffff']], { also: ['QXE'] });
L('JBU', 'JetBlue', WHITE, '#003876', [['stripes', '#0071ce']]);
L('NKS', 'Spirit Airlines', '#ffe600', '#ffe600', [['band', '#111111']], { engine: '#ffe600' });
L('FFT', 'Frontier Airlines', WHITE, '#00704a', [['bird', '#ffffff']], { engine: '#00704a' });
L('AAY', 'Allegiant Air', WHITE, '#f7941d', [['disc', '#ffd400']]);
L('HAL', 'Hawaiian Airlines', WHITE, '#4b1e74', [['flower', '#e5007e']]);
L('WJA', 'WestJet', WHITE, '#007a84', [['leaf', '#ffffff']], { also: ['WEN'] });
L('ACA', 'Air Canada', WHITE, '#111111', [['leaf', '#d22630']], { also: ['JZA', 'SKV'], engine: '#1a1a1a' });
L('ROU', 'Air Canada Rouge', WHITE, '#b2002d', [['leaf', '#ffffff']]);
L('TSC', 'Air Transat', WHITE, '#1b365d', [['star', '#3ab8e8']]);
L('AMX', 'Aeromexico', WHITE, '#0b2343', [['bird', '#ffffff']], { also: ['SLI'] });
L('VOI', 'Volaris', WHITE, '#a51b8a', [['band', '#ffffff']]);
L('LAN', 'LATAM', WHITE, '#1b0088', [['split', '#e8114b']], { also: ['TAM', 'LPE', 'LXP', 'ARE'] });
L('AVA', 'Avianca', WHITE, '#da291c', [['script', '#ffffff']]);
L('CMP', 'Copa Airlines', WHITE, '#0032a0', [['disc', '#c9a44d']]);
L('GLO', 'Gol', WHITE, '#ff6a00', [['disc', '#ffffff']]);
L('AZU', 'Azul', WHITE, '#1a3e90', [['stripes', '#0080d0']]);

// --- Cargo --------------------------------------------------------------------------------
L('FDX', 'FedEx', WHITE, '#4d148c', [['band', '#ff6200']], {
  nose: '#4d148c',
  names: ['FedEx', 'Federal Express'],
});
L('UPS', 'UPS', '#e9e3d6', '#351c15', [['disc', '#ffb500']], { names: ['United Parcel Service', 'UPS'] });
L('DHK', 'DHL', '#ffcc00', '#ffcc00', [['band', '#d40511']], {
  also: ['DHX', 'BCS', 'DAE', 'BDA'],
  names: ['DHL', 'European Air Transport'],
});
L('CLX', 'Cargolux', WHITE, '#d0021b', [['band', '#ffffff']]);
L('GTI', 'Atlas Air', WHITE, '#0a2240', [['globe', '#ffffff']]);

const BY_CODE = new Map<string, Livery>();
const BY_NAME: Array<[string, Livery]> = [];
for (const e of ENTRIES) {
  for (const c of e.codes) BY_CODE.set(c, e.livery);
  for (const n of e.names) BY_NAME.push([n.toUpperCase(), e.livery]);
}
BY_NAME.sort((a, b) => b[0].length - a[0].length);

export const MILITARY: Livery = {
  id: 'military',
  name: 'Military',
  body: '#7b8590',
  tail: '#6f7984',
  art: [],
  engine: '#6a737d',
  winglet: '#6f7984',
  wing: '#737d88',
  tailplane: '#737d88',
};

const GENERIC: Livery = {
  id: 'generic',
  name: 'Unknown operator',
  body: WHITE,
  tail: '#c3cad4',
  art: [],
  engine: ENGINE,
  winglet: '#c3cad4',
  wing: WING,
  tailplane: WING,
};

/** Private and general-aviation schemes: white with a coloured cheat stripe on the fin. */
const GA_STRIPES = ['#c8102e', '#1f4e9c', '#0f6b3b', '#7a1f3d', '#1d2733', '#d97706'];
const GA: Livery[] = GA_STRIPES.map((c, i) => ({
  ...GENERIC,
  id: `ga-${i}`,
  name: 'Private',
  tail: '#ffffff',
  art: [['band', c]],
  winglet: c,
}));

/** Airline code from an ICAO-style callsign such as `JST526` or `QFA12A`. */
export function callsignAirline(callsign?: string): string | undefined {
  const m = /^([A-Z]{3})\d/.exec((callsign ?? '').trim().toUpperCase());
  return m?.[1];
}

export function liveryByCode(code?: string): Livery | undefined {
  return code ? BY_CODE.get(code.toUpperCase()) : undefined;
}

function liveryByOperator(operator?: string): Livery | undefined {
  const op = (operator ?? '').toUpperCase().trim();
  if (!op) return undefined;
  for (const [name, livery] of BY_NAME) {
    if (op === name || op.startsWith(`${name} `)) return livery;
  }
  return undefined;
}

const hash = (s: string): number => {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
};

export interface LiveryInput {
  hex: string;
  callsign?: string;
  operator?: string;
  registration?: string;
  military?: boolean;
  cls: AircraftClass;
  /** Airline ICAO code from route or registry enrichment, when known. */
  airlineIcao?: string;
}

/** Picks the scheme for an aircraft: airline (callsign, enrichment, registry), military, or generic. */
export function liveryFor(a: LiveryInput): Livery {
  const airline =
    liveryByCode(callsignAirline(a.callsign)) ?? liveryByCode(a.airlineIcao) ?? liveryByOperator(a.operator);
  if (airline) return airline;
  if (a.military) return MILITARY;
  if (a.cls === 'light' || a.cls === 'bizjet' || a.cls === 'turboprop')
    return GA[hash(a.registration ?? a.hex) % GA.length]!;
  return GENERIC;
}

export const LIVERY_COUNT = ENTRIES.length;
