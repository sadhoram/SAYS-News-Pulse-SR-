import { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import type { Story } from '../types/story';

interface ClaimStoryModalProps {
  story: Story | null;
  defaultClaimant: string;
  onConfirm: (storyId: number, claimant: string) => void;
  onClose: () => void;
}

export function ClaimStoryModal({
  story,
  defaultClaimant,
  onConfirm,
  onClose,
}: ClaimStoryModalProps) {
  const [claimant, setClaimant] = useState(defaultClaimant);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!story) return;
    setClaimant(defaultClaimant);
    setError('');
    const id = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 10);
    return () => window.clearTimeout(id);
  }, [story, defaultClaimant]);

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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = claimant.trim();
    if (!trimmed) {
      setError('Please enter your name or initials.');
      inputRef.current?.focus();
      return;
    }
    onConfirm(story.id, trimmed);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="claim-story-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-on-surface/40 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant bg-surface-container-low">
          <h2
            id="claim-story-modal-title"
            className="font-display text-[16px] leading-[24px] font-semibold text-on-surface"
          >
            Claim Story
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close claim dialog"
            className="p-1.5 rounded-lg text-on-surface-variant hover:text-on-surface hover:bg-surface-container transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <p className="text-[13px] leading-[20px] text-on-surface-variant line-clamp-2">
            {story.headline}
          </p>

          <div className="space-y-2">
            <label
              htmlFor="claimant-input"
              className="block text-[13px] leading-[20px] font-medium text-on-surface"
            >
              Your name or initials
            </label>
            <input
              ref={inputRef}
              id="claimant-input"
              type="text"
              maxLength={32}
              value={claimant}
              onChange={(e) => {
                setClaimant(e.target.value);
                if (error) setError('');
              }}
              placeholder="e.g. Aiman or AK"
              className="w-full px-3.5 py-2.5 rounded-xl bg-background border border-outline-variant text-[14px] leading-[20px] text-on-surface placeholder:text-outline focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20"
            />
            {error && (
              <p className="text-[12px] leading-[16px] text-error font-medium">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-outline-variant">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-surface-container-lowest border border-outline-variant text-[13px] leading-[20px] font-medium text-on-surface hover:bg-surface-container-low transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-primary-container text-on-primary text-[13px] leading-[20px] font-medium hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer"
            >
              Confirm Claim
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
