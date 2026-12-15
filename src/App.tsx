import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_CLAIMED_STORIES } from './data/stories';
import type { LanguageFilter, Story, ViewMode, WriterName } from './types/story';
import { Header } from './components/Header';
import { NewsFeedView } from './components/NewsFeedView';
import { StorySummaryView } from './components/StorySummaryView';
import { ClaimedStoriesView } from './components/ClaimedStoriesView';
import { OriginalSourceModal } from './components/OriginalSourceModal';
import { Toast } from './components/Toast';

const STORAGE_KEY_CLAIMED_STORIES = 'says_news_pulse_claimed_stories_v2';
const STORAGE_KEY_WRITER = 'says_news_pulse_writer_v1';

function loadClaimedStories(): Story[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CLAIMED_STORIES);
    if (!raw) return INITIAL_CLAIMED_STORIES;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as Story[];
    }
  } catch {
    // Ignore storage read errors
  }
  return INITIAL_CLAIMED_STORIES;
}

function loadInitialWriter(): WriterName {
  try {
    const saved = localStorage.getItem(STORAGE_KEY_WRITER);
    if (saved === 'Senior Writer' || saved === 'Mayvin' || saved === 'Wanxiang') {
      return saved;
    }
  } catch {
    // Ignore storage read errors
  }
  return 'Senior Writer';
}

function normalizeHeadline(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export default function App() {
  const [feedStories, setFeedStories] = useState<Story[]>([]);
  const [claimedStories, setClaimedStories] = useState<Story[]>(loadClaimedStories);
  const [activeWriter, setActiveWriter] = useState<WriterName>(loadInitialWriter);
  const [currentView, setCurrentView] = useState<ViewMode>('feed');
  const [activeLangFilter, setActiveLangFilter] = useState<LanguageFilter>('All');
  const [selectedStoryId, setSelectedStoryId] = useState<number | null>(null);
  const [sourceModalStory, setSourceModalStory] = useState<Story | null>(null);

  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [hasMoreByLang, setHasMoreByLang] = useState<Record<LanguageFilter, boolean>>({
    All: true,
    EN: true,
    BM: true,
    ZH: true,
  });
  const [feedError, setFeedError] = useState<string | null>(null);

  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const pageByLangRef = useRef<Record<LanguageFilter, number>>({
    All: 0,
    EN: 0,
    BM: 0,
    ZH: 0,
  });
  const initializedLangsRef = useRef<Set<LanguageFilter>>(new Set());
  const inFlightRef = useRef<boolean>(false);
  const feedStoriesRef = useRef<Story[]>(feedStories);
  feedStoriesRef.current = feedStories;

  const showToast = useCallback((message: string) => {
    setToastMessage(message);
    setToastVisible(true);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastVisible(false);
    }, 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_CLAIMED_STORIES,
        JSON.stringify(claimedStories)
      );
    } catch {
      // Ignore storage write errors
    }
  }, [claimedStories]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_WRITER, activeWriter);
    } catch {
      // Ignore storage write errors
    }
  }, [activeWriter]);

  const fetchWireBatch = useCallback(
    async (options: {
      lang: LanguageFilter;
      mode: 'initial' | 'append' | 'refresh';
    }) => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;
      setFeedError(null);

      if (options.mode === 'initial') {
        setIsInitialLoading(true);
      } else if (options.mode === 'append') {
        setIsLoadingMore(true);
      } else {
        setIsRefreshing(true);
      }

      const targetPage =
        options.mode === 'refresh' ? 0 : pageByLangRef.current[options.lang];

      const excludeHeadlines = feedStoriesRef.current.flatMap((s) =>
        s.originalHeadline && s.originalHeadline !== s.headline
          ? [s.originalHeadline, s.headline]
          : [s.headline]
      );

      try {
        const response = await fetch('/api/news', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            lang: options.lang,
            page: targetPage,
            excludeHeadlines,
          }),
        });

        const data = (await response.json()) as {
          stories?: Story[];
          hasMore?: boolean;
          error?: string;
        };

        if (!response.ok) {
          throw new Error(
            data.error || `Request failed with status ${response.status}`
          );
        }

        const incoming = Array.isArray(data.stories) ? data.stories : [];
        initializedLangsRef.current.add(options.lang);
        pageByLangRef.current[options.lang] =
          options.mode === 'refresh' ? Math.max(1, targetPage + 1) : targetPage + 1;

        setHasMoreByLang((prev) => ({
          ...prev,
          [options.lang]:
            options.mode === 'refresh'
              ? true
              : Boolean(data.hasMore) && incoming.length > 0,
        }));

        setFeedStories((prev) => {
          const existingKeys = new Set(
            prev.map((s) => normalizeHeadline(s.originalHeadline || s.headline))
          );
          const uniqueIncoming = incoming.filter((item) => {
            const key = normalizeHeadline(item.originalHeadline || item.headline);
            if (existingKeys.has(key)) return false;
            existingKeys.add(key);
            return true;
          });

          if (options.mode === 'refresh') {
            return [...uniqueIncoming, ...prev];
          }
          return [...prev, ...uniqueIncoming];
        });

        if (options.mode === 'refresh') {
          showToast(
            incoming.length > 0
              ? `Pulled ${incoming.length} live Malaysian stories`
              : 'Wire is already up to date'
          );
        }
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to fetch live Malaysian news right now.';
        setFeedError(message);
      } finally {
        inFlightRef.current = false;
        setIsInitialLoading(false);
        setIsLoadingMore(false);
        setIsRefreshing(false);
      }
    },
    [showToast]
  );

  // Load initial live Malaysian news feed on mount
  useEffect(() => {
    void fetchWireBatch({ lang: 'All', mode: 'initial' });
  }, [fetchWireBatch]);

  const handleChangeLangFilter = useCallback(
    (lang: LanguageFilter) => {
      setActiveLangFilter(lang);
      setFeedError(null);

      const matchingCount =
        lang === 'All'
          ? feedStoriesRef.current.length
          : feedStoriesRef.current.filter((s) => s.lang === lang).length;

      if (!initializedLangsRef.current.has(lang) && matchingCount < 4) {
        void fetchWireBatch({
          lang,
          mode: matchingCount === 0 ? 'initial' : 'append',
        });
      }
    },
    [fetchWireBatch]
  );

  const handleLoadMore = useCallback(() => {
    void fetchWireBatch({ lang: activeLangFilter, mode: 'append' });
  }, [activeLangFilter, fetchWireBatch]);

  const handleRefresh = useCallback(() => {
    void fetchWireBatch({ lang: activeLangFilter, mode: 'refresh' });
  }, [activeLangFilter, fetchWireBatch]);

  const handleRetry = useCallback(() => {
    const mode = feedStoriesRef.current.length === 0 ? 'initial' : 'append';
    void fetchWireBatch({ lang: activeLangFilter, mode });
  }, [activeLangFilter, fetchWireBatch]);

  const claimedById = useMemo(() => {
    const map = new Map<number, Story>();
    for (const story of claimedStories) {
      map.set(story.id, story);
    }
    return map;
  }, [claimedStories]);

  // Merge live feed stories with any persisted claim metadata
  const mergedFeedStories = useMemo(() => {
    return feedStories.map((story) => {
      const claimed = claimedById.get(story.id);
      if (!claimed) return story;
      return {
        ...story,
        claimedBy: claimed.claimedBy,
        claimedAt: claimed.claimedAt,
      };
    });
  }, [feedStories, claimedById]);

  const switchView = useCallback((view: ViewMode, storyId: number | null = null) => {
    setCurrentView(view);
    if (storyId !== null) {
      setSelectedStoryId(storyId);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenSummary = useCallback(
    (storyId: number) => {
      switchView('summary', storyId);
    },
    [switchView]
  );

  const handleClaimStory = useCallback(
    (storyId: number) => {
      const target =
        mergedFeedStories.find((s) => s.id === storyId) ??
        claimedStories.find((s) => s.id === storyId);
      if (!target) return;

      const updated: Story = {
        ...target,
        claimedBy: activeWriter,
        claimedAt: 'Just now',
      };

      setClaimedStories((prev) => {
        const exists = prev.some((s) => s.id === storyId);
        if (exists) {
          return prev.map((s) => (s.id === storyId ? updated : s));
        }
        return [updated, ...prev];
      });

      showToast(`Story claimed by ${activeWriter}`);
    },
    [activeWriter, claimedStories, mergedFeedStories, showToast]
  );

  const handleUnclaimStory = useCallback(
    (storyId: number) => {
      setClaimedStories((prev) => prev.filter((s) => s.id !== storyId));
      showToast('Story unclaimed');
    },
    [showToast]
  );

  const handleSelectWriter = useCallback(
    (writer: WriterName) => {
      setActiveWriter(writer);
      showToast(`Switched active desk profile to ${writer}`);
    },
    [showToast]
  );

  const selectedStory =
    mergedFeedStories.find((s) => s.id === selectedStoryId) ??
    claimedStories.find((s) => s.id === selectedStoryId) ??
    mergedFeedStories[0] ??
    claimedStories[0];

  return (
    <div className="min-h-screen flex flex-col bg-background text-on-background">
      <Header
        currentView={currentView}
        claimedCount={claimedStories.length}
        activeWriter={activeWriter}
        onSwitchView={(view) => switchView(view)}
        onSelectWriter={handleSelectWriter}
      />

      <main className="flex-1 w-full max-w-[860px] mx-auto px-4 sm:px-6 py-8">
        {currentView === 'feed' && (
          <NewsFeedView
            stories={mergedFeedStories}
            activeLangFilter={activeLangFilter}
            isInitialLoading={isInitialLoading}
            isLoadingMore={isLoadingMore}
            isRefreshing={isRefreshing}
            hasMore={hasMoreByLang[activeLangFilter]}
            errorMessage={feedError}
            onChangeLangFilter={handleChangeLangFilter}
            onOpenSummary={handleOpenSummary}
            onLoadMore={handleLoadMore}
            onRefresh={handleRefresh}
            onRetry={handleRetry}
          />
        )}

        {currentView === 'summary' && selectedStory && (
          <StorySummaryView
            story={selectedStory}
            activeWriter={activeWriter}
            onBack={() => switchView('feed')}
            onClaim={handleClaimStory}
            onUnclaim={handleUnclaimStory}
            onOpenOriginalSource={setSourceModalStory}
          />
        )}

        {currentView === 'claimed' && (
          <ClaimedStoriesView
            stories={claimedStories}
            activeWriter={activeWriter}
            onOpenSummary={handleOpenSummary}
            onUnclaim={handleUnclaimStory}
            onBrowseFeed={() => switchView('feed')}
          />
        )}
      </main>

      <OriginalSourceModal
        story={sourceModalStory}
        onClose={() => setSourceModalStory(null)}
      />

      <Toast message={toastMessage} visible={toastVisible} />
    </div>
  );
}
