import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Newspaper,
} from 'lucide-react';
import type { Story } from '../types/story';
import { resolveOriginalSourceUrl } from '../utils/googleChatPitch';
import { HeatingUpBadge } from './HeatingUpBadge';
import { LangTag } from './LangTag';
import { WriterBadge } from './WriterBadge';

interface StorySummaryViewProps {
  story: Story | null;
  embedded?: boolean;
  onBack: () => void;
  onRequestClaim: (story: Story) => void;
  onUnclaim: (storyId: number) => void;
  onOpenOriginalSource: (story: Story) => void;
  onCopyPitch: (story: Story) => void;
}

export function StorySummaryView({
  story,
  embedded = false,
  onBack,
  onRequestClaim,
  onUnclaim,
  onOpenOriginalSource,
  onCopyPitch,
}: StorySummaryViewProps) {
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    setCopiedId(null);
  }, [story?.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  if (!story) {
    return (
      <section
        aria-label="Story summary reading pane"
        className="h-full min-h-[420px] bg-surface-container-lowest border border-outline-variant rounded-xl p-8 flex flex-col items-center justify-center text-center"
      >
        <div className="w-11 h-11 rounded-xl bg-surface-container-low border border-outline-variant flex items-center justify-center mb-4">
          <Newspaper className="w-5 h-5 text-secondary" aria-hidden="true" />
        </div>
        <h2 className="font-display text-[17px] leading-[24px] font-semibold text-on-surface">
          Select a headline to read its translated summary
        </h2>
        <p className="text-[13px] leading-[20px] text-on-surface-variant mt-1.5 max-w-sm">
          Click any story card on the left to inspect its 3-bullet English briefing, original source link, and claim controls.
        </p>
      </section>
    );
  }

  const isCopied = copiedId === story.id;
  const originalSourceUrl = resolveOriginalSourceUrl(story);

  const handleCopyClick = () => {
    onCopyPitch(story);
    setCopiedId(story.id);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedId(null);
    }, 2000);
  };

  return (
    <section aria-labelledby="summary-headline" className="space-y-4">
      <div className={embedded ? 'lg:hidden' : undefined}>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-[14px] leading-[20px] font-medium text-on-surface-variant hover:text-on-surface transition-colors whitespace-nowrap cursor-pointer rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to All News</span>
        </button>
      </div>

      <article className="bg-surface-container-lowest border border-outline-variant rounded-xl p-6 sm:p-7 space-y-6">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-surface-container-low border border-outline-variant text-[12px] leading-[16px] font-semibold text-on-surface whitespace-nowrap">
              {story.source}
            </span>
            <LangTag label={story.langLabel} />
            {story.beat && (
              <span className="px-2 py-0.5 rounded-md bg-surface-container-low text-[11px] leading-[16px] font-medium text-on-surface-variant whitespace-nowrap">
                {story.beat}
              </span>
            )}
            <span className="text-[12px] leading-[16px] font-medium text-on-surface-variant tabular-nums">
              {story.time}
            </span>
            {story.publishedTimestamp && (
              <span className="text-[12px] leading-[16px] text-on-surface-variant/80 tabular-nums">
                · {story.publishedTimestamp}
              </span>
            )}
            {story.isHeatingUp && (
              <HeatingUpBadge reason={story.velocityReason} />
            )}
          </div>

          <h1
            id="summary-headline"
            className="font-display text-[22px] sm:text-[24px] leading-[30px] sm:leading-[32px] font-semibold tracking-[-0.015em] text-on-surface text-balance"
          >
            {story.headline}
          </h1>
        </div>

        {/* 3-Bullet English Summary Card */}
        <div className="bg-surface-container-low border border-outline-variant rounded-xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-[12px] leading-[16px] text-on-surface font-semibold uppercase tracking-wider">
            <FileText className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
            <span>English Summary</span>
          </div>
          <ul className="space-y-2.5 text-[14px] leading-[22px] text-on-surface list-disc pl-5">
            {story.bullets.map((bullet, index) => (
              <li key={index}>{bullet}</li>
            ))}
          </ul>
        </div>

        {/* Muted Original Headline & Source Link Box */}
        <div className="bg-background border border-outline-variant rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <span className="block text-[11px] leading-[14px] font-medium tracking-[0.02em] text-on-surface-variant uppercase">
              Original Headline ({story.source})
            </span>
            <p className="text-[13px] leading-[20px] text-on-surface font-medium">
              {story.originalHeadline}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0 self-start sm:self-center">
            {originalSourceUrl && (
              <a
                href={originalSourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[12px] leading-[16px] font-medium text-secondary hover:underline whitespace-nowrap rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
              >
                <span>Open Original Link</span>
                <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}
            <button
              type="button"
              onClick={() => onOpenOriginalSource(story)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface-container-lowest border border-outline-variant text-[12px] leading-[16px] font-medium text-on-surface hover:bg-surface-container-low whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
            >
              <span>Inspect Excerpt</span>
            </button>
          </div>
        </div>

        {story.clusterSources && story.clusterSources.length > 1 && (
          <div className="bg-surface-container-low border border-outline-variant rounded-xl p-4 space-y-2.5">
            <span className="block text-[11px] leading-[14px] font-semibold tracking-[0.02em] text-on-surface-variant uppercase tabular-nums">
              Sources in This Cluster ({story.clusterSources.length})
            </span>
            <ul className="divide-y divide-outline-variant/60">
              {story.clusterSources.map((src, idx) => (
                <li
                  key={`${src.source}-${idx}`}
                  className="py-2 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 text-[12px] leading-[16px]">
                      <span className="font-semibold text-on-surface">{src.source}</span>
                      <span aria-hidden="true" className="text-outline-variant">
                        •
                      </span>
                      <span className="text-on-surface-variant">{src.lang}</span>
                      <span aria-hidden="true" className="text-outline-variant">
                        •
                      </span>
                      <span className="text-on-surface-variant tabular-nums">{src.time}</span>
                    </div>
                    <p className="text-[13px] leading-[18px] text-on-surface-variant truncate">
                      {src.headline}
                    </p>
                  </div>
                  {src.sourceUrl && (
                    <a
                      href={src.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[12px] leading-[16px] font-medium text-secondary hover:underline whitespace-nowrap shrink-0 self-start sm:self-center"
                    >
                      <span>Read</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Action Footer */}
        {!story.claimedBy ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-6 border-t border-outline-variant">
            <div className="flex items-center gap-2 text-[13px] leading-[20px] text-on-surface-variant">
              <span aria-hidden="true" className="w-2 h-2 rounded-full bg-outline shrink-0" />
              <span>Unclaimed — Ready for assignment</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-[13px] leading-[20px] font-medium hover:bg-surface-container-low active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
              >
                {isCopied ? (
                  <Check className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
                )}
                <span>Copy Pitch for Google Chat</span>
              </button>
              <button
                type="button"
                onClick={() => onRequestClaim(story)}
                className="px-4 py-2 rounded-xl bg-primary-container text-on-primary text-[14px] leading-[20px] font-medium hover:opacity-90 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
              >
                Claim Story
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-6 border-t border-outline-variant">
            <div className="flex items-center gap-2.5 flex-wrap">
              <span className="text-[13px] leading-[20px] text-on-surface-variant">
                Claimed by
              </span>
              <WriterBadge writer={story.claimedBy} />
              <span className="text-[13px] leading-[20px] text-on-surface-variant tabular-nums">
                ({story.claimedAt})
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyClick}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-[13px] leading-[20px] font-medium hover:bg-surface-container-low active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
              >
                {isCopied ? (
                  <Check className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4 text-on-surface-variant shrink-0" aria-hidden="true" />
                )}
                <span>Copy Pitch for Google Chat</span>
              </button>
              <button
                type="button"
                onClick={() => onUnclaim(story.id)}
                className="px-4 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-on-surface text-[14px] leading-[20px] font-medium hover:bg-surface-container-low active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
              >
                Unclaim Story
              </button>
            </div>
          </div>
        )}
      </article>
    </section>
  );
}
