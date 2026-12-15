import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { BeatCategory, LanguageCode, Story } from '../types/story';

const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
const VALID_LANGS: LanguageCode[] = ['EN', 'BM', 'ZH'];
const VALID_BEATS: BeatCategory[] = [
  'Travel',
  'Tech',
  'Economy',
  'Entertainment',
  'Crime',
  'Politics',
];

const MAX_DISPLAY_NAME_LEN = 80;
const MAX_EMAIL_LEN = 160;
const MAX_CLAIMANT_LEN = 32;
const MAX_HEADLINE_LEN = 300;
const MAX_PREVIEW_LEN = 600;
const MAX_SOURCE_LEN = 120;
const MAX_SOURCE_DOMAIN_LEN = 120;
const MAX_SOURCE_URL_LEN = 600;
const MAX_LANG_LABEL_LEN = 60;
const MAX_TIME_LEN = 40;
const MAX_TREND_TOPIC_LEN = 100;
const MAX_CLAIMED_AT_LEN = 40;
const MAX_BULLET_LEN = 400;
const MAX_EXCERPT_LEN = 1000;
const MAX_PUBLISHED_TS_LEN = 60;

export interface FirestoreClaimedStoryDoc {
  ownerUid: string;
  storyId: number;
  headline: string;
  preview: string;
  source: string;
  sourceDomain: string;
  sourceUrl?: string;
  lang: LanguageCode;
  langLabel: string;
  time: string;
  trendTopic?: string;
  beat?: BeatCategory;
  claimedBy: string;
  claimedAt: string;
  bullets: [string, string, string];
  originalHeadline: string;
  originalExcerpt: string[];
  publishedTimestamp: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

function clampString(value: unknown, fallback: string, maxLen: number): string {
  if (typeof value !== 'string') return fallback.slice(0, maxLen);
  const trimmed = value.trim();
  return (trimmed || fallback).slice(0, maxLen);
}

function formatClaimTimestamp(ts: Timestamp | undefined, fallbackLabel: string): string {
  if (!ts) return fallbackLabel;
  try {
    const date = ts.toDate();
    const diffMin = Math.floor((Date.now() - date.getTime()) / 60_000);
    if (diffMin < 1) return 'Just now';
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return date.toLocaleDateString('en-MY', {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return fallbackLabel;
  }
}

export function sanitizeClaimantName(input: string): string {
  return input.trim().slice(0, MAX_CLAIMANT_LEN);
}

function sanitizeClaimedStoryPayload(
  uid: string,
  story: Story,
  claimant: string
): Omit<FirestoreClaimedStoryDoc, 'createdAt' | 'updatedAt'> {
  const storyId = Math.trunc(story.id);
  const headline = clampString(story.headline, 'Malaysian News Story', MAX_HEADLINE_LEN);
  const preview = clampString(story.preview, headline, MAX_PREVIEW_LEN);
  const source = clampString(story.source, 'MalaysiaWire', MAX_SOURCE_LEN);
  const sourceDomain = clampString(
    story.sourceDomain,
    'news.google.com',
    MAX_SOURCE_DOMAIN_LEN
  );
  const lang: LanguageCode = VALID_LANGS.includes(story.lang) ? story.lang : 'EN';
  const langLabel = clampString(story.langLabel, 'English', MAX_LANG_LABEL_LEN);
  const time = clampString(story.time, 'Just now', MAX_TIME_LEN);
  const claimedBy = clampString(claimant, 'Writer', MAX_CLAIMANT_LEN);
  const claimedAt = clampString(story.claimedAt, 'Just now', MAX_CLAIMED_AT_LEN);
  const originalHeadline = clampString(
    story.originalHeadline,
    headline,
    MAX_HEADLINE_LEN
  );
  const publishedTimestamp = clampString(
    story.publishedTimestamp,
    'Live · MYT',
    MAX_PUBLISHED_TS_LEN
  );

  const rawBullets = Array.isArray(story.bullets) ? story.bullets : [];
  const bullets: [string, string, string] = [
    clampString(rawBullets[0], preview, MAX_BULLET_LEN),
    clampString(rawBullets[1], `Reported by ${source}.`, MAX_BULLET_LEN),
    clampString(
      rawBullets[2],
      'Tracked on SAYS News Pulse editorial wire.',
      MAX_BULLET_LEN
    ),
  ];

  const rawExcerpt = Array.isArray(story.originalExcerpt)
    ? story.originalExcerpt
        .filter((p) => typeof p === 'string' && p.trim().length > 0)
        .slice(0, 6)
        .map((p) => p.trim().slice(0, MAX_EXCERPT_LEN))
    : [];
  const originalExcerpt = rawExcerpt.length > 0 ? rawExcerpt : [originalHeadline];

  const payload: Omit<FirestoreClaimedStoryDoc, 'createdAt' | 'updatedAt'> = {
    ownerUid: uid,
    storyId,
    headline,
    preview,
    source,
    sourceDomain,
    lang,
    langLabel,
    time,
    claimedBy,
    claimedAt,
    bullets,
    originalHeadline,
    originalExcerpt,
    publishedTimestamp,
  };

  if (typeof story.sourceUrl === 'string' && story.sourceUrl.trim().length > 0) {
    payload.sourceUrl = story.sourceUrl.trim().slice(0, MAX_SOURCE_URL_LEN);
  }
  if (typeof story.trendTopic === 'string' && story.trendTopic.trim().length > 0) {
    payload.trendTopic = story.trendTopic.trim().slice(0, MAX_TREND_TOPIC_LEN);
  }
  if (story.beat && VALID_BEATS.includes(story.beat)) {
    payload.beat = story.beat;
  }

  return payload;
}

export async function ensureUserProfile(
  user: User,
  localDefaultClaimant: string
): Promise<string> {
  if (!ID_PATTERN.test(user.uid)) {
    throw new Error('Invalid user UID format');
  }

  const userPath = `users/${user.uid}`;
  const userRef = doc(db, 'users', user.uid);
  const displayName = clampString(
    user.displayName || user.email?.split('@')[0],
    'SAYS Writer',
    MAX_DISPLAY_NAME_LEN
  );
  const email = clampString(
    user.email,
    'writer@example.com',
    MAX_EMAIL_LEN
  );

  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const sanitizedDefault = sanitizeClaimantName(localDefaultClaimant);
      await setDoc(userRef, {
        uid: user.uid,
        displayName,
        email,
        defaultClaimant: sanitizedDefault,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return sanitizedDefault;
    }

    const data = snap.data() as {
      displayName?: string;
      email?: string;
      defaultClaimant?: string;
    };

    if (data.displayName !== displayName || data.email !== email) {
      await updateDoc(userRef, {
        displayName,
        email,
        defaultClaimant: sanitizeClaimantName(
          data.defaultClaimant ?? localDefaultClaimant
        ),
        updatedAt: serverTimestamp(),
      });
    }

    return sanitizeClaimantName(data.defaultClaimant ?? '');
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }
}

export async function updateDefaultClaimantInCloud(
  uid: string,
  claimant: string
): Promise<void> {
  if (!ID_PATTERN.test(uid)) return;
  const sanitized = sanitizeClaimantName(claimant);
  const userPath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      defaultClaimant: sanitized,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }
}

export function subscribeToClaimedStories(
  uid: string,
  onUpdate: (stories: Story[]) => void
): Unsubscribe {
  const collectionPath = `users/${uid}/claimed_stories`;
  const claimsQuery = query(
    collection(db, 'users', uid, 'claimed_stories'),
    where('ownerUid', '==', uid),
    limit(50)
  );

  return onSnapshot(
    claimsQuery,
    (snapshot) => {
      const items: Array<{ sortMs: number; story: Story }> = [];
      for (const docSnap of snapshot.docs) {
        const d = docSnap.data() as FirestoreClaimedStoryDoc;
        const sortMs = d.updatedAt?.toMillis?.() ?? d.createdAt?.toMillis?.() ?? 0;
        items.push({
          sortMs,
          story: {
            id: d.storyId,
            headline: d.headline,
            preview: d.preview,
            source: d.source,
            sourceDomain: d.sourceDomain,
            sourceUrl: d.sourceUrl,
            lang: d.lang,
            langLabel: d.langLabel,
            time: d.time,
            trendTopic: d.trendTopic,
            beat: d.beat,
            claimedBy: d.claimedBy,
            claimedAt: formatClaimTimestamp(d.updatedAt ?? d.createdAt, d.claimedAt),
            bullets: d.bullets,
            originalHeadline: d.originalHeadline,
            originalExcerpt: d.originalExcerpt,
            publishedTimestamp: d.publishedTimestamp,
          },
        });
      }

      items.sort((a, b) => b.sortMs - a.sortMs);
      onUpdate(items.map((item) => item.story));
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, collectionPath);
    }
  );
}

export async function saveClaimToCloud(
  uid: string,
  story: Story,
  claimant: string
): Promise<void> {
  const claimId = String(Math.trunc(story.id));
  if (!ID_PATTERN.test(uid) || !ID_PATTERN.test(claimId)) {
    throw new Error('Invalid identifier for claim document');
  }

  const docPath = `users/${uid}/claimed_stories/${claimId}`;
  const docRef = doc(db, 'users', uid, 'claimed_stories', claimId);
  const sanitized = sanitizeClaimedStoryPayload(uid, story, claimant);

  try {
    const existingSnap = await getDoc(docRef);
    if (existingSnap.exists()) {
      await updateDoc(docRef, {
        claimedBy: sanitized.claimedBy,
        claimedAt: 'Just now',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        ...sanitized,
        claimedAt: 'Just now',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, docPath);
  }
}

export async function deleteClaimFromCloud(
  uid: string,
  storyId: number
): Promise<void> {
  const claimId = String(Math.trunc(storyId));
  if (!ID_PATTERN.test(uid) || !ID_PATTERN.test(claimId)) return;

  const docPath = `users/${uid}/claimed_stories/${claimId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'claimed_stories', claimId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, docPath);
  }
}

export async function migrateLocalClaimsToCloud(
  uid: string,
  localStories: Story[]
): Promise<number> {
  if (!ID_PATTERN.test(uid) || localStories.length === 0) return 0;

  let migrated = 0;
  for (const story of localStories.slice(0, 10)) {
    const claimant = sanitizeClaimantName(story.claimedBy ?? '');
    if (!claimant) continue;

    const claimId = String(Math.trunc(story.id));
    if (!ID_PATTERN.test(claimId)) continue;

    const docPath = `users/${uid}/claimed_stories/${claimId}`;
    const docRef = doc(db, 'users', uid, 'claimed_stories', claimId);

    try {
      const snap = await getDoc(docRef);
      if (!snap.exists()) {
        const sanitized = sanitizeClaimedStoryPayload(uid, story, claimant);
        await setDoc(docRef, {
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        migrated++;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  return migrated;
}
