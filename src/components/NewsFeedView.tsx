import { useEffect, useRef } from 'react';
import { AlertCircle, ArrowRight, Loader2, RefreshCw } from 'lucide-react';
import type { LanguageFilter, Story } from '../types/story';
import { LangTag } from './LangTag';
import { WriterBadge } from './WriterBadge';

interface NewsFeedViewProps {
  stories: Story[];
  activeLangFilter: LanguageFilter;
  isInitialLoading: boolean;
  isLoadingMore: boolean;
  isRefreshing: boolean;
  hasMore: boolean;
  errorMessage: string | null;
  onChangeLangFilter: (lang: LanguageFilter) => void;
  onOpenSummary: (storyId: number) => void;
  onLoadMore: () => void;
  onRefresh: () => void;
  onRetry: () => void;
}

const LANGUAGE_FILTERS: LanguageFilter[] = ['All', 'EN', 'BM', 'ZH'];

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

export function NewsFeedView({
  stories,
  activeLangFilter,
  isInitialLoading,
  isLoadingMore,
  isRefreshing,
  hasMore,
  errorMessage,
  onChangeLangFilter,
  onOpenSummary,
  onLoadMore,
  onRefresh,
  onRetry,
}: NewsFeedViewProps) {
  const sentinelRef = useRef<HTMLDivElement>(null);

  const filteredStories =
    activeLangFilter === 'All'
      ? stories
      : stories.filter((story) => story.lang === activeLangFilter);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    if (isInitialLoading || isLoadingMore || !hasMore || Boolean(errorMessage)) return;
    if (filteredStories.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const [entry] = entries;
        if (entry?.isIntersecting) {
          onLoadMore();
        }
      },
      {
        root: null,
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
    onLoadMore,
  ]);

  return (
    <section aria-labelledby="editorial-wire-heading" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            id="editorial-wire-heading"
            className="font-display text-[24px] leading-[32px] font-semibold tracking-[-0.015em] text-on-surface"
          >
            Editorial Wire
          </h1>
          <p className="text-[13px] leading-[20px] text-on-surface-variant mt-0.5">
            Live Malaysian newsroom curation across EN, BM, and ZH sources.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start sm:self-auto">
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
            {LANGUAGE_FILTERS.map((lang) => {
              const isActive = activeLangFilter === lang;
              return (
                <button
                  key={lang}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => onChangeLangFilter(lang)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] leading-[16px] font-medium whitespace-nowrap shrink-0 transition-all duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-secondary ${
                    isActive
                      ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {lang}
                </button>
              );
            })}
          </div>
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
            No live stories loaded for {activeLangFilter} yet.
          </p>
          <button
            type="button"
            onClick={onLoadMore}
            className="inline-flex items-center px-4 py-2 rounded-xl bg-primary-container text-on-primary text-[13px] leading-[20px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
          >
            Fetch {activeLangFilter} Stories
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredStories.map((story) => (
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
              className="group bg-surface-container-lowest border border-outline-variant rounded-xl p-5 hover:bg-surface-container-low transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[12px] leading-[16px] font-semibold text-on-surface">
                    {story.source}
                  </span>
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
                  {story.trendTopic && (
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

                <div>
                  <WriterBadge writer={story.claimedBy} />
                </div>
              </div>

              <h2 className="font-display text-[16px] leading-[24px] font-semibold text-on-surface group-hover:text-secondary transition-colors mb-1.5">
                {story.headline}
              </h2>

              <p className="text-[13px] leading-[20px] text-on-surface-variant line-clamp-1 mb-4">
                {story.preview}
              </p>

              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenSummary(story.id);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-[12px] leading-[16px] font-medium text-on-surface hover:bg-surface-container-high transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Read Summary</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          ))}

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
