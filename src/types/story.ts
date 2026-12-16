export type LanguageCode = 'EN' | 'BM' | 'ZH' | 'TA';
export type LanguageFilter = 'All' | LanguageCode;
export type BeatCategory =
  | 'Travel'
  | 'Tech'
  | 'Economy'
  | 'Entertainment'
  | 'Crime'
  | 'Politics'
  | 'Reddit';
export type BeatFilter = 'All Beats' | BeatCategory;
export type ViewMode = 'feed' | 'summary' | 'claimed';

export interface ClusterSource {
  source: string;
  sourceDomain: string;
  sourceUrl?: string;
  headline: string;
  lang: LanguageCode;
  time: string;
}

export interface Story {
  id: number;
  headline: string;
  preview: string;
  source: string;
  sourceDomain: string;
  sourceUrl?: string;
  lang: LanguageCode;
  langLabel: string;
  time: string;
  trendTopic?: string;
  beat?: BeatCategory;
  clusterSources?: ClusterSource[];
  isHeatingUp?: boolean;
  velocityReason?: string;
  claimedBy: string | null;
  claimedAt: string | null;
  bullets: [string, string, string];
  originalHeadline: string;
  originalExcerpt: string[];
  publishedTimestamp: string;
}
