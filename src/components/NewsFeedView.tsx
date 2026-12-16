import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Clock,
  Flame,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { BeatFilter, LanguageFilter, Story } from '../types/story';
import { HeatingUpBadge } from './HeatingUpBadge';
import { LangTag } from './LangTag';
import { WriterBadge } from './WriterBadge';

interface NewsFeedViewProps {
  stories: Story[];
  selectedStoryId?: number | null;
  scrollContainerRef?: RefObject<HTMLDivElement | null>;
  activeLangFilter: LanguageFilter;
  activeBeatFilter: BeatFilter;
  heatingUpOnly: boolean;
  autoRefreshEnabled: boolean;
  nextRefreshAt: number;
  searchQuery: string;
  isInitialLoading: boolean;
  isLoadingMore: boolean;
  isRefreshing: boolean;
  hasMore: boolean;
  errorMessage: string | null;
  onChangeLangFilter: (lang: LanguageFilter) => void;
  onChangeBeatFilter: (beat: BeatFilter) => void;
  onToggleHeatingUpOnly: () => void;
  onToggleAutoRefresh: () => void;
  onChangeSearchQuery: (query: string) => void;
  onSubmitSearch: () => void;
  onClearFilters: () => void;
  onOpenSummary: (storyId: number) => void;
  onRequestClaim: (story: Story) => void;
  onLoadMore: () => void;
  onRefresh: () => void;
  onRetry: () => void;
}

const LANGUAGE_FILTERS: Array<{ value: LanguageFilter; label: string }> = [
  { value: 'All', label: 'All' },
  { value: 'EN', label: 'EN' },
  { value: 'BM', label: 'BM' },
  { value: 'ZH', label: 'ZH' },
  { value: 'TA', label: 'Tamil' },
];

const BEAT_FILTERS: BeatFilter[] = [
  'All Beats',
  'Travel',
  'Tech',
  'Economy',
  'Entertainment',
  'Crime',
  'Politics',
  'Reddit',
];

function StorySkeletonCard() {
  return (
    <div
      aria-hidden="true"
      className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-3 animate-pulse"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="h-4 w-24 rounded bg-surface-container" />
          <div className="h-5 w-20 rounded-full bg-surface-container-low" />
          <div className="h-4 w-16 rounded bg-surface-container-low" />
        </div>
      </div>
      <div className="h-5 w-4/5 rounded bg-surface-container" />
      <div className="h-4 w-full rounded bg-surface-container-low" />
      <div className="flex justify-end pt-1">
        <div className="h-8 w-28 rounded-lg bg-surface-container-low" />
      </div>
    </div>
  );
}

function storyMatchesSearch(story: Story, queryTerms: string[]): boolean {
  if (queryTerms.length === 0) return true;
  const clusterText = (story.clusterSources ?? [])
    .map((cs) => `${cs.source} ${cs.headline}`)
    .join(' ');
  const searchableText = [
    story.headline,
    story.preview,
    story.originalHeadline,
    story.source,
    story.trendTopic ?? '',
    story.beat ?? '',
    clusterText,
    ...story.bullets,
  ]
    .join(' ')
    .toLowerCase();

  return queryTerms.every((term) => searchableText.includes(term));
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function NewsFeedView({
  stories,
  selectedStoryId = null,
  scrollContainerRef,
  activeLangFilter,
  activeBeatFilter,
  heatingUpOnly,
  autoRefreshEnabled,
  nextRefreshAt,
  searchQuery,
  isInitialLoading,
  isLoadingMore,
  isRefreshing,
  hasMore,
  errorMessage,
  onChangeLangFilter,
  onChangeBeatFilter,
  onToggleHeatingUpOnly,
  onToggleAutoRefresh,
  onChangeSearchQuery,
  onSubmitSearch,
  onClearFilters,
  onOpenSummary,
  onRequestClaim,
  onLoadMore,
  onRefresh,
  onRetry,
}: NewsFeedViewProps) {
  const sentinelRef = useRef<HTMLDivElement>(null);
  const [nowTick, setNowTick] = useState<number>(() => Date.now());
  const [isDesktopSplit, setIsDesktopSplit] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(min-width: 1024px)').matches
      : false
  );

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const handleChange = () => setIsDesktopSplit(mq.matches);
    handleChange();
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  useEffect(() => {
    if (!autoRefreshEnabled) return;
    setNowTick(Date.now());
    const id = window.setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [autoRefreshEnabled, nextRefreshAt]);

  const countdownLabel = formatCountdown(nextRefreshAt - nowTick);

  const trimmedQuery = searchQuery.trim();
  const queryTerms = useMemo(
    () =>
      trimmedQuery
        .toLowerCase()
        .split(/\s+/)
        .filter((term) => term.length > 0),
    [trimmedQuery]
  );

  const matchingBaseStories = useMemo(() => {
    return stories.filter((story) => {
      if (activeLangFilter !== 'All' && story.lang !== activeLangFilter) {
        return false;
      }
      if (activeBeatFilter !== 'All Beats' && story.beat !== activeBeatFilter) {
        return false;
      }
      return storyMatchesSearch(story, queryTerms);
    });
  }, [stories, activeLangFilter, activeBeatFilter, queryTerms]);

  const heatingUpCount = useMemo(
    () => matchingBaseStories.filter((story) => Boolean(story.isHeatingUp)).length,
    [matchingBaseStories]
  );

  const filteredStories = useMemo(() => {
    if (!heatingUpOnly) return matchingBaseStories;
    return matchingBaseStories.filter((story) => Boolean(story.isHeatingUp));
  }, [matchingBaseStories, heatingUpOnly]);

  const hasActiveFilters =
    activeLangFilter !== 'All' ||
    activeBeatFilter !== 'All Beats' ||
    heatingUpOnly ||
    trimmedQuery.length > 0;

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    if (isInitialLoading || isLoadingMore || !hasMore || Boolean(errorMessage)) return;
    if (filteredStories.length === 0) return;

    const scrollRoot =
      isDesktopSplit && scrollContainerRef?.current
        ? scrollContainerRef.current
        : null;

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry?.isIntersecting) {
          onLoadMore();
        }
      },
      {
        root: scrollRoot,
        rootMargin: '320px 0px',
        threshold: 0.01,
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    isInitialLoading,
    isLoadingMore,
    hasMore,
    errorMessage,
    filteredStories.length,
    isDesktopSplit,
    scrollContainerRef,
    onLoadMore,
  ]);

  return (
    <section aria-labelledby="editorial-wire-heading" className="space-y-4">
      <div className="space-y-3">
        <div>
          <h1
            id="editorial-wire-heading"
            className="font-display text-[22px] sm:text-[24px] leading-[30px] sm:leading-[32px] font-semibold tracking-[-0.015em] text-on-surface"
          >
            Editorial Wire
          </h1>
          <p className="text-[13px] leading-[20px] text-on-surface-variant mt-0.5">
            Live Malaysian newsroom curation from the last 24 hours across EN, BM, ZH, and Tamil sources.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={heatingUpOnly}
            onClick={onToggleHeatingUpOnly}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-[12px] leading-[16px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600 ${
              heatingUpOnly
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-surface-container-lowest border-outline-variant text-on-surface hover:bg-surface-container-low'
            }`}
          >
            <Flame
              className={`w-3.5 h-3.5 ${
                heatingUpOnly ? 'text-amber-600' : 'text-amber-600/85'
              }`}
              aria-hidden="true"
            />
            <span>Heating Up Only</span>
            {heatingUpCount > 0 && (
              <span
                className={`tabular-nums text-[11px] font-semibold ${
                  heatingUpOnly ? 'text-amber-800' : 'text-on-surface-variant'
                }`}
              >
                ({heatingUpCount})
              </span>
            )}
          </button>

          <button
            type="button"
            aria-pressed={autoRefreshEnabled}
            onClick={onToggleAutoRefresh}
            title={
              autoRefreshEnabled
                ? 'Auto-refreshing tabs every 5 minutes (click to pause)'
                : 'Auto-refresh paused (click to enable 5-minute refresh)'
            }
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-[12px] leading-[16px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
              autoRefreshEnabled
                ? 'bg-surface-container-low border-outline-variant text-on-surface hover:bg-surface-container'
                : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low'
            }`}
          >
            <Clock
              className={`w-3.5 h-3.5 ${
                autoRefreshEnabled ? 'text-secondary' : 'text-on-surface-variant'
              }`}
              aria-hidden="true"
            />
            <span>{autoRefreshEnabled ? 'Auto 5m' : 'Auto Off'}</span>
            {autoRefreshEnabled && (
              <span className="tabular-nums text-[11px] font-semibold text-on-surface-variant">
                {countdownLabel}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onRefresh}
            disabled={isInitialLoading || isRefreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-[12px] leading-[16px] font-medium text-on-surface hover:bg-surface-container-low disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-on-surface-variant ${
                isRefreshing ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            />
            <span>{isRefreshing ? 'Refreshing' : 'Refresh'}</span>
          </button>

          <div
            role="group"
            aria-label="Language filter"
            className="inline-flex p-1 rounded-xl bg-surface-container-low border border-outline-variant"
          >
            {LANGUAGE_FILTERS.map(({ value, label }) => {
              const isActive = activeLangFilter === value;
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onChangeLangFilter(value)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] leading-[16px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-secondary ${
                    isActive
                      ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Keyword Search & Quick Beat Filters */}
      <div className="space-y-3">
        <form
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            onSubmitSearch();
          }}
          className="relative flex items-center"
        >
          <Search
            className="w-4 h-4 text-on-surface-variant absolute left-3.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onChangeSearchQuery(e.target.value)}
            placeholder="Track keywords, developing stories, or outlets (e.g. MRT, Ringgit, viral)..."
            aria-label="Search Malaysian news wire"
            className="w-full pl-10 pr-24 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant text-[13px] leading-[20px] text-on-surface placeholder:text-on-surface-variant/70 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-secondary transition-colors [&::-webkit-search-cancel-button]:hidden"
          />
          <div className="absolute right-2 flex items-center gap-1">
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => onChangeSearchQuery('')}
                aria-label="Clear search query"
                className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-secondary"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
            <button
              type="submit"
              disabled={trimmedQuery.length === 0 || isInitialLoading}
              className="px-2.5 py-1 rounded-lg bg-surface-container-low border border-outline-variant text-[12px] leading-[16px] font-medium text-on-surface hover:bg-surface-container disabled:opacity-45 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-secondary"
            >
              Search
            </button>
          </div>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Beat filter"
            className="flex flex-wrap items-center gap-1.5"
          >
            {BEAT_FILTERS.map((beat) => {
              const isActive = activeBeatFilter === beat;
              return (
                <button
                  key={beat}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onChangeBeatFilter(beat)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] leading-[16px] font-medium whitespace-nowrap shrink-0 border transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-secondary ${
                    isActive
                      ? 'bg-primary-container text-on-primary border-primary-container'
                      : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:text-on-surface hover:bg-surface-container-low'
                  }`}
                >
                  {beat}
                </button>
              );
            })}
          </div>

          {hasActiveFilters && (
            <div className="flex items-center gap-2.5 text-[12px] leading-[16px] text-on-surface-variant">
              <span className="tabular-nums">
                {filteredStories.length}{' '}
                {filteredStories.length === 1 ? 'story' : 'stories'}
              </span>
              <span aria-hidden="true" className="text-outline-variant">
                •
              </span>
              <button
                type="button"
                onClick={onClearFilters}
                className="font-medium text-secondary hover:underline whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-secondary"
              >
                Clear filters
              </button>
            </div>
          )}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="bg-error-container/50 border border-error/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 text-on-error-container">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <p className="text-[13px] leading-[20px] font-medium">{errorMessage}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="px-3.5 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-[12px] leading-[16px] font-medium text-on-surface hover:bg-surface-container-low whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {isInitialLoading && filteredStories.length === 0 ? (
        <div className="space-y-3" aria-busy="true" aria-label="Loading live Malaysian news">
          <StorySkeletonCard />
          <StorySkeletonCard />
          <StorySkeletonCard />
          <StorySkeletonCard />
        </div>
      ) : filteredStories.length === 0 && !errorMessage ? (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-8 text-center space-y-3">
          <p className="text-[14px] leading-[22px] text-on-surface-variant">
            {heatingUpOnly
              ? `No "Heating Up" stories matched right now${
                  activeBeatFilter !== 'All Beats' ? ` in ${activeBeatFilter}` : ''
                }.`
              : trimmedQuery
              ? `No live stories matched "${trimmedQuery}"${
                  activeBeatFilter !== 'All Beats' ? ` in ${activeBeatFilter}` : ''
                }.`
              : activeBeatFilter !== 'All Beats'
              ? `No live stories loaded for ${activeBeatFilter} yet.`
              : `No live stories loaded for ${
                  LANGUAGE_FILTERS.find((f) => f.value === activeLangFilter)?.label ??
                  activeLangFilter
                } yet.`}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {heatingUpOnly ? (
              <>
                <button
                  type="button"
                  onClick={onLoadMore}
                  className="inline-flex items-center px-4 py-2 rounded-xl bg-primary-container text-on-primary text-[13px] leading-[20px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
                >
                  Scan More Stories
                </button>
                <button
                  type="button"
                  onClick={onToggleHeatingUpOnly}
                  className="inline-flex items-center px-4 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-[13px] leading-[20px] font-medium hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Show All Stories
                </button>
              </>
            ) : trimmedQuery ? (
              <button
                type="button"
                onClick={onSubmitSearch}
                className="inline-flex items-center px-4 py-2 rounded-xl bg-primary-container text-on-primary text-[13px] leading-[20px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                Search Malaysian Web
              </button>
            ) : (
              <button
                type="button"
                onClick={onLoadMore}
                className="inline-flex items-center px-4 py-2 rounded-xl bg-primary-container text-on-primary text-[13px] leading-[20px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
              >
                {activeBeatFilter !== 'All Beats'
                  ? `Fetch ${activeBeatFilter} Stories`
                  : `Fetch ${
                      LANGUAGE_FILTERS.find((f) => f.value === activeLangFilter)
                        ?.label ?? activeLangFilter
                    } Stories`}
              </button>
            )}
            {hasActiveFilters && !heatingUpOnly && (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center px-4 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-[13px] leading-[20px] font-medium hover:bg-surface-container-low transition-colors cursor-pointer"
              >
                Clear Filters
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredStories.map((story) => {
            const isSelected = selectedStoryId === story.id;
            return (
            <article
              key={story.id}
              onClick={() => onOpenSummary(story.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onOpenSummary(story.id);
                }
              }}
              tabIndex={0}
              aria-current={isSelected ? 'true' : undefined}
              className={`group border rounded-xl p-4 sm:p-5 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                isSelected
                  ? 'bg-surface-container-low/80 border-secondary ring-1 ring-secondary/20'
                  : 'bg-surface-container-lowest border-outline-variant hover:bg-surface-container-low'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] leading-[16px] font-semibold text-on-surface">
                    {story.source}
                  </span>
                  {story.clusterSources && story.clusterSources.length > 1 && (
                    <span className="text-[12px] leading-[16px] font-medium text-secondary tabular-nums">
                      +{story.clusterSources.length - 1}{' '}
                      {story.clusterSources.length - 1 === 1 ? 'source' : 'sources'}
                    </span>
                  )}
                  <span aria-hidden="true" className="text-outline-variant">
                    •
                  </span>
                  <LangTag label={story.langLabel} />
                  <span aria-hidden="true" className="text-outline-variant">
                    •
                  </span>
                  <span className="text-[12px] leading-[16px] font-medium text-on-surface-variant tabular-nums">
                    {story.time}
                  </span>
                  {story.beat && (
                    <>
                      <span aria-hidden="true" className="text-outline-variant">
                        •
                      </span>
                      <span className="text-[12px] leading-[16px] font-medium text-on-surface-variant">
                        {story.beat}
                      </span>
                    </>
                  )}
                  {story.trendTopic && story.trendTopic !== story.beat && (
                    <>
                      <span aria-hidden="true" className="text-outline-variant">
                        •
                      </span>
                      <span className="text-[12px] leading-[16px] text-on-surface-variant">
                        {story.trendTopic}
                      </span>
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <WriterBadge writer={story.claimedBy} />
                  {story.isHeatingUp && (
                    <HeatingUpBadge reason={story.velocityReason} align="right" />
                  )}
                </div>
              </div>

              <h2 className="font-display text-[16px] leading-[24px] font-semibold text-on-surface group-hover:text-secondary transition-colors mb-1.5">
                {story.headline}
              </h2>

              <p className="text-[13px] leading-[20px] text-on-surface-variant line-clamp-1 mb-4">
                {story.preview}
              </p>

              <div className="flex items-center justify-end gap-2">
                {!story.claimedBy && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRequestClaim(story);
                    }}
                    className="inline-flex items-center px-3 py-1.5 rounded-lg bg-primary-container text-on-primary text-[12px] leading-[16px] font-medium hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Claim
                  </button>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenSummary(story.id);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] leading-[16px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-surface-container-lowest border-secondary/40 text-secondary'
                      : 'bg-surface-container-lowest border-outline-variant text-on-surface hover:bg-surface-container-high'
                  }`}
                >
                  <span>{isSelected ? 'Selected' : 'Read Summary'}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </article>
            );
          })}

          {/* Endless Scroll Sentinel */}
          <div ref={sentinelRef} className="h-2" aria-hidden="true" />

          {isLoadingMore && (
            <div className="space-y-3 pt-1" aria-live="polite">
              <div className="flex items-center justify-center gap-2 py-2 text-[13px] leading-[20px] text-on-surface-variant">
                <Loader2 className="w-4 h-4 animate-spin text-secondary" aria-hidden="true" />
                <span>Pulling more live Malaysian stories and trends...</span>
              </div>
              <StorySkeletonCard />
            </div>
          )}

          {!isLoadingMore && !isInitialLoading && filteredStories.length > 0 && (
            <div className="flex justify-center pt-2 pb-4">
              {hasMore ? (
                <button
                  type="button"
                  onClick={onLoadMore}
                  className="px-4 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-[13px] leading-[20px] font-medium text-on-surface-variant hover:text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
                >
                  Load More Stories
                </button>
              ) : (
                <p className="text-[12px] leading-[16px] text-on-surface-variant">
                  All current wire dispatches loaded — click Refresh to check for new updates.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
