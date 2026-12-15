import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, Globe, X } from 'lucide-react';
import type { Story } from '../types/story';
import { LangTag } from './LangTag';

interface OriginalSourceModalProps {
  story: Story | null;
  onClose: () => void;
}

export function OriginalSourceModal({ story, onClose }: OriginalSourceModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setCopied(false);
  }, [story?.id]);

  useEffect(() => {
    if (!story) return;
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onClose();
      }
    }
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [story, onClose]);

  if (!story) return null;

  const handleCopyHeadline = async () => {
    try {
      await navigator.clipboard.writeText(
        `${story.originalHeadline}\n— ${story.source} (${story.sourceUrl ?? story.sourceDomain})`
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="original-source-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-surface-container-lowest border border-outline-variant rounded-xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant bg-surface-container-low">
          <div className="flex items-center gap-2.5 min-w-0">
            <Globe className="w-4 h-4 text-secondary shrink-0" aria-hidden="true" />
            <span className="text-[13px] leading-[20px] font-semibold text-on-surface truncate">
              {story.source}
            </span>
            <span aria-hidden="true" className="text-outline-variant">
              ·
            </span>
            <span className="font-mono text-[12px] leading-[16px] text-on-surface-variant truncate">
              {story.sourceDomain}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close original source preview"
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <LangTag label={story.langLabel} />
            <span className="text-[12px] leading-[16px] text-on-surface-variant tabular-nums">
              {story.publishedTimestamp}
            </span>
          </div>

          <div className="space-y-2">
            <span className="block text-[11px] leading-[14px] font-medium tracking-[0.02em] text-on-surface-variant uppercase">
              Original Wire Dispatch
            </span>
            <h2
              id="original-source-modal-title"
              className="font-display text-[20px] leading-[28px] font-semibold text-on-surface"
            >
              {story.originalHeadline}
            </h2>
          </div>

          <div className="bg-background border border-outline-variant rounded-xl p-4 space-y-3">
            {story.originalExcerpt.map((paragraph, index) => (
              <p key={index} className="text-[14px] leading-[22px] text-on-surface">
                {paragraph}
              </p>
            ))}
          </div>

          {story.clusterSources && story.clusterSources.length > 1 && (
            <div className="space-y-1.5">
              <span className="block text-[11px] leading-[14px] font-medium tracking-[0.02em] text-on-surface-variant uppercase">
                Other Outlets Covering This Story
              </span>
              <div className="flex flex-wrap gap-2">
                {story.clusterSources.slice(1).map((src, idx) =>
                  src.sourceUrl ? (
                    <a
                      key={`${src.source}-${idx}`}
                      href={src.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-surface-container-low border border-outline-variant text-[12px] leading-[16px] font-medium text-secondary hover:bg-surface-container transition-colors"
                    >
                      <span>{src.source}</span>
                      <ExternalLink className="w-3 h-3" aria-hidden="true" />
                    </a>
                  ) : (
                    <span
                      key={`${src.source}-${idx}`}
                      className="inline-flex items-center px-2.5 py-1 rounded-lg bg-surface-container-low border border-outline-variant text-[12px] leading-[16px] font-medium text-on-surface-variant"
                    >
                      {src.source}
                    </span>
                  )
                )}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-outline-variant">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyHeadline}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-low border border-outline-variant text-[12px] leading-[16px] font-medium text-on-surface hover:bg-surface-container transition-colors whitespace-nowrap cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />
                    <span>Copied Citation</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Citation</span>
                  </>
                )}
              </button>

              {story.sourceUrl && (
                <a
                  href={story.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-[12px] leading-[16px] font-medium text-secondary hover:bg-surface-container-low transition-colors whitespace-nowrap"
                >
                  <span>Open Live Article</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-primary-container text-on-primary text-[13px] leading-[20px] font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
