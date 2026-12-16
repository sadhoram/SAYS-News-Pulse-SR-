import type { ClusterSource, LanguageCode, Story } from '../types/story';

export interface VelocityInput {
  source: string;
  sourceDomain?: string;
  lang: LanguageCode;
  pubDateMs?: number;
  trendTopic?: string;
  clusterSources?: ClusterSource[];
  engagement?: {
    platform: 'Reddit' | 'Threads' | 'Trends';
    repliesOrComments?: number;
    score?: number;
    approxTraffic?: number;
    repliesPerHour?: number;
  };
}

export interface VelocityAssessment {
  isHeatingUp: boolean;
  velocityReason?: string;
  velocityScore: number;
}

const LANG_DISPLAY: Record<LanguageCode, string> = {
  EN: 'English',
  BM: 'Malay',
  ZH: 'Chinese',
  TA: 'Tamil',
};

function formatLangList(langs: LanguageCode[]): string {
  const ordered = (['EN', 'BM', 'ZH', 'TA'] as LanguageCode[]).filter((code) =>
    langs.includes(code)
  );
  const names = ordered.map((code) => LANG_DISPLAY[code]);
  if (names.length === 0) return '';
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} & ${names[1]}`;
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

export function parseRelativeAgeHours(timeLabel: string): number | null {
  const lower = timeLabel.trim().toLowerCase();
  if (!lower) return null;
  if (lower === 'just now') return 0.05;
  const minMatch = lower.match(/^(\d+)\s*min/);
  if (minMatch) return Math.max(0.05, Number(minMatch[1]) / 60);
  const hrMatch = lower.match(/^(\d+)\s*hr/);
  if (hrMatch) return Number(hrMatch[1]);
  const dayMatch = lower.match(/^(\d+)\s*day/);
  if (dayMatch) return Number(dayMatch[1]) * 24;
  return null;
}

export function assessStoryVelocity(input: VelocityInput): VelocityAssessment {
  const reasons: string[] = [];
  let score = 0;

  const sources = input.clusterSources ?? [];
  const outletCount = Math.max(1, sources.length);
  const distinctLangs = new Set<LanguageCode>([input.lang]);
  for (const s of sources) {
    distinctLangs.add(s.lang);
  }

  const ageHours =
    typeof input.pubDateMs === 'number' && input.pubDateMs > 0
      ? Math.max(0.08, (Date.now() - input.pubDateMs) / 3_600_000)
      : null;

  const hasThreadsSource =
    input.source.toLowerCase().includes('threads') ||
    (input.sourceDomain ?? '').toLowerCase().includes('threads.') ||
    sources.some(
      (s) =>
        s.source.toLowerCase().includes('threads') ||
        s.sourceDomain.toLowerCase().includes('threads.')
    );

  // 1. Cross-language outlet crossover (Chinese / Malay / English)
  if (distinctLangs.size >= 2) {
    const langList = formatLangList(Array.from(distinctLangs));
    const bonus = distinctLangs.size >= 3 ? 55 : 40;
    score += bonus;
    reasons.push(
      `Crossing ${langList} outlets across ${outletCount} ${
        outletCount === 1 ? 'source' : 'sources'
      }`
    );
  }

  // 2. Rapid multi-outlet clustering velocity
  if (outletCount >= 4) {
    score += 35 + Math.min(20, (outletCount - 3) * 6);
    reasons.push(
      `Picked up rapidly by ${outletCount} Malaysian outlets in the last 24 hrs`
    );
  } else if (outletCount === 3 && (ageHours === null || ageHours <= 8)) {
    score += 30;
    const windowNote =
      ageHours !== null && ageHours < 2
        ? 'within 2 hrs'
        : ageHours !== null
          ? `in ${Math.max(1, Math.round(ageHours))} hrs`
          : 'rapidly';
    reasons.push(`3-outlet pickup ${windowNote}`);
  }

  // 3. Threads & Reddit reply/discussion velocity spikes
  if (input.engagement) {
    const {
      platform,
      repliesOrComments = 0,
      score: upVotes = 0,
      approxTraffic = 0,
      repliesPerHour = 0,
    } = input.engagement;

    if (platform === 'Reddit') {
      if (repliesPerHour >= 12 || repliesOrComments >= 45 || upVotes >= 120) {
        score += 42;
        const rateLabel =
          repliesPerHour >= 5 ? ` (~${Math.round(repliesPerHour)} replies/hr)` : '';
        const communityLabel = input.source.startsWith('r/')
          ? input.source
          : 'Malaysian Reddit';
        reasons.push(
          `Rapid ${communityLabel} reply spike: ${repliesOrComments} comments & ${upVotes} upvotes${rateLabel}`
        );
      }
    } else if (platform === 'Trends') {
      if (approxTraffic >= 1000 || (approxTraffic >= 500 && outletCount >= 2)) {
        score += 38;
        reasons.push(
          `Google Trends MY search surge (${approxTraffic.toLocaleString()}+ searches)`
        );
      }
    } else if (platform === 'Threads') {
      score += 36;
      reasons.push(
        outletCount > 1
          ? `Trending Threads post crossing into ${outletCount} news outlets`
          : 'Active Malaysian Threads post gaining traction'
      );
    }
  } else if (hasThreadsSource) {
    score += 36;
    reasons.push(
      outletCount > 1
        ? `Threads discussion crossing into ${outletCount} news outlets`
        : 'Fast-moving conversation surfaced from Threads Malaysia'
    );
  }

  // 4. Fallback traffic check from trendTopic label (e.g. Trending "keyword" (2000+))
  if (
    reasons.length === 0 &&
    input.trendTopic &&
    /trending/i.test(input.trendTopic)
  ) {
    const trafficMatch = input.trendTopic.match(/\((\d[\d,]*)\+?\)/);
    if (trafficMatch) {
      const numeric = Number(trafficMatch[1].replace(/,/g, ''));
      if (Number.isFinite(numeric) && numeric >= 1000) {
        score += 34;
        reasons.push(
          `Google Trends MY search spike (${numeric.toLocaleString()}+ searches)`
        );
      }
    }
  }

  const isHeatingUp = score >= 30 && reasons.length > 0;
  return {
    isHeatingUp,
    velocityReason: isHeatingUp ? reasons.slice(0, 2).join(' • ') : undefined,
    velocityScore: score,
  };
}

export function recomputeStoryVelocity(story: Story): Story {
  const ageHours = parseRelativeAgeHours(story.time);
  const approxPubDateMs =
    ageHours !== null ? Date.now() - ageHours * 3_600_000 : undefined;

  const assessment = assessStoryVelocity({
    source: story.source,
    sourceDomain: story.sourceDomain,
    lang: story.lang,
    pubDateMs: approxPubDateMs,
    trendTopic: story.trendTopic,
    clusterSources: story.clusterSources,
  });

  // Preserve server-computed reason (such as Reddit comment rate or Threads engagement)
  // while upgrading if client-side merging discovered a new cross-language or multi-outlet signal.
  if (story.isHeatingUp && story.velocityReason) {
    if (
      assessment.isHeatingUp &&
      assessment.velocityReason &&
      !story.velocityReason.includes(assessment.velocityReason) &&
      (story.clusterSources?.length ?? 0) >= 2
    ) {
      const mergedReason =
        assessment.velocityReason.length >= story.velocityReason.length
          ? `${assessment.velocityReason} • ${story.velocityReason}`
          : `${story.velocityReason} • ${assessment.velocityReason}`;
      // Avoid duplicating identical phrases
      const parts = Array.from(
        new Set(mergedReason.split(' • ').map((p) => p.trim()).filter(Boolean))
      );
      return {
        ...story,
        isHeatingUp: true,
        velocityReason: parts.slice(0, 2).join(' • '),
      };
    }
    return story;
  }

  if (assessment.isHeatingUp) {
    return {
      ...story,
      isHeatingUp: true,
      velocityReason: assessment.velocityReason,
    };
  }

  return story;
}
