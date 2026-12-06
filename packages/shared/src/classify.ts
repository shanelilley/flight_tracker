import type { Aircraft } from './types';

export type AircraftClass =
  | 'widebody'
  | 'narrowbody'
  | 'regional'
  | 'turboprop'
  | 'bizjet'
  | 'light'
  | 'helicopter'
  | 'glider'
  | 'balloon'
  | 'drone'
  | 'fighter'
  | 'ground'
  | 'unknown';

const set = (s: string): Set<string> => new Set(s.split(/\s+/).filter(Boolean));

const HELICOPTERS = set(`
  A109 A119 A129 A139 A149 A169 A189 AS32 AS3B AS50 AS55 AS65 AS15 B06 B06T B05 B105 B12 B204 B205 B206 B212 B214
  B222 B230 B407 B412 B427 B429 B430 B47G B47J B505 B525 BK17 EC20 EC25 EC30 EC35 EC45 EC55 EC75 EC120 EC130 EC135
  EC145 EC155 EC175 EC225 EH10 EXPL H125 H130 H135 H145 H155 H160 H175 H215 H225 H269 H47 H500 H53 H53S H60 H64
  HUCO KA27 KA32 KA50 KA52 LAMA LYNX MD52 MD60 MI17 MI24 MI26 MI28 MI8 MI2 NH90 PUMA R22 R44 R66 S269 S300 S330
  S333 S61 S61R S64 S65C S70 S76 S92 SUCO TIGR UH1 UH1Y UH60 V22 WASP AW09 AW19 AW39 AW69 AW89 AW101 ALO2 ALO3 GAZL
  CABR ENST HU30 TH55 EN28 EN48
`);

const WIDEBODY = set(`
  A306 A30B A310 A332 A333 A337 A338 A339 A342 A343 A345 A346 A359 A35K A388 B741 B742 B743 B744 B748 B74D B74R
  B74S B752 B753 B762 B763 B764 B772 B773 B778 B779 B77L B77W B788 B789 B78X DC10 MD11 L101 IL86 IL96 A3ST BLCF
  C17 C5 C5M AN12 AN22 A124 A225 IL76 IL78 K35R KC10 E3TF E3CF E6 B52 B1 B2 A400 KC46 P8 E767 C135 R135
`);

const NARROWBODY = set(`
  A318 A319 A320 A321 A19N A20N A21N B712 B717 B721 B722 B731 B732 B733 B734 B735 B736 B737 B738 B739 B37M B38M
  B39M B3XM MD80 MD81 MD82 MD83 MD87 MD88 MD90 DC93 DC95 BCS1 BCS3 C919 T204 T154 YK42 F100 B461 B462 B463 RJ70
  RJ85 RJ1H
`);

const REGIONAL = set(`
  CRJ1 CRJ2 CRJ7 CRJ9 CRJX E135 E145 E35L E170 E75L E75S E190 E195 E290 E295 F70 SU95 AJ27 J328 E45X CRJ5
`);

const TURBOPROP = set(`
  AT43 AT44 AT45 AT46 AT72 AT73 AT75 AT76 ATP DH8A DH8B DH8C DH8D DHC6 DHC7 DHC4 DHC5 SF34 SB20 F50 F27 B190 JS31
  JS32 JS41 D228 D328 C208 C212 CN35 C295 PC12 BE20 BE30 B350 BE9L BE9T BE99 BE10 PAY1 PAY2 PAY3 PAY4 SW3 SW4 AN24
  AN26 AN28 AN30 AN32 L410 Y12 MA60 P180 TBM7 TBM8 TBM9 KODI C130 C30J P3 C27J E120 E110 SH33 SH36 C441 C425 MU2
  PC6T AT8T AT3T AT5T AT6T DHC3 G21 G73 CL2T CL415 CL41 PA46 M600 E314 PC21 PC9 T6 TUCA E312 PC7 F406 AN38 B200
  B300 SC7 N262 DC3T MA700 L610 IL114 TF50 Q400 IL18 AN72
`);

const BIZJET = set(`
  C25A C25B C25C C25M C500 C501 C510 C525 C526 C550 C551 C560 C56X C650 C680 C68A C700 C750 CL30 CL35 CL60 GLF2
  GLF3 GLF4 GLF5 GLF6 GL5T GL7T GL8T GLEX G150 G280 LJ23 LJ24 LJ25 LJ31 LJ35 LJ40 LJ45 LJ55 LJ60 LJ70 LJ75 LJ85
  F2TH F900 FA7X FA8X FA6X FA50 FA10 FA20 E50P E55P E545 E550 HDJT PC24 PRM1 H25A H25B H25C BE40 SF50 EA50 ASTR
  GALX WW24 G200 G100 CL64 GA5C GA6C GA7C GA8C SBR1 SBR2 MU30
`);

const FIGHTERS = set(`
  F15 F16 F18 F18S F22 F35 FA18 EUFI TORN RFAL HAWK T38 T45 F5 MIR2 MIRA GRIF A10 F14 F4 AV8B HAR JAGR SU27 SU30
  SU35 SU57 MG29 MG31 J10 J11 J20 JF17 L39 L159 M346 MB39 T50 KT1 K8 TEX2 T7
`);

const GLIDERS = set(`GLID ASK21 ASK13 DG80 DG1T DUOD LS8 ARCP NIMB VENT JANU DISC PUCH`);

/** ICAO type prefixes that are commonly light GA aircraft (singles and light twins). */
const LIGHT_PREFIXES = [
  'C15',
  'C17',
  'C18',
  'C20',
  'C21',
  'C30',
  'C31',
  'C33',
  'C34',
  'C40',
  'C42',
  'P28',
  'PA1',
  'PA2',
  'PA3',
  'PA4',
  'SR2',
  'DA4',
  'DA6',
  'DA2',
  'BE3',
  'BE5',
  'BE6',
  'BE7',
  'BE1',
  'M20',
  'RV',
  'TB',
  'AA5',
  'GLAS',
  'SLH',
  'SLG',
  'S22',
  'J3',
  'J5',
  'CH6',
  'CH7',
  'AT3',
  'EV97',
  'TECN',
  'GA8',
  'G58',
  'P68',
  'BN2',
  'C82',
  'COL',
  'CRUZ',
  'P92',
  'PIVI',
  'SAVG',
  'AR11',
];

export function classifyAircraft(
  ac: Pick<Aircraft, 'typeCode' | 'typeDesc' | 'category' | 'flags' | 'altBaroFt' | 'gsKt' | 'onGround'>,
): AircraftClass {
  const type = (ac.typeCode ?? '').toUpperCase();
  const desc = (ac.typeDesc ?? '').toUpperCase();
  const cat = (ac.category ?? '').toUpperCase();

  if (cat === 'C1' || cat === 'C2' || cat === 'C3' || type === 'GRND' || type === 'GND' || type === 'TWR')
    return 'ground';
  if (cat === 'A7' || HELICOPTERS.has(type) || /HELICOPTER|COPTER|ROTORCRAFT/.test(desc)) return 'helicopter';
  if (cat === 'B6' || /\bUAV\b|DRONE|UNMANNED/.test(desc)) return 'drone';
  if (cat === 'B2' || type === 'BALL' || /BALLOON|AIRSHIP/.test(desc)) return 'balloon';
  if (cat === 'B1' || GLIDERS.has(type) || /GLIDER|SAILPLANE/.test(desc)) return 'glider';
  if (FIGHTERS.has(type) || cat === 'A6') return 'fighter';
  if (WIDEBODY.has(type)) return 'widebody';
  if (NARROWBODY.has(type)) return 'narrowbody';
  if (REGIONAL.has(type)) return 'regional';
  if (TURBOPROP.has(type)) return 'turboprop';
  if (BIZJET.has(type)) return 'bizjet';
  if (cat === 'B4' || (type && LIGHT_PREFIXES.some((p) => type.startsWith(p)))) return 'light';

  // Fall back on the emitter category, then on kinematics.
  if (cat === 'A5') return 'widebody';
  if (cat === 'A4' || cat === 'A3') return 'narrowbody';
  if (cat === 'A2') return 'bizjet';
  if (cat === 'A1') return 'light';
  if (type) {
    if (/^(A3[3-8]|B7[4-8])/.test(type)) return 'widebody';
    if (/^(A3[12]|B73|A2[01])/.test(type)) return 'narrowbody';
  }
  const alt = ac.altBaroFt ?? 0;
  const gs = ac.gsKt ?? 0;
  if (!ac.onGround && alt > 20000 && gs > 300) return 'narrowbody';
  if (!ac.onGround && alt < 5000 && gs > 0 && gs < 140) return 'light';
  return 'unknown';
}

/** Relative display size by class / wake category (1 = typical narrowbody). */
export function classScale(cls: AircraftClass, typeCode?: string): number {
  if (typeCode === 'A388' || typeCode === 'A225' || typeCode === 'B748') return 1.45;
  switch (cls) {
    case 'widebody':
      return 1.3;
    case 'narrowbody':
      return 1;
    case 'regional':
      return 0.88;
    case 'turboprop':
      return 0.85;
    case 'bizjet':
      return 0.75;
    case 'fighter':
      return 0.8;
    case 'helicopter':
      return 0.78;
    case 'light':
    case 'glider':
      return 0.68;
    case 'balloon':
    case 'drone':
      return 0.6;
    case 'ground':
      return 0.5;
    default:
      return 0.85;
  }
}

export const CLASS_LABELS: Record<AircraftClass, string> = {
  widebody: 'Wide-body airliner',
  narrowbody: 'Narrow-body airliner',
  regional: 'Regional jet',
  turboprop: 'Turboprop',
  bizjet: 'Business jet',
  light: 'Light aircraft',
  helicopter: 'Helicopter',
  glider: 'Glider',
  balloon: 'Balloon / airship',
  drone: 'Drone / UAV',
  fighter: 'Fast jet',
  ground: 'Ground vehicle',
  unknown: 'Aircraft',
};

export const CATEGORY_LABELS: Record<string, string> = {
  A0: 'No category info',
  A1: 'Light (< 7 t)',
  A2: 'Small (7–34 t)',
  A3: 'Large (34–136 t)',
  A4: 'High-vortex large (B757)',
  A5: 'Heavy (> 136 t)',
  A6: 'High performance (> 5 g, > 400 kt)',
  A7: 'Rotorcraft',
  B0: 'No category info',
  B1: 'Glider / sailplane',
  B2: 'Lighter-than-air',
  B3: 'Parachutist / skydiver',
  B4: 'Ultralight / hang-glider',
  B6: 'Unmanned aerial vehicle',
  B7: 'Space / trans-atmospheric',
  C1: 'Emergency surface vehicle',
  C2: 'Service surface vehicle',
  C3: 'Point obstacle',
  C4: 'Cluster obstacle',
  C5: 'Line obstacle',
};

export const SOURCE_LABELS: Record<string, string> = {
  adsb: 'ADS-B',
  mlat: 'MLAT',
  tisb: 'TIS-B',
  adsr: 'ADS-R',
  modes: 'Mode S',
  other: 'Other',
};

/** Describes special squawk codes. Returns `undefined` for ordinary codes. */
export function squawkMeaning(squawk?: string): { label: string; emergency: boolean } | undefined {
  switch (squawk) {
    case '7500':
      return { label: 'Hijack / unlawful interference', emergency: true };
    case '7600':
      return { label: 'Radio failure', emergency: true };
    case '7700':
      return { label: 'General emergency', emergency: true };
    case '1200':
      return { label: 'VFR', emergency: false };
    case '7000':
      return { label: 'VFR (conspicuity)', emergency: false };
    case '2000':
      return { label: 'IFR, no assigned code', emergency: false };
    case '7777':
      return { label: 'Military interceptor', emergency: false };
    default:
      return undefined;
  }
}

export function isEmergency(ac: Pick<Aircraft, 'squawk' | 'emergency'>): boolean {
  if (ac.squawk && squawkMeaning(ac.squawk)?.emergency) return true;
  return !!ac.emergency && ac.emergency !== 'none';
}

const NAV_MODE_LABELS: Record<string, string> = {
  autopilot: 'Autopilot',
  vnav: 'VNAV',
  althold: 'Alt hold',
  approach: 'Approach',
  lnav: 'LNAV',
  tcas: 'TCAS',
};

export const navModeLabel = (m: string): string => NAV_MODE_LABELS[m] ?? m.toUpperCase();
