import { LogIn, LogOut } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ViewMode } from '../types/story';

interface HeaderProps {
  currentView: ViewMode;
  claimedCount: number;
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  onSwitchView: (view: ViewMode) => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function Header({
  currentView,
  claimedCount,
  user,
  authReady,
  isSigningIn,
  onSwitchView,
  onSignIn,
  onSignOut,
}: HeaderProps) {
  const isFeedActive = currentView === 'feed' || currentView === 'summary';
  const isClaimedActive = currentView === 'claimed';

  const accountLabel = user?.displayName?.split(' ')[0] || user?.email?.split('@')[0] || 'Writer';

  return (
    <header className="sticky top-0 z-30 w-full bg-surface-container-lowest border-b border-outline-variant">
      <div className="flex justify-between items-center w-full max-w-7xl mx-auto px-4 sm:px-8 h-16 gap-4 sm:gap-8">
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

        <div className="flex items-center gap-4 sm:gap-6 h-16">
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

          {authReady && (
            <div className="flex items-center gap-2 shrink-0">
              {user ? (
                <div className="flex items-center gap-2.5">
                  <span className="hidden sm:inline text-[12px] leading-[16px] font-medium text-on-surface-variant whitespace-nowrap">
                    {accountLabel}
                  </span>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface-container-lowest border border-outline-variant text-[12px] leading-[16px] font-medium text-on-surface hover:bg-surface-container-low transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
                  >
                    <LogOut className="w-3.5 h-3.5 text-on-surface-variant" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={isSigningIn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-container text-on-primary text-[12px] leading-[16px] font-medium hover:opacity-90 disabled:opacity-60 transition-opacity whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary"
                >
                  <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{isSigningIn ? 'Signing in...' : 'Sign in'}</span>
                </button>
              )}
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
