import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Check, Cloud, Copy } from 'lucide-react';
import type { Story } from '../types/story';
import { LangTag } from './LangTag';
import { WriterBadge } from './WriterBadge';

interface ClaimedStoriesViewProps {
  stories: Story[];
  isSignedIn: boolean;
  isSigningIn: boolean;
  onSignIn: () => void;
  onOpenSummary: (storyId: number) => void;
  onCopyPitch: (story: Story) => void;
  onUnclaim: (storyId: number) => void;
  onBrowseFeed: () => void;
}

export function ClaimedStoriesView({
  stories,
  isSignedIn,
  isSigningIn,
  onSignIn,
  onOpenSummary,
  onCopyPitch,
  onUnclaim,
  onBrowseFeed,
}: ClaimedStoriesViewProps) {
  const [copiedStoryId, setCopiedStoryId] = useState<number | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyClick = (story: Story) => {
    onCopyPitch(story);
    setCopiedStoryId(story.id);
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedStoryId(null);
    }, 2000);
  };
  const claimedStories = stories.filter((story) => Boolean(story.claimedBy));
  const uniqueWriters = new Set(claimedStories.map((story) => story.claimedBy)).size;

  const claimWord = claimedStories.length === 1 ? 'claim' : 'claims';
  const writerWord = uniqueWriters === 1 ? 'writer' : 'writers';

  return (
    <section aria-labelledby="claimed-stories-heading" className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h1
            id="claimed-stories-heading"
            className="font-display text-[24px] leading-[32px] font-semibold tracking-[-0.015em] text-on-surface"
          >
            Claimed Stories
          </h1>
          <p className="text-[13px] leading-[20px] text-on-surface-variant mt-0.5 tabular-nums">
            {claimedStories.length} active {claimWord} across {uniqueWriters} {writerWord}
          </p>
        </div>
      </div>

      {!isSignedIn && (
        <div className="bg-surface-container-low border border-outline-variant rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Cloud className="w-4 h-4 text-secondary shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-[13px] leading-[20px] text-on-surface-variant">
              Sign in with Google to save and sync your claimed stories across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignIn}
            disabled={isSigningIn}
            className="px-3.5 py-1.5 rounded-lg bg-primary-container text-on-primary text-[12px] leading-[16px] font-medium hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 self-start sm:self-center cursor-pointer"
          >
            {isSigningIn ? 'Signing in...' : 'Sign in with Google'}
          </button>
        </div>
      )}

      {claimedStories.length === 0 ? (
        <div className="bg-surface-container-lowest border border-outline-variant rounded-xl p-8 text-center space-y-3">
          <p className="font-display text-[16px] leading-[24px] font-semibold text-on-surface">
            No claimed stories
          </p>
          <p className="text-[13px] leading-[20px] text-on-surface-variant">
            Head over to All News and click Claim on any story to enter your name or initials.
          </p>
          <div className="pt-1">
            <button
              type="button"
              onClick={onBrowseFeed}
              className="px-4 py-2 rounded-xl bg-primary-container text-on-primary text-[13px] leading-[20px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              Browse All News
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {claimedStories.map((story) => (
            <article
              key={story.id}
              className="bg-surface-container-lowest border border-outline-variant rounded-xl p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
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
                    Claimed {story.claimedAt}
                  </span>
                </div>

                <div>
                  <WriterBadge writer={story.claimedBy} />
                </div>
              </div>

              <h2 className="font-display text-[16px] leading-[24px] font-semibold text-on-surface">
                {story.headline}
              </h2>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenSummary(story.id)}
                  className="inline-flex items-center gap-1 text-[12px] leading-[16px] font-medium text-secondary hover:underline whitespace-nowrap cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
                >
                  <span>View Summary</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyClick(story)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-[12px] leading-[16px] font-medium text-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
                  >
                    {copiedStoryId === story.id ? (
                      <Check className="w-3.5 h-3.5 text-secondary shrink-0" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-on-surface-variant shrink-0" aria-hidden="true" />
                    )}
                    <span>Copy Pitch for Google Chat</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onUnclaim(story.id)}
                    className="px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-[12px] leading-[16px] font-medium text-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
                  >
                    Unclaim
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
