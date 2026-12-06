import type { Aircraft, AreaSubscription } from '@flight-tracker/shared';

export interface ProviderInfo {
  id: string;
  name: string;
  url: string;
  /** Text shown in the attribution bar. */
  attribution: string;
}

export interface LiveProvider {
  readonly info: ProviderInfo;
  /** Fastest allowed request spacing for this source. */
  readonly minIntervalMs: number;
  readonly maxRadiusNm: number;
  /** Requests (or credits) available per 24 h, if the source is metered. */
  dailyQuota(): number | undefined;
  /** Fraction of the daily quota kept back for enrichment requests (e.g. traces). */
  readonly reserveFraction: number;
  /** Quota cost of polling the given area. */
  cost(area: AreaSubscription): number;
  /** True when optional credentials are present (affects limits, not availability). */
  isConfigured(): boolean;
  fetchArea(area: AreaSubscription, signal?: AbortSignal): Promise<Aircraft[]>;
}
