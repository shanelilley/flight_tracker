/**
 * Malaysia Airlines Flight 370 — a memorial easter egg.
 *
 * Sources: Malaysian ICAO Annex 13 Safety Investigation Report (2018), ATSB "The Operational Search for MH370"
 * (2017), CSIRO drift studies, Wikipedia and the press articles linked in {@link SOURCES}.
 *
 * Only the first ~100 minutes of the flight were observed (secondary radar, then military primary radar).
 * Everything after 18:22 UTC is a representative track that satisfies the seven Inmarsat satellite "handshake"
 * arcs; the true path and the resting place of the aircraft have never been found.
 */
import { bearingDeg, destinationPoint, EARTH_RADIUS_M, type LatLon } from '@flight-tracker/shared';

export type PathStatus = 'recorded' | 'radar' | 'reconstructed' | 'speculative';

export interface PathPoint extends LatLon {
  t: number;
  altFt: number;
  /** How the segment arriving at this point is known. */
  status: PathStatus;
}

export interface TimelineEvent {
  id: string;
  t: number;
  /** Displayed UTC time; approximate times carry a "~". */
  time: string;
  title: string;
  body: string;
  pos?: LatLon;
  tone?: 'accent' | 'warn' | 'danger';
}

export interface HandshakeArc {
  n: number;
  t: number;
  /** Small circle fitted to the published arc: centre and angular radius in degrees. */
  center: LatLon;
  radiusDeg: number;
  btoUs: number;
  bfoHz: string;
}

export interface Debris extends LatLon {
  item: string;
  place: string;
  date: string;
  status: 'confirmed' | 'almost certain';
}

export interface SearchArea {
  id: string;
  name: string;
  period: string;
  areaKm2: number;
  /** Latitude span along the 7th arc and the width of the band either side of it. */
  fromLat: number;
  toLat: number;
  insideNm: number;
  outsideNm: number;
  color: [number, number, number];
}

export interface Source {
  title: string;
  by: string;
  url: string;
}

/** UTC time on the night of 7–8 March 2014; hours before noon fall on the 8th. */
export const utc = (h: number, m: number, s = 0): number => Date.UTC(2014, 2, h < 12 ? 8 : 7, h, m, s);

export const KUL: LatLon = { lat: 2.7456, lon: 101.7099 };
export const IGARI: LatLon = { lat: 6.9367, lon: 103.585 };
export const LAST_RADAR: LatLon = { lat: 6.577655, lon: 96.340864 };
/** Inmarsat-3 F1 sub-satellite point (the satellite drifted slightly around 64.5°E during the night). */
export const SATELLITE: LatLon = { lat: 1.6, lon: 64.5 };
/** CSIRO 2017 drift-model "most likely" location, just outside the 7th arc. Never confirmed. */
export const WRECK: LatLon = { lat: -35.6, lon: 92.8 };

const P = (
  t: number,
  lat: number,
  lon: number,
  altFt: number,
  status: PathStatus = 'recorded',
): PathPoint => ({ t, lat, lon, altFt, status });

/** Key points of the flight; {@link FLIGHT_PATH} adds density. */
export const KEY_POINTS: PathPoint[] = [
  P(utc(16, 42), KUL.lat, KUL.lon, 0),
  P(utc(16, 43, 30), 2.8, 101.665, 2500),
  P(utc(16, 45, 30), 2.925, 101.7, 8000),
  P(utc(16, 50), 3.42, 102.01, 19000),
  P(utc(16, 56), 4.13, 102.42, 29000),
  P(utc(17, 1), 4.7, 102.75, 35000),
  P(utc(17, 7), 5.36, 103.01, 35000),
  P(utc(17, 19, 30), 6.85, 103.548, 35000),
  P(utc(17, 20, 31), IGARI.lat, IGARI.lon, 35000),
  P(utc(17, 21, 13), 6.99, 103.61, 35000),
  // Transponder off: military primary radar only, whose altitude readings were not reliable.
  P(utc(17, 21, 45), 7.035, 103.62, 35000, 'radar'),
  P(utc(17, 22, 20), 7.075, 103.585, 35000, 'radar'),
  P(utc(17, 23), 7.06, 103.51, 35000, 'radar'),
  P(utc(17, 23, 45), 6.99, 103.44, 35000, 'radar'),
  P(utc(17, 37), 6.17, 102.29, 35000, 'radar'),
  P(utc(17, 52), 5.22, 100.22, 35000, 'radar'),
  P(utc(18, 2), 5.68, 98.94, 35000, 'radar'),
  P(utc(18, 13), 6.1822, 97.5856, 35000, 'radar'),
  P(utc(18, 21), 6.521, 96.499, 35000, 'radar'),
  P(utc(18, 22, 12), LAST_RADAR.lat, LAST_RADAR.lon, 35000, 'radar'),
  // Beyond radar: a representative track through the seven satellite arcs.
  P(utc(18, 25, 27), 6.775, 95.934, 35000, 'reconstructed'),
  P(utc(18, 30), 7.05, 95.36, 35000, 'reconstructed'),
  P(utc(18, 31, 30), 7.1, 95.2, 35000, 'reconstructed'),
  P(utc(18, 33, 30), 7.02, 94.98, 35000, 'reconstructed'),
  P(utc(18, 35, 30), 6.75, 94.9, 35000, 'reconstructed'),
  P(utc(19, 41, 3), -1, 93.649, 35000, 'reconstructed'),
  P(utc(20, 41, 5), -8.5, 92.756, 35000, 'reconstructed'),
  P(utc(21, 41, 27), -16.3, 92.139, 35000, 'reconstructed'),
  P(utc(22, 41, 22), -24, 91.816, 35000, 'reconstructed'),
  P(utc(0, 11), -34.32, 92.474, 35000, 'reconstructed'),
  P(utc(0, 17, 30), -35.07, 92.39, 35000, 'reconstructed'),
  P(utc(0, 19, 29), -35.3, 92.364, 30000, 'reconstructed'),
  // Fuel exhaustion and the final descent: unknown.
  P(utc(0, 21), -35.45, 92.58, 14000, 'speculative'),
  P(utc(0, 22, 30), WRECK.lat, WRECK.lon, 0, 'speculative'),
];

export const START = KEY_POINTS[0]!.t;
export const END = KEY_POINTS[KEY_POINTS.length - 1]!.t;

export const HANDSHAKES: HandshakeArc[] = [
  {
    n: 1,
    t: utc(18, 25, 27),
    center: { lat: 1.55, lon: 64.45 },
    radiusDeg: 31.81,
    btoUs: 12520,
    bfoHz: '142',
  },
  {
    n: 2,
    t: utc(19, 41, 3),
    center: { lat: 1.65, lon: 64.4 },
    radiusDeg: 29.366,
    btoUs: 11500,
    bfoHz: '111',
  },
  {
    n: 3,
    t: utc(20, 41, 5),
    center: { lat: 1.55, lon: 64.4 },
    radiusDeg: 29.999,
    btoUs: 11740,
    bfoHz: '141',
  },
  {
    n: 4,
    t: utc(21, 41, 27),
    center: { lat: 1.35, lon: 64.45 },
    radiusDeg: 32.537,
    btoUs: 12780,
    bfoHz: '168',
  },
  {
    n: 5,
    t: utc(22, 41, 22),
    center: { lat: 1.1, lon: 64.4 },
    radiusDeg: 36.584,
    btoUs: 14540,
    bfoHz: '204',
  },
  { n: 6, t: utc(0, 11), center: { lat: 0.55, lon: 64.4 }, radiusDeg: 43.674, btoUs: 18040, bfoHz: '252' },
  {
    n: 7,
    t: utc(0, 19, 29),
    center: { lat: 0.45, lon: 64.4 },
    radiusDeg: 44.251,
    btoUs: 18400,
    bfoHz: '182 → −2',
  },
];

export const TIMELINE: TimelineEvent[] = [
  {
    id: 'takeoff',
    t: utc(16, 42),
    time: '16:42',
    title: 'Departure from Kuala Lumpur',
    body: 'MH370 takes off from runway 32R at 00:42 local time, bound for Beijing with 227 passengers and 12 crew.',
    pos: KUL,
    tone: 'accent',
  },
  {
    id: 'cruise',
    t: utc(17, 1),
    time: '17:01',
    title: 'Cruising at FL350',
    body: 'The Boeing 777 levels off at 35,000 ft, heading north-east towards the South China Sea.',
    pos: { lat: 4.7, lon: 102.75 },
  },
  {
    id: 'acars',
    t: utc(17, 7),
    time: '17:07',
    title: 'Last ACARS report',
    body: 'The final routine data-link report from the aircraft. The next one, due at 17:37, never arrives.',
    pos: { lat: 5.36, lon: 103.01 },
  },
  {
    id: 'goodnight',
    t: utc(17, 19, 30),
    time: '17:19:30',
    title: '“Good night Malaysian three seven zero”',
    body: 'The last words from the flight deck, acknowledging Kuala Lumpur air traffic control before the hand-off to Ho Chi Minh.',
    pos: { lat: 6.85, lon: 103.548 },
    tone: 'accent',
  },
  {
    id: 'igari',
    t: utc(17, 20, 31),
    time: '17:20:31',
    title: 'Passes waypoint IGARI',
    body: 'At the boundary between Malaysian and Vietnamese airspace. Ho Chi Minh controllers never make contact.',
    pos: IGARI,
  },
  {
    id: 'transponder',
    t: utc(17, 21, 13),
    time: '17:21:13',
    title: 'Transponder signal lost',
    body: 'MH370 vanishes from air traffic control screens. From here it is seen only by military primary radar.',
    pos: { lat: 6.99, lon: 103.61 },
    tone: 'danger',
  },
  {
    id: 'turnback',
    t: utc(17, 22, 20),
    time: '~17:22',
    title: 'Sharp turn back',
    body: 'Military radar shows the aircraft turning left and heading back south-west across the Malay Peninsula.',
    pos: { lat: 7.075, lon: 103.585 },
    tone: 'warn',
  },
  {
    id: 'kotabharu',
    t: utc(17, 37),
    time: '~17:37',
    title: 'Crosses the coast near Kota Bharu',
    body: 'The aircraft passes over north-eastern Peninsular Malaysia.',
    pos: { lat: 6.17, lon: 102.29 },
  },
  {
    id: 'penang',
    t: utc(17, 52),
    time: '~17:52',
    title: 'Passes south of Penang',
    body: 'It then turns north-west up the Strait of Malacca, past Pulau Perak, following airways towards VAMPI and MEKAR.',
    pos: { lat: 5.22, lon: 100.22 },
  },
  {
    id: 'lastradar',
    t: utc(18, 22, 12),
    time: '18:22:12',
    title: 'Last radar contact',
    body: '10 NM past waypoint MEKAR, about 200 NM north-west of Penang. Military radar loses the aircraft over the Andaman Sea.',
    pos: LAST_RADAR,
    tone: 'danger',
  },
  {
    id: 'hs1',
    t: utc(18, 25, 27),
    time: '18:25:27',
    title: 'Satellite log-on (handshake 1)',
    body: 'After more than an hour off the network, the satellite data unit reconnects to Inmarsat-3 F1. Seven such “handshakes” are all that remain of the next six hours.',
    pos: { lat: 6.775, lon: 95.934 },
    tone: 'accent',
  },
  {
    id: 'call1',
    t: utc(18, 39, 52),
    time: '18:39:52',
    title: 'Unanswered satellite call',
    body: 'A call from Malaysia Airlines to the cockpit goes unanswered. The frequency data suggest the aircraft has already turned south.',
  },
  {
    id: 'hs2',
    t: utc(19, 41, 3),
    time: '19:41–22:41',
    title: 'Hourly handshakes 2–5',
    body: 'Each handshake fixes only the distance from the satellite, placing the aircraft somewhere on an arc. Together they trace a flight deep into the southern Indian Ocean.',
    pos: { lat: -1, lon: 93.649 },
  },
  {
    id: 'beijing',
    t: utc(22, 30),
    time: '22:30',
    title: 'Due in Beijing',
    body: 'MH370 was scheduled to land in Beijing at 06:30 local time. Families gathered at the airport, waiting.',
    pos: { lat: -23.1, lon: 91.85 },
  },
  {
    id: 'call2',
    t: utc(23, 13, 58),
    time: '23:13:58',
    title: 'Second unanswered call',
    body: 'Another call from the ground goes unanswered.',
  },
  {
    id: 'hs6',
    t: utc(0, 11),
    time: '00:11:00',
    title: 'Handshake 6',
    body: 'The last complete exchange with the satellite. The aircraft is still flying, close to the end of its fuel.',
    pos: { lat: -34.32, lon: 92.474 },
  },
  {
    id: 'hs7',
    t: utc(0, 19, 29),
    time: '00:19:29',
    title: 'The 7th arc',
    body: 'A final, aircraft-initiated log-on, consistent with power returning briefly after both engines flamed out. Frequency data at 00:19:37 indicate a rapid descent. MH370 is believed to have come down close to this arc.',
    pos: { lat: -35.3, lon: 92.364 },
    tone: 'danger',
  },
  {
    id: 'end',
    t: utc(0, 22, 30),
    time: '~00:20+',
    title: 'Lost in the southern Indian Ocean',
    body: 'Most likely resting place from debris-drift modelling (CSIRO, 2017): 35.6°S 92.8°E. Despite the largest search in aviation history, the main wreckage has never been found.',
    pos: WRECK,
    tone: 'danger',
  },
];

export const NATIONALITIES: Array<{ iso: string; name: string; count: number }> = [
  { iso: 'cn', name: 'China', count: 153 },
  { iso: 'my', name: 'Malaysia', count: 50 },
  { iso: 'id', name: 'Indonesia', count: 7 },
  { iso: 'au', name: 'Australia', count: 6 },
  { iso: 'in', name: 'India', count: 5 },
  { iso: 'fr', name: 'France', count: 4 },
  { iso: 'us', name: 'United States', count: 3 },
  { iso: 'ir', name: 'Iran', count: 2 },
  { iso: 'ua', name: 'Ukraine', count: 2 },
  { iso: 'ca', name: 'Canada', count: 2 },
  { iso: 'nz', name: 'New Zealand', count: 2 },
  { iso: 'nl', name: 'Netherlands', count: 1 },
  { iso: 'ru', name: 'Russia', count: 1 },
  { iso: 'tw', name: 'Taiwan', count: 1 },
];

export const FACTS: Array<{ label: string; value: string; sub: string }> = [
  { label: 'Flight', value: 'MH370', sub: 'Callsign “Malaysian 370”' },
  { label: 'Date', value: '8 Mar 2014', sub: '00:42 local departure' },
  { label: 'Route', value: 'KUL → PEK', sub: 'Kuala Lumpur → Beijing' },
  { label: 'Aircraft', value: 'Boeing 777-200ER', sub: '9M-MRO · MSN 28420' },
  { label: 'Engines', value: '2 × Trent 892', sub: 'Rolls-Royce' },
  { label: 'On board', value: '239 souls', sub: '227 passengers · 12 crew' },
];

export const DEBRIS: Debris[] = [
  {
    item: 'Right flaperon',
    place: 'Saint-André, Réunion',
    date: '29 Jul 2015',
    status: 'confirmed',
    lat: -20.94,
    lon: 55.65,
  },
  {
    item: 'Left outboard flap section',
    place: 'Mauritius',
    date: '10 May 2016',
    status: 'confirmed',
    lat: -20.0255,
    lon: 57.7016,
  },
  {
    item: 'Right outboard flap section',
    place: 'Pemba Island, Tanzania',
    date: '20 Jun 2016',
    status: 'confirmed',
    lat: -5.169,
    lon: 39.799,
  },
  {
    item: 'Flap track fairing segment',
    place: 'Daghatane, Mozambique',
    date: '27 Dec 2015',
    status: 'almost certain',
    lat: -25.044,
    lon: 33.641,
  },
  {
    item: '“NO STEP” stabiliser panel',
    place: 'Vilankulo, Mozambique',
    date: '27 Feb 2016',
    status: 'almost certain',
    lat: -21.998,
    lon: 35.317,
  },
  {
    item: 'Engine cowling (Rolls-Royce stencil)',
    place: 'Mossel Bay, South Africa',
    date: '22 Mar 2016',
    status: 'almost certain',
    lat: -34.183,
    lon: 22.154,
  },
  {
    item: 'Door R1 closet panel',
    place: 'Rodrigues',
    date: '30 Mar 2016',
    status: 'almost certain',
    lat: -19.709,
    lon: 63.443,
  },
];

export const SEARCH_AREAS: SearchArea[] = [
  {
    id: 'atsb',
    name: 'ATSB-led underwater search',
    period: 'Oct 2014 – Jan 2017',
    areaKm2: 120_000,
    fromLat: -32.9,
    toLat: -39.4,
    insideNm: 40,
    outsideNm: 40,
    color: [56, 189, 248],
  },
  {
    id: 'oi2018',
    name: 'Ocean Infinity',
    period: 'Jan – Jun 2018',
    areaKm2: 112_000,
    fromLat: -25,
    toLat: -35.6,
    insideNm: 22,
    outsideNm: 25,
    color: [167, 139, 250],
  },
  {
    id: 'oi2025',
    name: 'Ocean Infinity (renewed)',
    period: '2025 – 2027',
    areaKm2: 15_000,
    fromLat: -33,
    toLat: -36.2,
    insideNm: 14,
    outsideNm: 22,
    color: [52, 211, 153],
  },
];

export const AFTERMATH: Array<{ date: string; text: string }> = [
  { date: '8 Mar 2014', text: 'Search begins in the South China Sea and Gulf of Thailand.' },
  {
    date: '15 Mar 2014',
    text: 'Malaysia reveals the radar and satellite evidence: the flight was deliberately diverted. The search moves to two vast corridors.',
  },
  {
    date: '24 Mar 2014',
    text: 'Prime Minister Najib Razak announces that the flight “ended in the southern Indian Ocean”.',
  },
  {
    date: 'Oct 2014',
    text: 'Deep-sea sonar search of the seabed along the 7th arc begins, led by Australia with Malaysia and China.',
  },
  {
    date: '29 Jan 2015',
    text: 'Malaysia officially declares MH370 an accident; all 239 people aboard are presumed to have lost their lives.',
  },
  { date: '29 Jul 2015', text: 'A flaperon washes ashore on Réunion — the first confirmed piece of MH370.' },
  {
    date: '17 Jan 2017',
    text: 'The 120,000 km² underwater search is suspended without finding the aircraft.',
  },
  {
    date: '3 Oct 2017',
    text: 'ATSB final report: it is “almost inconceivable and certainly societally unacceptable … for a large commercial aircraft to be missing”.',
  },
  {
    date: 'Jan 2018',
    text: 'Ocean Infinity searches a further 112,000 km² on a “no find, no fee” basis. Nothing is found.',
  },
  {
    date: '30 Jul 2018',
    text: 'Malaysian Safety Investigation Report: the cause cannot be determined without the wreckage.',
  },
  {
    date: 'Feb 2025',
    text: 'Ocean Infinity returns under a new “no find, no fee” contract to search 15,000 km² of seabed.',
  },
  {
    date: 'Dec 2026',
    text: 'With the contract extended to June 2027, the search resumes in the remaining high-probability area.',
  },
];

export const LEGACY: string[] = [
  'Underwater locator beacons on flight recorders now transmit for 90 days instead of 30.',
  'Cockpit voice recorders on new airliners must keep 25 hours of audio instead of 2.',
  'ICAO’s Global Aeronautical Distress & Safety System requires airliners over remote oceans to report their position at least every 15 minutes.',
  'The seabed surveys charted vast areas of previously unmapped ocean floor and found two 19th-century shipwrecks.',
];

export const SOURCES: Source[] = [
  {
    title: 'Malaysia Airlines Flight 370',
    by: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Malaysia_Airlines_Flight_370',
  },
  {
    title: 'Search for Malaysia Airlines Flight 370',
    by: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Search_for_Malaysia_Airlines_Flight_370',
  },
  {
    title: 'Analysis of MH370 satellite communications',
    by: 'Wikipedia',
    url: 'https://en.wikipedia.org/wiki/Analysis_of_Malaysia_Airlines_Flight_370_satellite_communications',
  },
  {
    title: 'Safety Investigation Report (2018)',
    by: 'Malaysian ICAO Annex 13 Safety Investigation Team',
    url: 'https://mh370.mot.gov.my/MH370SafetyInvestigationReport.pdf',
  },
  {
    title: 'The Operational Search for MH370 — final report',
    by: 'Australian Transport Safety Bureau',
    url: 'https://www.atsb.gov.au/media/5773565/operational-search-for-mh370_final_3oct2017.pdf',
  },
  { title: 'MH370 search and investigation', by: 'ATSB', url: 'https://www.atsb.gov.au/mh370' },
  {
    title: 'The search for MH370 and ocean surface drift — Part III',
    by: 'CSIRO',
    url: 'https://www.atsb.gov.au/media/5773371/mh370_csiro-ocean-drift-iiil.pdf',
  },
  {
    title: 'Official MH370 information site',
    by: 'Government of Malaysia',
    url: 'http://www.mh370.gov.my/index.php/en/',
  },
  {
    title: 'Missing flight MH370: a visual guide to the debris',
    by: 'The Guardian',
    url: 'https://www.theguardian.com/world/ng-interactive/2017/jan/17/missing-flight-mh370-a-visual-guide-to-the-parts-and-debris-found-so-far',
  },
  {
    title: 'Who were the passengers on board?',
    by: 'BBC News',
    url: 'https://www.bbc.co.uk/news/world-asia-26503469',
  },
  {
    title: 'Search for MH370 resumes',
    by: 'BBC News',
    url: 'https://www.bbc.com/news/articles/cmz9d05ypvzqo',
  },
  {
    title: 'Can underwater sound signals solve aviation’s greatest mystery?',
    by: 'The Conversation',
    url: 'https://theconversation.com/flight-mh370-can-underwater-sound-signals-solve-aviations-greatest-mystery-230264',
  },
  {
    title: 'MH370: what happened? On the Netflix documentary',
    by: 'The Guardian',
    url: 'https://www.theguardian.com/tv-and-radio/2023/mar/05/flight-mh370-what-happened-mystery-netflix-documentary',
  },
  { title: 'MH370 timeline', by: 'Aviation Week', url: 'https://aviationweek.com/MH370Timeline' },
  {
    title: 'Accident record: 9M-MRO',
    by: 'Aviation Safety Network',
    url: 'https://aviation-safety.net/database/record.php?id=20140308-0',
  },
  {
    title: 'Maps of the arcs, search areas and debris',
    by: 'mh370map.com',
    url: 'https://www.mh370map.com/',
  },
];

/** Labelled points along the observed part of the flight. */
export const WAYPOINTS: Array<LatLon & { name: string }> = [
  { ...KUL, name: 'Kuala Lumpur' },
  { ...IGARI, name: 'IGARI' },
  { lat: 6.17, lon: 102.29, name: 'Kota Bharu' },
  { lat: 5.39, lon: 100.3, name: 'Penang' },
  { lat: 6.1822, lon: 97.5856, name: 'VAMPI' },
  { lat: 6.521, lon: 96.499, name: 'MEKAR' },
  { ...LAST_RADAR, name: 'Last radar 18:22' },
];

// --- Trigger -----------------------------------------------------------------------------------

/** "easter egg MH370", forgiving about case, spacing and hyphens. */
export function isMh370EasterEgg(text: string): boolean {
  return /^\s*easter[\s-]*egg[\s:,-]*(?:mh|mas)[\s-]*370\s*$/i.test(text);
}

// --- Geometry ----------------------------------------------------------------------------------

const RAD = Math.PI / 180;
const DEG_M = EARTH_RADIUS_M * RAD;

export function angularDistanceDeg(a: LatLon, b: LatLon): number {
  const c =
    Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.cos((b.lon - a.lon) * RAD);
  return Math.acos(Math.max(-1, Math.min(1, c))) / RAD;
}

/** Points on a small circle (a satellite arc), sweeping from bearing `from` to `to` around its centre. */
export function smallCircle(
  center: LatLon,
  radiusDeg: number,
  from = 0,
  to = 180,
  stepDeg = 0.5,
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / stepDeg));
  for (let i = 0; i <= n; i++) {
    const p = destinationPoint(center, from + ((to - from) * i) / n, radiusDeg * DEG_M);
    out.push([p.lon, p.lat]);
  }
  return out;
}

/**
 * The part of a satellite arc between two latitudes on its southern sweep, shifted `offsetNm` outwards
 * (negative moves it towards the satellite). Search areas are drawn as wide strips along it.
 */
export function arcSegment(
  arc: Pick<HandshakeArc, 'center' | 'radiusDeg'>,
  fromLat: number,
  toLat: number,
  offsetNm = 0,
): Array<[number, number]> {
  const lo = Math.min(fromLat, toLat);
  const hi = Math.max(fromLat, toLat);
  const out: Array<[number, number]> = [];
  for (let b = 60; b <= 200; b += 0.1) {
    const onArc = destinationPoint(arc.center, b, arc.radiusDeg * DEG_M);
    if (onArc.lat < lo || onArc.lat > hi) {
      if (out.length) break;
      continue;
    }
    const p = destinationPoint(arc.center, b, arc.radiusDeg * DEG_M + offsetNm * 1852);
    out.push([p.lon, p.lat]);
  }
  return out;
}

/** Subdivides key points so long legs render as smooth curves on the globe. */
export function densify(points: PathPoint[], maxStepDeg = 0.25): PathPoint[] {
  const out: PathPoint[] = [points[0]!];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const n = Math.max(1, Math.ceil(angularDistanceDeg(a, b) / maxStepDeg));
    for (let k = 1; k <= n; k++) {
      const f = k / n;
      out.push({
        t: a.t + (b.t - a.t) * f,
        lat: a.lat + (b.lat - a.lat) * f,
        lon: a.lon + (b.lon - a.lon) * f,
        altFt: a.altFt + (b.altFt - a.altFt) * f,
        status: b.status,
      });
    }
  }
  return out;
}

export const FLIGHT_PATH: PathPoint[] = densify(KEY_POINTS);

export interface Sample extends LatLon {
  t: number;
  altFt: number;
  trackDeg: number;
  status: PathStatus;
  /** Index of the last path point at or before `t`. */
  index: number;
}

/** Interpolated position, altitude and heading at time `t`, clamped to the flight. */
export function sampleAt(t: number, path: PathPoint[] = FLIGHT_PATH): Sample {
  const tt = Math.max(path[0]!.t, Math.min(path[path.length - 1]!.t, t));
  let lo = 0;
  let hi = path.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (path[mid]!.t <= tt) lo = mid;
    else hi = mid;
  }
  const a = path[lo]!;
  const b = path[hi]!;
  const f = b.t === a.t ? 0 : (tt - a.t) / (b.t - a.t);
  return {
    t: tt,
    lat: a.lat + (b.lat - a.lat) * f,
    lon: a.lon + (b.lon - a.lon) * f,
    altFt: a.altFt + (b.altFt - a.altFt) * f,
    trackDeg: bearingDeg(a, b),
    status: b.status,
    index: lo,
  };
}

export function phaseAt(t: number): string {
  if (t < utc(17, 1)) return 'Climbing out of Kuala Lumpur';
  if (t < utc(17, 21, 13)) return 'Cruising towards Beijing';
  if (t < utc(18, 22, 12)) return 'Transponder off · tracked by military radar';
  if (t < utc(0, 19, 29)) return 'Beyond radar · reconstructed from satellite data';
  return 'Fuel exhaustion & final descent · unknown';
}

export const STATUS_LABEL: Record<PathStatus, string> = {
  recorded: 'Air traffic control radar',
  radar: 'Military primary radar',
  reconstructed: 'Reconstructed from satellite arcs',
  speculative: 'Final descent (speculative)',
};

const pad2 = (n: number) => String(n).padStart(2, '0');

/** "17:21:13 UTC" or "17:21 UTC". */
export function formatUtc(t: number, seconds = false): string {
  const d = new Date(t);
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}${seconds ? `:${pad2(d.getUTCSeconds())}` : ''} UTC`;
}

/** Local time in Kuala Lumpur (UTC+8). */
export function formatMyt(t: number): string {
  const d = new Date(t + 8 * 3_600_000);
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())} MYT`;
}
