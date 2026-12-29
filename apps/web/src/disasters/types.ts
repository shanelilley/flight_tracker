/**
 * Shared types for the "Decade of Disasters" feature.
 *
 * Every record here is hand-researched from official investigation reports and the press articles linked in
 * each disaster's {@link Disaster.sources}. Figures follow the published final reports where they exist;
 * events still under investigation carry {@link Disaster.status} = 'ongoing'.
 *
 * The type vocabulary intentionally mirrors the MH370 memorial's `PathPoint` and `TimelineEvent` so the
 * replay machinery can be shared between the memorial and these briefings.
 */
import type { LatLon } from '@flight-tracker/shared';

export type PathStatus = 'recorded' | 'radar' | 'reconstructed' | 'speculative';

export interface PathPoint extends LatLon {
  /** Epoch ms, UTC. Must be non-decreasing along a path. */
  t: number;
  altFt: number;
  /** How the segment arriving at this point is known. */
  status: PathStatus;
}

export interface TimelineEvent {
  id: string;
  t: number;
  /** Displayed local time; approximate times carry a "~". */
  time: string;
  title: string;
  body: string;
  pos?: LatLon;
  tone?: 'accent' | 'warn' | 'danger';
}

/** A line of narration timed to the replay clock. */
export interface NarrationCue {
  t: number;
  text: string;
  /** Optional speaker label for the subtitle bar. */
  speaker?: string;
}

export interface Source {
  title: string;
  by: string;
  url: string;
}

export type CauseClass =
  | 'maintenance'
  | 'pilot'
  | 'automation'
  | 'environment'
  | 'external'
  | 'design'
  | 'atc'
  | 'unknown';

export const CAUSE_LABELS: Record<CauseClass, string> = {
  maintenance: 'Maintenance',
  pilot: 'Crew action',
  automation: 'Automation',
  environment: 'Environment',
  external: 'External event',
  design: 'Design',
  atc: 'Air traffic control',
  unknown: 'Under investigation',
};

export interface Nationality {
  iso: string;
  name: string;
  count: number;
}

export interface Disaster {
  id: string;
  /** Flight number as commonly written, e.g. "Lion Air JT610". */
  flight: string;
  /** Extra search triggers accepted by {@link matchDisaster} beyond the flight number and date. */
  aliases: string[];
  date: string;
  /** Local date of the event. */
  localDate: string;
  aircraftType: string;
  operator: string;
  origin: { name: string; code: string; pos: LatLon };
  destination: { name: string; code: string; pos: LatLon };
  fatalities: number;
  /** Ground deaths included in `fatalities` (default 0). */
  groundFatalities?: number;
  occupants: number;
  causeClass: CauseClass;
  /** One-paragraph summary shown on the index card. */
  summary: string;
  /** Findings of the investigation, one per bullet. */
  findings: string[];
  /** Safety recommendations or aftermath that followed. */
  aftermath: string[];
  status: 'final' | 'ongoing';
  nationalities: Nationality[];
  path: PathPoint[];
  timeline: TimelineEvent[];
  narration: NarrationCue[];
  sources: Source[];
}

/** UTC epoch ms for a date and time on the event's local date. */
export const utcMs = (
  year: number,
  month1: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
): number => Date.UTC(year, month1 - 1, day, hour, minute, second);

/** Local-time clock string ("13:35", with optional seconds). */
export const clock = (h: number, m: number, s?: number): string =>
  s !== undefined
    ? `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

/** Path-point shorthand for curated data modules. */
export const P = (t: number, lat: number, lon: number, altFt: number, status: PathStatus = 'recorded'): PathPoint => ({
  t,
  lat,
  lon,
  altFt,
  status,
});