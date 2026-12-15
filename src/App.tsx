import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { BeatFilter, ClusterSource, LanguageFilter, Story, ViewMode } from './types/story';
import {
  areStoriesSameEvent,
  normalizeClusterHeadline,
} from './utils/storyClustering';
import { recomputeStoryVelocity } from './utils/storyVelocity';
import { copyPitchForGoogleChat } from './utils/googleChatPitch';
import { useFirebaseAuth } from './context/FirebaseProvider';
import {
  deleteClaimFromCloud,
  migrateLocalClaimsToCloud,
  saveClaimToCloud,
  subscribeToClaimedStories,
  updateDefaultClaimantInCloud,
} from './services/claimsSync';
import { Header } from './components/Header';
import { NewsFeedView } from './components/NewsFeedView';
import { StorySummaryView } from './components/StorySummaryView';
import { ClaimedStoriesView } from './components/ClaimedStoriesView';
import { OriginalSourceModal } from './components/OriginalSourceModal';
import { ClaimStoryModal } from './components/ClaimStoryModal';
import { Toast } from './components/Toast';

const STORAGE_KEY_CLAIMED_STORIES = 'says_news_pulse_claimed_stories_v3';
const STORAGE_KEY_LAST_CLAIMANT = 'says_news_pulse_last_claimant_v1';
const STORAGE_KEY_AUTO_REFRESH = 'says_news_pulse_auto_refresh_v1';
const AUTO_REFRESH_INTERVAL_MS = 5 * 60 * 1000;

function loadClaimedStories(): Story[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_CLAIMED_STORIES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed as Story[];
    }
  } catch {
    // Ignore storage read errors
  }
  return [];
}

function loadLastClaimant(): string {
  try {
    return localStorage.getItem(STORAGE_KEY_LAST_CLAIMANT) ?? '';
  } catch {
    return '';
  }
}

function loadAutoRefreshEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY_AUTO_REFRESH) !== 'false';
  } catch {
    return true;
  }
}

function mergeClusterSourcesList(
  existingSources: ClusterSource[] | undefined,
  incomingSources: ClusterSource[] | undefined,
  targetPrimary: Story,
  incomingPrimary: Story
): ClusterSource[] {
  const combined: ClusterSource[] = existingSources?.length
    ? [...existingSources]
    : [
        {
          source: targetPrimary.source,
          sourceDomain: targetPrimary.sourceDomain,
          sourceUrl: targetPrimary.sourceUrl,
          headline: targetPrimary.headline,
          lang: targetPrimary.lang,
          time: targetPrimary.time,
        },
      ];

  const toAdd = incomingSources?.length
    ? incomingSources
    : [
        {
          source: incomingPrimary.source,
          sourceDomain: incomingPrimary.sourceDomain,
          sourceUrl: incomingPrimary.sourceUrl,
          headline: incomingPrimary.headline,
          lang: incomingPrimary.lang,
          time: incomingPrimary.time,
        },
      ];

  for (const src of toAdd) {
    if (combined.length >= 6) break;
    const dup = combined.some(
      (c) =>
        c.source.toLowerCase() === src.source.toLowerCase() &&
        normalizeClusterHeadline(c.headline) ===
          normalizeClusterHeadline(src.headline)
    );
    if (!dup) combined.push(src);
  }
  return combined;
}

function mergeTwoStoriesIntoCluster(target: Story, incoming: Story): Story {
  const mergedSources = mergeClusterSourcesList(
    target.clusterSources,
    incoming.clusterSources,
    target,
    incoming
  );

  const uniqueOtherOutlets: string[] = [];
  const primaryLower = target.source.toLowerCase();
  for (const src of mergedSources) {
    if (src.source.toLowerCase() === primaryLower) continue;
    if (
      !uniqueOtherOutlets.some(
        (existing) => existing.toLowerCase() === src.source.toLowerCase()
      )
    ) {
      uniqueOtherOutlets.push(src.source);
    }
  }

  const thirdBullet =
    mergedSources.length > 1 && uniqueOtherOutlets.length > 0
      ? `Also covered by ${uniqueOtherOutlets.slice(0, 4).join(', ')}${
          uniqueOtherOutlets.length > 4
            ? ` and ${uniqueOtherOutlets.length - 4} more`
            : ''
        } (${mergedSources.length} total outlets in this cluster).`
      : target.bullets[2];

  const nextBullets: [string, string, string] = [
    target.bullets[0],
    target.bullets[1],
    thirdBullet,
  ];

  const excerptLines: string[] = [];
  const seenExcerpts = new Set<string>();
  const addExcerptLines = (lines: string[] | undefined) => {
    if (!lines) return;
    for (const raw of lines) {
      const cleaned = raw.trim();
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (!seenExcerpts.has(key) && excerptLines.length < 6) {
        seenExcerpts.add(key);
        excerptLines.push(cleaned);
      }
    }
  };
  addExcerptLines(target.originalExcerpt);
  addExcerptLines(incoming.originalExcerpt);

  const baseVelocityReason =
    target.velocityReason &&
    incoming.velocityReason &&
    target.velocityReason !== incoming.velocityReason
      ? `${target.velocityReason} • ${incoming.velocityReason}`
      : target.velocityReason ?? incoming.velocityReason;

  return recomputeStoryVelocity({
    ...target,
    clusterSources: mergedSources,
    bullets: nextBullets,
    originalExcerpt:
      excerptLines.length > 0 ? excerptLines : target.originalExcerpt,
    isHeatingUp: Boolean(target.isHeatingUp || incoming.isHeatingUp) || undefined,
    velocityReason: baseVelocityReason,
    claimedBy: target.claimedBy ?? incoming.claimedBy,
    claimedAt: target.claimedAt ?? incoming.claimedAt,
  });
}

function areFeedStoriesSameCluster(a: Story, b: Story): boolean {
  return areStoriesSameEvent(
    {
      headline: a.headline,
      preview: a.preview,
      originalHeadline: a.originalHeadline,
      members: (a.clusterSources ?? []).map((src) => ({
        headline: src.headline,
      })),
    },
    {
      headline: b.headline,
      preview: b.preview,
      originalHeadline: b.originalHeadline,
      members: (b.clusterSources ?? []).map((src) => ({
        headline: src.headline,
      })),
    }
  );
}

function dedupeFeedClusters(stories: Story[]): Story[] {
  const result: Story[] = [];
  for (const story of stories) {
    const matchIdx = result.findIndex((existing) =>
      areFeedStoriesSameCluster(existing, story)
    );
    if (matchIdx !== -1) {
      result[matchIdx] = mergeTwoStoriesIntoCluster(result[matchIdx], story);
    } else {
      result.push(story);
    }
  }
  return result;
}

function buildFilterKey(
  lang: LanguageFilter,
  beat: BeatFilter,
  query: string
): string {
  return `${lang}::${beat}::${query.trim().toLowerCase()}`;
}

function storyMatchesFilters(
  story: Story,
  lang: LanguageFilter,
  beat: BeatFilter,
  query: string
): boolean {
  if (lang !== 'All' && story.lang !== lang) return false;
  if (beat !== 'All Beats' && story.beat !== beat) return false;

  const terms = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((term) => term.length > 0);
  if (terms.length === 0) return true;

  const haystack = [
    story.headline,
    story.preview,
    story.originalHeadline,
    story.source,
    story.trendTopic ?? '',
    story.beat ?? '',
    ...story.bullets,
  ]
    .join(' ')
    .toLowerCase();

  return terms.every((term) => haystack.includes(term));
}

export default function App() {
  const {
    authReady,
    profileReady,
    user,
    cloudDefaultClaimant,
    isSigningIn,
    authError,
    signInWithGoogle,
    signOutUser,
  } = useFirebaseAuth();

  const [feedStories, setFeedStories] = useState<Story[]>([]);
  const [localClaimedStories, setLocalClaimedStories] =
    useState<Story[]>(loadClaimedStories);
  const [cloudClaimedStories, setCloudClaimedStories] = useState<Story[]>([]);
  const [asyncError, setAsyncError] = useState<Error | null>(null);
  const [lastClaimant, setLastClaimant] = useState<string>(loadLastClaimant);
  const [currentView, setCurrentView] = useState<ViewMode>('feed');
  const [activeLangFilter, setActiveLangFilter] = useState<LanguageFilter>('All');
  const [activeBeatFilter, setActiveBeatFilter] = useState<BeatFilter>('All Beats');
  const [heatingUpOnly, setHeatingUpOnly] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedStoryId, setSelectedStoryId] = useState<number | null>(null);
  const [sourceModalStory, setSourceModalStory] = useState<Story | null>(null);
  const [claimModalStory, setClaimModalStory] = useState<Story | null>(null);

  const [isInitialLoading, setIsInitialLoading] = useState<boolean>(true);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [isRefreshing, setIsRefreshing] = useState<boolean>(false);
  const [autoRefreshEnabled, setAutoRefreshEnabled] = useState<boolean>(
    loadAutoRefreshEnabled
  );
  const [nextRefreshAt, setNextRefreshAt] = useState<number>(
    () => Date.now() + AUTO_REFRESH_INTERVAL_MS
  );
  const [hasMoreByKey, setHasMoreByKey] = useState<Record<string, boolean>>({});
  const [feedError, setFeedError] = useState<string | null>(null);

  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  const pageByKeyRef = useRef<Record<string, number>>({});
  const lastFetchedAtByKeyRef = useRef<Record<string, number>>({});
  const initializedKeysRef = useRef<Set<string>>(new Set());
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef<number>(0);
  const inFlightKeyRef = useRef<string | null>(null);
  const searchDebounceRef = useRef<number | null>(null);
  const feedStoriesRef = useRef<Story[]>(feedStories);
  feedStoriesRef.current = feedStories;
  const localClaimedRef = useRef<Story[]>(localClaimedStories);
  localClaimedRef.current = localClaimedStories;
  const migratedUidRef = useRef<string | null>(null);

  // Throw Firestore listener/write errors during render so ErrorBoundary handles them cleanly
  if (asyncError) {
    throw asyncError;
  }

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
    if (authError) {
      showToast(authError);
    }
  }, [authError, showToast]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (searchDebounceRef.current !== null) {
        window.clearTimeout(searchDebounceRef.current);
      }
      abortControllerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY_AUTO_REFRESH,
        autoRefreshEnabled ? 'true' : 'false'
      );
    } catch {
      // Ignore storage write errors
    }
  }, [autoRefreshEnabled]);

  // Persist local claims only when signed out
  useEffect(() => {
    if (user) return;
    try {
      localStorage.setItem(
        STORAGE_KEY_CLAIMED_STORIES,
        JSON.stringify(localClaimedStories)
      );
    } catch {
      // Ignore storage write errors
    }
  }, [localClaimedStories, user]);

  // Sync Firestore claimed stories when authenticated & profile initialized
  useEffect(() => {
    if (!authReady || !profileReady || !user) {
      setCloudClaimedStories([]);
      migratedUidRef.current = null;
      return;
    }

    const uid = user.uid;
    let cancelled = false;

    const unsubscribe = subscribeToClaimedStories(uid, (stories) => {
      if (!cancelled) {
        setCloudClaimedStories(stories);
      }
    });

    if (
      migratedUidRef.current !== uid &&
      localClaimedRef.current.length > 0
    ) {
      migratedUidRef.current = uid;
      void migrateLocalClaimsToCloud(uid, localClaimedRef.current)
        .then((count) => {
          if (cancelled) return;
          setLocalClaimedStories([]);
          try {
            localStorage.removeItem(STORAGE_KEY_CLAIMED_STORIES);
          } catch {
            // Ignore storage clear errors
          }
          if (count > 0) {
            showToast(
              `Synced ${count} claimed ${count === 1 ? 'story' : 'stories'} to cloud`
            );
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setAsyncError(err instanceof Error ? err : new Error(String(err)));
          }
        });
    }

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [authReady, profileReady, user, showToast]);

  const effectiveDefaultClaimant = lastClaimant || cloudDefaultClaimant || '';
  const claimedStories = useMemo(
    () => (user && profileReady ? cloudClaimedStories : localClaimedStories),
    [cloudClaimedStories, localClaimedStories, profileReady, user]
  );

  const fetchWireBatch = useCallback(
    async (options: {
      lang: LanguageFilter;
      beat: BeatFilter;
      query: string;
      mode: 'initial' | 'append' | 'refresh' | 'auto';
    }) => {
      const key = buildFilterKey(options.lang, options.beat, options.query);
      if (options.mode === 'append' && inFlightKeyRef.current === key) {
        return;
      }
      if (options.mode === 'auto' && inFlightKeyRef.current !== null) {
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;
      const requestSeq = ++requestSeqRef.current;
      inFlightKeyRef.current = key;
      if (options.mode !== 'auto') {
        setFeedError(null);
      }

      if (options.mode === 'initial') {
        setIsInitialLoading(true);
        setIsLoadingMore(false);
        setIsRefreshing(false);
      } else if (options.mode === 'append') {
        setIsLoadingMore(true);
      } else {
        setIsRefreshing(true);
      }

      const isRefreshLike =
        options.mode === 'refresh' || options.mode === 'auto';
      const currentPage = pageByKeyRef.current[key] ?? 0;
      const targetPage = isRefreshLike ? 0 : currentPage;

      const excludeHeadlineSet = new Set<string>();
      for (const s of feedStoriesRef.current.slice(0, 200)) {
        if (s.headline) excludeHeadlineSet.add(s.headline);
        if (s.originalHeadline) excludeHeadlineSet.add(s.originalHeadline);
        for (const src of s.clusterSources ?? []) {
          if (src.headline) excludeHeadlineSet.add(src.headline);
        }
      }
      const excludeHeadlines = Array.from(excludeHeadlineSet).slice(0, 240);

      try {
        const response = await fetch('/api/news', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            lang: options.lang,
            beat: options.beat,
            query: options.query.trim(),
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

        if (requestSeq !== requestSeqRef.current) return;

        const incoming = Array.isArray(data.stories) ? data.stories : [];
        const now = Date.now();
        initializedKeysRef.current.add(key);
        lastFetchedAtByKeyRef.current[key] = now;
        setNextRefreshAt(now + AUTO_REFRESH_INTERVAL_MS);
        pageByKeyRef.current[key] = isRefreshLike
          ? Math.max(1, targetPage + 1)
          : targetPage + 1;

        setHasMoreByKey((prev) => ({
          ...prev,
          [key]: isRefreshLike
            ? prev[key] ?? true
            : Boolean(data.hasMore) && incoming.length > 0,
        }));

        let addedNewCount = 0;
        const next = [...feedStoriesRef.current];
        const newUnique: Story[] = [];

        for (const item of incoming) {
          const matchIdx = next.findIndex((s) =>
            areFeedStoriesSameCluster(s, item)
          );

          if (matchIdx !== -1) {
            next[matchIdx] = mergeTwoStoriesIntoCluster(next[matchIdx], item);
            continue;
          }

          const newMatchIdx = newUnique.findIndex((s) =>
            areFeedStoriesSameCluster(s, item)
          );
          if (newMatchIdx !== -1) {
            newUnique[newMatchIdx] = mergeTwoStoriesIntoCluster(
              newUnique[newMatchIdx],
              item
            );
            continue;
          }

          newUnique.push(item);
        }

        addedNewCount = newUnique.length;
        const combined =
          isRefreshLike || options.query.trim().length > 0
            ? [...newUnique, ...next]
            : [...next, ...newUnique];
        setFeedStories(dedupeFeedClusters(combined));

        if (options.mode === 'refresh') {
          showToast(
            incoming.length > 0
              ? `Pulled ${incoming.length} live Malaysian stories`
              : 'Wire is already up to date'
          );
        } else if (options.mode === 'auto' && addedNewCount > 0) {
          showToast(
            `Auto-refresh: ${addedNewCount} new ${
              addedNewCount === 1 ? 'story' : 'stories'
            } added`
          );
        }
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return;
        }
        if (requestSeq !== requestSeqRef.current) return;
        if (options.mode === 'auto') {
          setNextRefreshAt(Date.now() + AUTO_REFRESH_INTERVAL_MS);
          return;
        }
        const message =
          error instanceof Error
            ? error.message
            : 'Unable to fetch live Malaysian news right now.';
        setFeedError(message);
      } finally {
        if (requestSeq === requestSeqRef.current) {
          inFlightKeyRef.current = null;
          setIsInitialLoading(false);
          setIsLoadingMore(false);
          setIsRefreshing(false);
        }
      }
    },
    [showToast]
  );

  // Load initial live Malaysian news feed on mount
  useEffect(() => {
    void fetchWireBatch({
      lang: 'All',
      beat: 'All Beats',
      query: '',
      mode: 'initial',
    });
  }, [fetchWireBatch]);

  // Automatic 5-minute background refresh across tabs + visibility catch-up
  useEffect(() => {
    if (!autoRefreshEnabled) return;

    const triggerAutoRefresh = () => {
      void fetchWireBatch({
        lang: activeLangFilter,
        beat: activeBeatFilter,
        query: searchQuery,
        mode: 'auto',
      });
    };

    const delayMs = Math.max(1000, nextRefreshAt - Date.now());
    const timer = window.setTimeout(triggerAutoRefresh, delayMs);

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() >= nextRefreshAt
      ) {
        triggerAutoRefresh();
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [
    activeBeatFilter,
    activeLangFilter,
    autoRefreshEnabled,
    fetchWireBatch,
    nextRefreshAt,
    searchQuery,
  ]);

  const maybeFetchForFilters = useCallback(
    (lang: LanguageFilter, beat: BeatFilter, query: string) => {
      const key = buildFilterKey(lang, beat, query);
      const matchingCount = feedStoriesRef.current.filter((story) =>
        storyMatchesFilters(story, lang, beat, query)
      ).length;

      if (!initializedKeysRef.current.has(key) && matchingCount < 4) {
        void fetchWireBatch({
          lang,
          beat,
          query,
          mode: matchingCount === 0 ? 'initial' : 'append',
        });
        return;
      }

      const lastFetched = lastFetchedAtByKeyRef.current[key] ?? 0;
      if (
        autoRefreshEnabled &&
        lastFetched > 0 &&
        Date.now() - lastFetched >= AUTO_REFRESH_INTERVAL_MS
      ) {
        void fetchWireBatch({
          lang,
          beat,
          query,
          mode: 'auto',
        });
      }
    },
    [autoRefreshEnabled, fetchWireBatch]
  );

  const handleChangeLangFilter = useCallback(
    (lang: LanguageFilter) => {
      setActiveLangFilter(lang);
      setFeedError(null);
      maybeFetchForFilters(lang, activeBeatFilter, searchQuery);
    },
    [activeBeatFilter, maybeFetchForFilters, searchQuery]
  );

  const handleChangeBeatFilter = useCallback(
    (beat: BeatFilter) => {
      setActiveBeatFilter(beat);
      setFeedError(null);
      maybeFetchForFilters(activeLangFilter, beat, searchQuery);
    },
    [activeLangFilter, maybeFetchForFilters, searchQuery]
  );

  const handleChangeSearchQuery = useCallback(
    (nextQuery: string) => {
      setSearchQuery(nextQuery);
      setFeedError(null);

      if (searchDebounceRef.current !== null) {
        window.clearTimeout(searchDebounceRef.current);
      }

      const trimmed = nextQuery.trim();
      if (trimmed.length < 2) {
        return;
      }

      searchDebounceRef.current = window.setTimeout(() => {
        maybeFetchForFilters(activeLangFilter, activeBeatFilter, trimmed);
      }, 450);
    },
    [activeBeatFilter, activeLangFilter, maybeFetchForFilters]
  );

  const handleSubmitSearch = useCallback(() => {
    if (searchDebounceRef.current !== null) {
      window.clearTimeout(searchDebounceRef.current);
    }
    const trimmed = searchQuery.trim();
    if (!trimmed) return;

    setFeedError(null);
    const matchingCount = feedStoriesRef.current.filter((story) =>
      storyMatchesFilters(story, activeLangFilter, activeBeatFilter, trimmed)
    ).length;

    void fetchWireBatch({
      lang: activeLangFilter,
      beat: activeBeatFilter,
      query: trimmed,
      mode: matchingCount === 0 ? 'initial' : 'refresh',
    });
  }, [activeBeatFilter, activeLangFilter, fetchWireBatch, searchQuery]);

  const handleClearFilters = useCallback(() => {
    if (searchDebounceRef.current !== null) {
      window.clearTimeout(searchDebounceRef.current);
    }
    setActiveLangFilter('All');
    setActiveBeatFilter('All Beats');
    setHeatingUpOnly(false);
    setSearchQuery('');
    setFeedError(null);
  }, []);

  const handleLoadMore = useCallback(() => {
    void fetchWireBatch({
      lang: activeLangFilter,
      beat: activeBeatFilter,
      query: searchQuery,
      mode: 'append',
    });
  }, [activeBeatFilter, activeLangFilter, fetchWireBatch, searchQuery]);

  const handleRefresh = useCallback(() => {
    void fetchWireBatch({
      lang: activeLangFilter,
      beat: activeBeatFilter,
      query: searchQuery,
      mode: 'refresh',
    });
  }, [activeBeatFilter, activeLangFilter, fetchWireBatch, searchQuery]);

  const handleRetry = useCallback(() => {
    const matchingCount = feedStoriesRef.current.filter((story) =>
      storyMatchesFilters(story, activeLangFilter, activeBeatFilter, searchQuery)
    ).length;
    void fetchWireBatch({
      lang: activeLangFilter,
      beat: activeBeatFilter,
      query: searchQuery,
      mode: matchingCount === 0 ? 'initial' : 'append',
    });
  }, [activeBeatFilter, activeLangFilter, fetchWireBatch, searchQuery]);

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

  const handleToggleAutoRefresh = useCallback(() => {
    setAutoRefreshEnabled((prev) => {
      const next = !prev;
      if (next) {
        setNextRefreshAt(Date.now() + AUTO_REFRESH_INTERVAL_MS);
        showToast('Auto-refresh enabled (every 5 minutes)');
      } else {
        showToast('Auto-refresh paused');
      }
      return next;
    });
  }, [showToast]);

  const switchView = useCallback(
    (view: ViewMode, storyId: number | null = null) => {
      setCurrentView(view);
      if (storyId !== null) {
        setSelectedStoryId(storyId);
      }
      if (view === 'feed' && autoRefreshEnabled) {
        const key = buildFilterKey(
          activeLangFilter,
          activeBeatFilter,
          searchQuery
        );
        const lastFetched = lastFetchedAtByKeyRef.current[key] ?? 0;
        if (
          lastFetched > 0 &&
          Date.now() - lastFetched >= AUTO_REFRESH_INTERVAL_MS
        ) {
          void fetchWireBatch({
            lang: activeLangFilter,
            beat: activeBeatFilter,
            query: searchQuery,
            mode: 'auto',
          });
        }
      }
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [
      activeBeatFilter,
      activeLangFilter,
      autoRefreshEnabled,
      fetchWireBatch,
      searchQuery,
    ]
  );

  const handleOpenSummary = useCallback(
    (storyId: number) => {
      switchView('summary', storyId);
    },
    [switchView]
  );

  const handleConfirmClaim = useCallback(
    async (storyId: number, claimant: string) => {
      const target =
        mergedFeedStories.find((s) => s.id === storyId) ??
        claimedStories.find((s) => s.id === storyId);
      if (!target) return;

      const updated: Story = {
        ...target,
        claimedBy: claimant,
        claimedAt: 'Just now',
      };

      setLastClaimant(claimant);
      try {
        localStorage.setItem(STORAGE_KEY_LAST_CLAIMANT, claimant);
      } catch {
        // Ignore storage write errors
      }
      setClaimModalStory(null);

      if (user && profileReady) {
        try {
          await saveClaimToCloud(user.uid, updated, claimant);
          if (claimant !== cloudDefaultClaimant) {
            await updateDefaultClaimantInCloud(user.uid, claimant);
          }
          showToast(`Story claimed by ${claimant}`);
        } catch (err) {
          setAsyncError(err instanceof Error ? err : new Error(String(err)));
        }
        return;
      }

      setLocalClaimedStories((prev) => {
        const exists = prev.some((s) => s.id === storyId);
        if (exists) {
          return prev.map((s) => (s.id === storyId ? updated : s));
        }
        return [updated, ...prev];
      });
      showToast(`Story claimed by ${claimant}`);
    },
    [
      claimedStories,
      cloudDefaultClaimant,
      mergedFeedStories,
      profileReady,
      showToast,
      user,
    ]
  );

  const handleUnclaimStory = useCallback(
    async (storyId: number) => {
      if (user && profileReady) {
        try {
          await deleteClaimFromCloud(user.uid, storyId);
          showToast('Story unclaimed');
        } catch (err) {
          setAsyncError(err instanceof Error ? err : new Error(String(err)));
        }
        return;
      }

      setLocalClaimedStories((prev) => prev.filter((s) => s.id !== storyId));
      showToast('Story unclaimed');
    },
    [profileReady, showToast, user]
  );

  const handleSignOut = useCallback(async () => {
    try {
      await signOutUser();
      showToast('Signed out');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to sign out.');
    }
  }, [showToast, signOutUser]);

  const handleCopyGoogleChatPitch = useCallback(
    async (story: Story) => {
      const copied = await copyPitchForGoogleChat(story);
      if (copied) {
        showToast('Pitch copied for Google Chat');
      } else {
        showToast('Unable to copy pitch to clipboard');
      }
    },
    [showToast]
  );

  const activeFilterKey = useMemo(
    () => buildFilterKey(activeLangFilter, activeBeatFilter, searchQuery),
    [activeLangFilter, activeBeatFilter, searchQuery]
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
        user={user}
        authReady={authReady}
        isSigningIn={isSigningIn}
        onSwitchView={(view) => switchView(view)}
        onSignIn={() => void signInWithGoogle()}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1 w-full max-w-[860px] mx-auto px-4 sm:px-6 py-8">
        {currentView === 'feed' && (
          <NewsFeedView
            stories={mergedFeedStories}
            activeLangFilter={activeLangFilter}
            activeBeatFilter={activeBeatFilter}
            heatingUpOnly={heatingUpOnly}
            autoRefreshEnabled={autoRefreshEnabled}
            nextRefreshAt={nextRefreshAt}
            searchQuery={searchQuery}
            isInitialLoading={isInitialLoading}
            isLoadingMore={isLoadingMore}
            isRefreshing={isRefreshing}
            hasMore={hasMoreByKey[activeFilterKey] ?? true}
            errorMessage={feedError}
            onChangeLangFilter={handleChangeLangFilter}
            onChangeBeatFilter={handleChangeBeatFilter}
            onToggleHeatingUpOnly={() => setHeatingUpOnly((prev) => !prev)}
            onToggleAutoRefresh={handleToggleAutoRefresh}
            onChangeSearchQuery={handleChangeSearchQuery}
            onSubmitSearch={handleSubmitSearch}
            onClearFilters={handleClearFilters}
            onOpenSummary={handleOpenSummary}
            onRequestClaim={setClaimModalStory}
            onLoadMore={handleLoadMore}
            onRefresh={handleRefresh}
            onRetry={handleRetry}
          />
        )}

        {currentView === 'summary' && selectedStory && (
          <StorySummaryView
            story={selectedStory}
            onBack={() => switchView('feed')}
            onRequestClaim={setClaimModalStory}
            onUnclaim={(id) => void handleUnclaimStory(id)}
            onOpenOriginalSource={setSourceModalStory}
            onCopyPitch={(story) => void handleCopyGoogleChatPitch(story)}
          />
        )}

        {currentView === 'claimed' && (
          <ClaimedStoriesView
            stories={claimedStories}
            isSignedIn={Boolean(user)}
            isSigningIn={isSigningIn}
            onSignIn={() => void signInWithGoogle()}
            onOpenSummary={handleOpenSummary}
            onCopyPitch={(story) => void handleCopyGoogleChatPitch(story)}
            onUnclaim={(id) => void handleUnclaimStory(id)}
            onBrowseFeed={() => switchView('feed')}
          />
        )}
      </main>

      <OriginalSourceModal
        story={sourceModalStory}
        onClose={() => setSourceModalStory(null)}
      />

      <ClaimStoryModal
        story={claimModalStory}
        defaultClaimant={effectiveDefaultClaimant}
        onConfirm={(id, claimant) => void handleConfirmClaim(id, claimant)}
        onClose={() => setClaimModalStory(null)}
      />

      <Toast message={toastMessage} visible={toastVisible} />
    </div>
  );
}
