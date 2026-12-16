const STOPWORDS = new Set([
  // English & wire boilerplate
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'by', 'with', 'from', 'as', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'has', 'have', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
  'may', 'might', 'can', 'that', 'this', 'these', 'those', 'it', 'its', 'they',
  'their', 'we', 'our', 'you', 'your', 'he', 'she', 'his', 'her', 'not', 'no',
  'yes', 'out', 'off', 'up', 'down', 'into', 'onto', 'over', 'under', 'after',
  'before', 'during', 'amid', 'against', 'about', 'around', 'more', 'most',
  'new', 'old', 'says', 'say', 'said', 'report', 'reports', 'reported', 'today',
  'tomorrow', 'yesterday', 'now', 'here', 'there', 'when', 'where', 'why',
  'how', 'who', 'what', 'which', 'live', 'update', 'updates', 'latest',
  'breaking', 'video', 'watch', 'read', 'opinion', 'analysis', 'year', 'years',
  'month', 'months', 'day', 'days', 'week', 'time', 'times', 'expect',
  'expected', 'currently', 'first', 'second', 'third', 'back', 'close',
  'closes', 'link', 'linked', 'case', 'cases', 'despite', 'still', 'via',
  'per', 'within', 'also', 'come', 'comes', 'coming', 'soon', 'turn', 'turning',
  'published', 'publish', 'tracked', 'editorial', 'wire', 'com', 'org', 'net',
  'myt', 'gmt', 'utc', 'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep',
  'sept', 'oct', 'nov', 'dec',
  // Malaysian location fillers (too common across unrelated stories)
  'malaysia', 'malaysian', 'malaysians', 'kuala', 'lumpur', 'kl', 'putrajaya',
  'selangor', 'penang', 'johor', 'sabah', 'sarawak', 'state', 'national',
  // Bahasa Melayu stopwords
  'dan', 'yang', 'untuk', 'dalam', 'kepada', 'dengan', 'pada', 'tidak', 'akan',
  'sudah', 'telah', 'kerana', 'oleh', 'selepas', 'sebelum', 'kata', 'katanya',
  'adalah', 'ialah', 'juga', 'ini', 'itu', 'dari', 'daripada', 'sebagai',
  'antara', 'terhadap', 'masih', 'lagi', 'baru', 'bagi', 'atau', 'tetapi',
  'namun', 'serta', 'beliau', 'mereka', 'kami', 'kita', 'saya', 'anda', 'ada',
  'jika', 'kalau', 'bila', 'mana', 'di', 'ke', 'se', 'lebih', 'kurang', 'isu',
  'kes', 'orang', 'tahun', 'hari', 'bulan',
]);

const GENERIC_NEWS_WORDS = new Set([
  'minister', 'minist', 'ministry', 'police', 'polic', 'government', 'govern',
  'company', 'compani', 'country', 'countri', 'market', 'system', 'public',
  'people', 'peopl', 'million', 'billion', 'court', 'chief', 'leader', 'group',
  'official', 'service', 'servic', 'project', 'top', 'management', 'manag',
  'summon', 'investigat', 'investigation', 'suspect', 'return', 'office',
  'local', 'support', 'open', 'opens', 'hold', 'holds', 'held', 'call',
  'calls', 'called', 'urge', 'urges', 'urged', 'plan', 'plans', 'planned',
  'world', 'global', 'sector', 'major', 'social', 'media', 'press',
  'conference', 'confer', 'high', 'federal', 'special', 'former', 'current',
  'early', 'late', 'health', 'care', 'food', 'price', 'cost', 'part', 'full',
  'percent', 'cent', 'south', 'north', 'east', 'west', 'central', 'asia',
  'asian', 'china', 'chines', 'india', 'indian', 'singapor', 'singapore',
  'indonesia', 'thailand', 'israel', 'gaza', 'palestin', 'palestine', 'unit',
  'menteri', 'polis', 'kerajaan', 'mahkamah', 'syarikat', 'negara', 'rakyat',
  // Broad beat / outlet names that must not trigger clustering
  'crime', 'polit', 'politic', 'politics', 'tech', 'technology', 'econom',
  'economy', 'entertain', 'entertainment', 'travel', 'sport', 'sports',
  'busi', 'business', 'astro', 'awani', 'nst', 'bernama', 'star', 'edge',
  'harian', 'metro', 'berita', 'fmt', 'kosmo', 'utusan', 'sinar', 'malay',
  'mail', 'tribune', 'vibes', 'kini', 'malaysiakini', 'soyacincau', 'online',
]);

// Broad recurring pairs that should not force a merge on their own
const BROAD_ENTITY_BIGRAMS = new Set([
  'anwar ibrahim',
  'prime minister',
  'prime minist',
  'foreign minist',
  'home minist',
  'health minist',
  'bank negara',
  'malaysia airlin',
  'malaysia airline',
  'air asia',
  'airasia',
  'kuala lumpur',
  'perikatan nasional',
  'barisan nasional',
  'pakatan harapan',
  'united stat',
  'united nation',
  'white hous',
  'donald trump',
  'mohamad hasan',
  'madani govern',
  'home affair',
  'covid 19',
  'social media',
  'press confer',
  'high court',
  'federal court',
  'south china',
  'middle east',
  'hong kong',
]);

function applyMalaysianAliases(text: string): string {
  return text
    .toLowerCase()
    .replace(/\btok mat\b/g, 'mohamad hasan')
    .replace(/\bdsai\b|\bpmx\b/g, 'anwar ibrahim')
    .replace(/\bmas\b/g, 'malaysia airlines')
    .replace(/\bsprm\b/g, 'macc')
    .replace(/\bpn\b/g, 'perikatan nasional')
    .replace(/\bbn\b/g, 'barisan nasional')
    .replace(/\btng\b/g, 'touch n go')
    .replace(/\bm’sian\b|\bm'sian\b/g, 'malaysian');
}

function stripSyntheticBoilerplate(text: string): string {
  if (!text) return '';
  if (
    /^(live\s+.+?\s+update\s+reported\s+by|published\s+by\s+.+?\(\d|tracked\s+under\s+)/i.test(
      text.trim()
    )
  ) {
    return '';
  }
  return text
    .replace(/\bthe post\b[\s\S]*?\bappeared first on\b[^.]*\.?/gi, '')
    .replace(/\([a-z0-9.-]+\.[a-z]{2,}\)/gi, '')
    .trim();
}

function lightStem(token: string): string {
  if (token.length <= 4) return token;
  if (token.endsWith('ies') && token.length > 5) {
    return `${token.slice(0, -3)}y`;
  }
  if (token.endsWith('ing') && token.length > 6) {
    return token.slice(0, -3);
  }
  if (token.endsWith('ed') && token.length > 5) {
    return token.slice(0, -2);
  }
  if (token.endsWith('es') && token.length > 5 && !token.endsWith('ses')) {
    return token.slice(0, -2);
  }
  if (token.endsWith('s') && !token.endsWith('ss')) {
    return token.slice(0, -1);
  }
  return token;
}

export function normalizeClusterHeadline(value: string): string {
  return applyMalaysianAliases(value)
    .replace(/[^a-z0-9\u4e00-\u9fff\u0B80-\u0BFF]+/g, ' ')
    .trim();
}

function extractOrderedTokens(text: string): string[] {
  const cleaned = applyMalaysianAliases(text)
    .replace(/['’]s\b/g, '')
    .replace(/[^a-z0-9\u4e00-\u9fff\u0B80-\u0BFF]+/g, ' ')
    .trim();

  const ordered: string[] = [];
  if (!cleaned) return ordered;

  for (const raw of cleaned.split(/\s+/)) {
    if (!raw) continue;
    if (/[\u4e00-\u9fff]/.test(raw)) {
      if (raw.length <= 2) {
        ordered.push(raw);
      } else {
        for (let i = 0; i < raw.length - 1; i++) {
          ordered.push(raw.slice(i, i + 2));
        }
      }
      continue;
    }

    if (raw.length < 2 || STOPWORDS.has(raw)) continue;
    const stemmed = lightStem(raw);
    if (stemmed.length >= 2 && !STOPWORDS.has(stemmed)) {
      ordered.push(stemmed);
    }
  }

  return ordered;
}

export function extractClusterTokens(text: string): Set<string> {
  return new Set(extractOrderedTokens(text));
}

function extractSpecificBigrams(orderedTokens: string[]): Set<string> {
  const bigrams = new Set<string>();
  for (let i = 0; i < orderedTokens.length - 1; i++) {
    const a = orderedTokens[i];
    const b = orderedTokens[i + 1];
    if (a === b) continue;
    if (a.length < 3 || b.length < 3) continue;
    if (/^\d+$/.test(a) || /^\d+$/.test(b)) continue;
    if (GENERIC_NEWS_WORDS.has(a) || GENERIC_NEWS_WORDS.has(b)) continue;
    const pair = `${a} ${b}`;
    if (BROAD_ENTITY_BIGRAMS.has(pair)) continue;
    bigrams.add(pair);
  }
  return bigrams;
}

function isDistinctiveToken(token: string): boolean {
  if (/[\u4e00-\u9fff]/.test(token)) return token.length >= 2;
  if (/[\u0B80-\u0BFF]/.test(token)) return token.length >= 3;
  if (GENERIC_NEWS_WORDS.has(token) || STOPWORDS.has(token)) return false;
  return /\d/.test(token) || token.length >= 4;
}

export interface StoryMemberComparable {
  headline: string;
  preview?: string;
  originalHeadline?: string;
}

export interface StoryClusterComparable extends StoryMemberComparable {
  members?: StoryMemberComparable[];
}

export function areHeadlinesSameStory(
  headlineA: string,
  headlineB: string
): boolean {
  const normA = normalizeClusterHeadline(headlineA);
  const normB = normalizeClusterHeadline(headlineB);
  if (!normA || !normB) return false;
  if (normA === normB) return true;

  if (
    Math.min(normA.length, normB.length) >= 22 &&
    (normA.includes(normB) || normB.includes(normA))
  ) {
    return true;
  }

  const orderedA = extractOrderedTokens(headlineA);
  const orderedB = extractOrderedTokens(headlineB);
  const tokensA = new Set(orderedA);
  const tokensB = new Set(orderedB);

  const minSize = Math.min(tokensA.size, tokensB.size);
  if (minSize < 2) return false;

  const bigramsA = extractSpecificBigrams(orderedA);
  const bigramsB = extractSpecificBigrams(orderedB);
  for (const bg of bigramsA) {
    if (bigramsB.has(bg)) {
      return true;
    }
  }

  let shared = 0;
  let distinctiveShared = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) {
      shared++;
      if (isDistinctiveToken(tok)) {
        distinctiveShared++;
      }
    }
  }

  if (shared < 2) return false;

  const unionSize = tokensA.size + tokensB.size - shared;
  const jaccard = shared / unionSize;
  const overlap = shared / minSize;

  if (shared >= 3 && overlap >= 0.5) return true;
  if (shared >= 2 && jaccard >= 0.42) return true;
  if (shared >= 4 && jaccard >= 0.3) return true;
  if (distinctiveShared >= 2 && shared >= 2 && overlap >= 0.32) return true;

  return false;
}

function areSingleArticlesSameEvent(
  a: StoryMemberComparable,
  b: StoryMemberComparable
): boolean {
  if (areHeadlinesSameStory(a.headline, b.headline)) return true;
  if (
    a.originalHeadline &&
    b.originalHeadline &&
    areHeadlinesSameStory(a.originalHeadline, b.originalHeadline)
  ) {
    return true;
  }
  if (a.originalHeadline && areHeadlinesSameStory(a.originalHeadline, b.headline)) {
    return true;
  }
  if (b.originalHeadline && areHeadlinesSameStory(a.headline, b.originalHeadline)) {
    return true;
  }

  const previewA = stripSyntheticBoilerplate(a.preview ?? '');
  const previewB = stripSyntheticBoilerplate(b.preview ?? '');
  if (!previewA && !previewB) {
    return false;
  }

  const combinedA = `${a.headline} ${previewA}`.trim();
  const combinedB = `${b.headline} ${previewB}`.trim();

  const orderedA = extractOrderedTokens(combinedA);
  const orderedB = extractOrderedTokens(combinedB);
  const tokensA = new Set(orderedA);
  const tokensB = new Set(orderedB);

  const bigramsA = extractSpecificBigrams(orderedA);
  const bigramsB = extractSpecificBigrams(orderedB);
  for (const bg of bigramsA) {
    if (bigramsB.has(bg)) {
      return true;
    }
  }

  const minSize = Math.min(tokensA.size, tokensB.size);
  if (minSize < 3) return false;

  let shared = 0;
  let distinctiveShared = 0;
  for (const tok of tokensA) {
    if (tokensB.has(tok)) {
      shared++;
      if (isDistinctiveToken(tok)) {
        distinctiveShared++;
      }
    }
  }

  const overlap = shared / minSize;
  const jaccard = shared / (tokensA.size + tokensB.size - shared);

  if (distinctiveShared >= 3 && shared >= 4 && jaccard >= 0.2) return true;
  if (distinctiveShared >= 2 && shared >= 3 && overlap >= 0.42 && jaccard >= 0.22) {
    return true;
  }
  if (shared >= 4 && overlap >= 0.5) return true;

  return false;
}

export function areStoriesSameEvent(
  a: StoryClusterComparable,
  b: StoryClusterComparable
): boolean {
  const membersA: StoryMemberComparable[] = [
    {
      headline: a.headline,
      preview: a.preview,
      originalHeadline: a.originalHeadline,
    },
    ...(a.members ?? []),
  ];
  const membersB: StoryMemberComparable[] = [
    {
      headline: b.headline,
      preview: b.preview,
      originalHeadline: b.originalHeadline,
    },
    ...(b.members ?? []),
  ];

  for (const ma of membersA) {
    for (const mb of membersB) {
      if (areSingleArticlesSameEvent(ma, mb)) {
        return true;
      }
    }
  }

  return false;
}
