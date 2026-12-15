export type LanguageCode = 'EN' | 'BM' | 'ZH';
export type LanguageFilter = 'All' | LanguageCode;
export type WriterName = 'Senior Writer' | 'Mayvin' | 'Wanxiang';
export type ViewMode = 'feed' | 'summary' | 'claimed';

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
  claimedBy: WriterName | null;
  claimedAt: string | null;
  bullets: [string, string, string];
  originalHeadline: string;
  originalExcerpt: string[];
  publishedTimestamp: string;
}
