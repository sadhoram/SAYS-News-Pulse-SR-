import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Check } from 'lucide-react';
import type { ViewMode, WriterName } from '../types/story';
import { WRITERS } from '../data/stories';

interface HeaderProps {
  currentView: ViewMode;
  claimedCount: number;
  activeWriter: WriterName;
  onSwitchView: (view: ViewMode) => void;
  onSelectWriter: (writer: WriterName) => void;
}

export function Header({
  currentView,
  claimedCount,
  activeWriter,
  onSwitchView,
  onSelectWriter,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const isFeedActive = currentView === 'feed' || currentView === 'summary';
  const isClaimedActive = currentView === 'claimed';

  return (
    <header className="sticky top-0 z-30 w-full bg-surface-container-lowest border-b border-outline-variant">
      <div className="flex justify-between items-center w-full max-w-7xl mx-auto px-4 sm:px-8 h-16 gap-6">
        <div className="flex items-center gap-8 h-full">
          <button
            type="button"
            onClick={() => onSwitchView('feed')}
            className="font-display text-[18px] leading-[26px] font-bold text-on-surface tracking-tight flex items-center gap-2.5 whitespace-nowrap shrink-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-secondary cursor-pointer"
          >
            <svg
              aria-hidden="true"
              width="18"
              height="18"
              viewBox="0 0 18 18"
              fill="none"
              className="shrink-0"
            >
              <rect width="18" height="18" rx="5" fill="#2170e4" />
              <path
                d="M3.5 9.5H6L7.5 5.5L10.5 12.5L12 9.5H14.5"
                stroke="#ffffff"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <span>SAYS News Pulse</span>
          </button>

          <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 h-16">
            <button
              type="button"
              onClick={() => onSwitchView('feed')}
              aria-current={isFeedActive ? 'page' : undefined}
              className={`h-full flex items-center text-[14px] leading-[20px] pb-1 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                isFeedActive
                  ? 'border-b-2 border-primary text-primary font-semibold'
                  : 'text-on-surface-variant font-medium hover:text-on-surface'
              }`}
            >
              All News
            </button>

            <button
              type="button"
              onClick={() => onSwitchView('claimed')}
              aria-current={isClaimedActive ? 'page' : undefined}
              className={`h-full flex items-center gap-2 text-[14px] leading-[20px] pb-1 whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary ${
                isClaimedActive
                  ? 'border-b-2 border-primary text-primary font-semibold'
                  : 'text-on-surface-variant font-medium hover:text-on-surface'
              }`}
            >
              <span>Claimed Stories</span>
              <span className="px-2 py-0.5 rounded-full bg-surface-container text-on-secondary-fixed-variant text-[11px] leading-[14px] font-semibold tabular-nums">
                {claimedCount}
              </span>
            </button>
          </nav>
        </div>

        <div className="relative flex items-center gap-3 shrink-0" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="listbox"
            aria-label={`Active writer: ${activeWriter}. Switch writer profile`}
            className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-container text-on-secondary-fixed text-[12px] leading-[16px] font-medium border border-secondary-fixed hover:bg-surface-container-high transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
          >
            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-secondary-container shrink-0" />
            <span>{activeWriter}</span>
            <ChevronDown className="w-3.5 h-3.5 text-on-secondary-fixed-variant" aria-hidden="true" />
          </button>

          {menuOpen && (
            <div
              role="listbox"
              aria-label="Select active writer"
              className="absolute right-0 top-full mt-2 w-48 bg-surface-container-lowest border border-outline-variant rounded-xl shadow-lg py-1.5 z-50"
            >
              <div className="px-3 py-1.5 text-[11px] leading-[14px] font-medium text-on-surface-variant border-b border-outline-variant/60">
                Active desk profile
              </div>
              {WRITERS.map((writer) => {
                const selected = writer === activeWriter;
                return (
                  <button
                    key={writer}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => {
                      onSelectWriter(writer);
                      setMenuOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 text-left text-[13px] leading-[20px] transition-colors cursor-pointer ${
                      selected
                        ? 'bg-surface-container-low text-on-surface font-semibold'
                        : 'text-on-surface-variant hover:bg-surface-container-low/60 hover:text-on-surface'
                    }`}
                  >
                    <span>{writer}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-secondary" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Mobile Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden flex border-t border-outline-variant px-4 bg-surface-container-lowest"
      >
        <button
          type="button"
          onClick={() => onSwitchView('feed')}
          aria-current={isFeedActive ? 'page' : undefined}
          className={`flex-1 py-2.5 text-center text-[12px] leading-[16px] whitespace-nowrap cursor-pointer ${
            isFeedActive
              ? 'border-b-2 border-primary text-primary font-semibold'
              : 'text-on-surface-variant font-medium'
          }`}
        >
          All News
        </button>

        <button
          type="button"
          onClick={() => onSwitchView('claimed')}
          aria-current={isClaimedActive ? 'page' : undefined}
          className={`flex-1 py-2.5 text-center text-[12px] leading-[16px] flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
            isClaimedActive
              ? 'border-b-2 border-primary text-primary font-semibold'
              : 'text-on-surface-variant font-medium'
          }`}
        >
          <span>Claimed Stories</span>
          <span className="px-1.5 py-0.5 rounded-full bg-surface-container text-on-secondary-fixed-variant text-[11px] leading-[14px] font-semibold tabular-nums">
            {claimedCount}
          </span>
        </button>
      </nav>
    </header>
  );
}
