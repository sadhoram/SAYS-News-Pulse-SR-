import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

type LangCode = 'EN' | 'BM' | 'ZH';
type LangFilter = 'All' | LangCode;

interface FeedSourceSpec {
  url: string;
  kind: 'rss' | 'trends-rss' | 'reddit-json';
  lang: LangCode;
  defaultSource: string;
  defaultDomain: string;
  topic: string;
}

interface RawParsedArticle {
  title: string;
  snippet: string;
  relatedAngles: string[];
  source: string;
  sourceDomain: string;
  sourceUrl: string;
  lang: LangCode;
  pubDateMs: number;
  time: string;
  publishedTimestamp: string;
  trendTopic: string;
}

interface NormalizedWireStory {
  id: number;
  headline: string;
  preview: string;
  source: string;
  sourceDomain: string;
  sourceUrl?: string;
  lang: LangCode;
  langLabel: string;
  time: string;
  trendTopic: string;
  claimedBy: null;
  claimedAt: null;
  bullets: [string, string, string];
  originalHeadline: string;
  originalExcerpt: string[];
  publishedTimestamp: string;
}

const FEED_WAVES: FeedSourceSpec[][] = [
  // Wave 0: Top Malaysian Wire + Google Trends MY + Reddit r/malaysia
  [
    {
      url: 'https://trends.google.com/trending/rss?geo=MY',
      kind: 'trends-rss',
      lang: 'EN',
      defaultSource: 'GoogleTrendsMY',
      defaultDomain: 'trends.google.com',
      topic: 'Trending MY',
    },
    {
      url: 'https://news.google.com/rss?hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'GoogleNewsMY',
      defaultDomain: 'news.google.com',
      topic: 'Top Wire',
    },
    {
      url: 'https://news.google.com/rss?hl=ms-MY&gl=MY&ceid=MY:ms',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'BeritaMY',
      defaultDomain: 'news.google.com',
      topic: 'Berita Semasa',
    },
    {
      url: 'https://news.google.com/rss/search?q=%E9%A9%AC%E6%9D%A5%E8%A5%BF%E4%BA%9A&hl=zh-CN&gl=MY&ceid=MY:zh-Hans',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'ChineseWireMY',
      defaultDomain: 'news.google.com',
      topic: 'Malaysia ZH',
    },
    {
      url: 'https://www.reddit.com/r/malaysia/hot.json?limit=15',
      kind: 'reddit-json',
      lang: 'EN',
      defaultSource: 'RedditMY',
      defaultDomain: 'reddit.com/r/malaysia',
      topic: 'Viral Discussion',
    },
  ],
  // Wave 1: Direct Malaysian portals + Viral / Social Trends
  [
    {
      url: 'https://www.malaymail.com/feed/rss/malaysia',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'MalayMail',
      defaultDomain: 'malaymail.com',
      topic: 'National',
    },
    {
      url: 'https://www.freemalaysiatoday.com/feed/',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'FMT',
      defaultDomain: 'freemalaysiatoday.com',
      topic: 'Breaking',
    },
    {
      url: 'https://news.google.com/rss/search?q=viral+OR+tular+OR+Threads+OR+TikTok+Malaysia&hl=ms-MY&gl=MY&ceid=MY:ms',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'TularMY',
      defaultDomain: 'news.google.com',
      topic: 'Viral Trend',
    },
    {
      url: 'https://news.google.com/rss/search?q=吉隆坡+OR+大马+热议+OR+网民&hl=zh-CN&gl=MY&ceid=MY:zh-Hans',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'MalaysiaZH',
      defaultDomain: 'news.google.com',
      topic: 'Social Buzz',
    },
  ],
  // Wave 2: Tech, Telco, EV & Business
  [
    {
      url: 'https://soyacincau.com/feed/',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'SoyaCincau',
      defaultDomain: 'soyacincau.com',
      topic: 'Tech & EV',
    },
    {
      url: 'https://amanz.my/feed/',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'Amanz',
      defaultDomain: 'amanz.my',
      topic: 'Teknologi',
    },
    {
      url: 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'BusinessMY',
      defaultDomain: 'news.google.com',
      topic: 'Economy',
    },
    {
      url: 'https://news.google.com/rss/search?q=马来西亚+经济+OR+令吉+OR+物价&hl=zh-CN&gl=MY&ceid=MY:zh-Hans',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'EconomyZH',
      defaultDomain: 'news.google.com',
      topic: 'Economy',
    },
  ],
  // Wave 3: Metro, Transport, States & Infrastructure
  [
    {
      url: 'https://news.google.com/rss/headlines/section/topic/NATION?hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'NationMY',
      defaultDomain: 'news.google.com',
      topic: 'Metro',
    },
    {
      url: 'https://news.google.com/rss/search?q=LRT+OR+MRT+OR+Rapid+KL+OR+lebuhraya+Malaysia&hl=ms-MY&gl=MY&ceid=MY:ms',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'InfoTrafikMY',
      defaultDomain: 'news.google.com',
      topic: 'Transport',
    },
    {
      url: 'https://news.google.com/rss/search?q=槟城+OR+柔佛+OR+沙巴+OR+砂拉越+新闻&hl=zh-CN&gl=MY&ceid=MY:zh-Hans',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'RegionalZH',
      defaultDomain: 'news.google.com',
      topic: 'Regional',
    },
  ],
  // Wave 4: Entertainment, Food, Lifestyle & Sports
  [
    {
      url: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'LifestyleMY',
      defaultDomain: 'news.google.com',
      topic: 'Entertainment',
    },
    {
      url: 'https://news.google.com/rss/headlines/section/topic/SPORTS?hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'SportsMY',
      defaultDomain: 'news.google.com',
      topic: 'Sports',
    },
    {
      url: 'https://news.google.com/rss/search?q=makanan+viral+OR+konsert+OR+hiburan+Malaysia&hl=ms-MY&gl=MY&ceid=MY:ms',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'HiburanMY',
      defaultDomain: 'news.google.com',
      topic: 'Lifestyle',
    },
    {
      url: 'https://news.google.com/rss/search?q=马来西亚+美食+OR+旅游+OR+羽球&hl=zh-CN&gl=MY&ceid=MY:zh-Hans',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'LifestyleZH',
      defaultDomain: 'news.google.com',
      topic: 'Culture',
    },
  ],
];

// Simple in-memory cache per wave+lang for 90 seconds so scrolling is fast
const waveCache = new Map<string, { expiresAt: number; items: RawParsedArticle[] }>();

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;|&#160;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) =>
      String.fromCodePoint(parseInt(hex, 16))
    )
    .replace(/&#(\d+);/g, (_, dec) =>
      String.fromCodePoint(parseInt(dec, 10))
    );
}

function stripTags(input: string): string {
  return decodeHtmlEntities(input)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block: string, tagName: string): string {
  const regex = new RegExp(
    `<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`,
    'i'
  );
  const match = block.match(regex);
  return match ? match[1] : '';
}

function extractTagAttr(block: string, tagName: string, attrName: string): string {
  const regex = new RegExp(
    `<${tagName}[^>]*\\s${attrName}=["']([^"']+)["'][^>]*>`,
    'i'
  );
  const match = block.match(regex);
  return match ? match[1] : '';
}

function formatRelativeTime(pubDateMs: number): string {
  if (!Number.isFinite(pubDateMs) || pubDateMs <= 0) return 'Recently';
  const diffMs = Math.max(0, Date.now() - pubDateMs);
  const mins = Math.floor(diffMs / 60000);
  if (mins < 2) return 'Just now';
  if (mins < 60) return `${mins} mins ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs === 1) return '1 hr ago';
  if (hrs < 24) return `${hrs} hrs ago`;
  const days = Math.floor(hrs / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

function formatMytTimestamp(pubDateMs: number): string {
  if (!Number.isFinite(pubDateMs) || pubDateMs <= 0) return 'Live · MYT';
  try {
    const formatter = new Intl.DateTimeFormat('en-MY', {
      timeZone: 'Asia/Kuala_Lumpur',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return `${formatter.format(new Date(pubDateMs))} MYT`;
  } catch {
    return 'Live · MYT';
  }
}

function extractDomain(urlString: string, fallback: string): string {
  try {
    const host = new URL(urlString).hostname.replace(/^www\./, '');
    return host || fallback;
  } catch {
    return fallback;
  }
}

function normalizeSourceName(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return 'MalaysiaWire';
  return cleaned;
}

function detectLanguageHeuristic(
  text: string,
  fallback: LangCode,
  source = ''
): LangCode {
  if (/[\u4e00-\u9fff]/.test(text)) {
    return 'ZH';
  }

  const lower = ` ${text.toLowerCase()} `;
  const bmMatches =
    lower.match(
      /\b(dan|yang|untuk|dalam|kepada|dengan|pada|tidak|akan|sudah|kerana|oleh|selepas|berita|polis|kata|katanya|didakwa|dijangka|kerajaan|negeri|bukan|juga|ini|itu|bulan|tahun|bilion|juta|lelaki|wanita|kes|mahkamah|menteri|jawatan|isu|semasa|tular|hiburan|negara|hujung|mengenai|teguran|rasuah|pihak|berkata|diminta|menurut|mohon|buru|ahli|kumpulan|terancang|seramai|ditahan|mangsa|kemalangan|esok|kini|beliau|tiba|suspek|utama|dadah|seorang|remaja|kanak|ketika|selepas|sebelum|antara|terhadap|masih|berlaku|membuat|laporan|siasatan|dakwa|hukuman|bicara|pecah|amanah|pegawai|kanan|persekutuan|dengar|cabaran|perlembagaan|tangguh|terbakar|lebuhraya|penumpang|dipercayai|pitam|jatuh|landasan|lantik|teliti|cadangan|pekerja|kategori|penerima|gaji|sasar|pelaburan|tambahan|tawar|menjelang|peratus|rakyat|mula|di|ke)\b/g
    )?.length ?? 0;

  const enMatches =
    lower.match(
      /\b(the|and|for|with|from|that|this|after|against|says|amid|over|new|alleged|named|report|minister|police|government|expects|profit|year|next|lodges|considering|during|facing|sharp|drop|charged|arrested|found|killed|injured|court|probe|claim|trial|struggle|reach|trapped|projected|gains|momentum|extends|hours)\b/g
    )?.length ?? 0;

  if (bmMatches >= 2 && bmMatches >= enMatches) {
    return 'BM';
  }
  if (
    bmMatches >= 1 &&
    enMatches === 0 &&
    /\b(sinar|berita harian|harian metro|kosmo|utusan|awani|amanz|siakap|majoriti|mstar|getaran|malaysiagazette|buletin tv3|dagangnews)\b/i.test(
      source
    )
  ) {
    return 'BM';
  }
  if (enMatches >= 1 || fallback === 'ZH') {
    return 'EN';
  }
  return fallback;
}

function parseStandardRss(xml: string, spec: FeedSourceSpec): RawParsedArticle[] {
  const items: RawParsedArticle[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];

  for (const itemXml of itemMatches.slice(0, 18)) {
    let rawTitle = stripTags(extractTag(itemXml, 'title'));
    if (!rawTitle) continue;

    const sourceTag = stripTags(extractTag(itemXml, 'source'));
    const sourceUrlAttr = extractTagAttr(itemXml, 'source', 'url');
    const link = stripTags(extractTag(itemXml, 'link'));
    const pubDateStr = stripTags(extractTag(itemXml, 'pubDate'));
    const rawDescHtml = decodeHtmlEntities(extractTag(itemXml, 'description'));

    let source = sourceTag || spec.defaultSource;
    // Google News titles often end with " - Publication Name"
    if (sourceTag && rawTitle.endsWith(` - ${sourceTag}`)) {
      rawTitle = rawTitle.slice(0, -(` - ${sourceTag}`).length).trim();
    } else if (!sourceTag && rawTitle.includes(' - ')) {
      const idx = rawTitle.lastIndexOf(' - ');
      const candidateSource = rawTitle.slice(idx + 3).trim();
      if (candidateSource.length > 1 && candidateSource.length <= 32) {
        source = candidateSource;
        rawTitle = rawTitle.slice(0, idx).trim();
      }
    }

    let cleanSnippet = '';
    const relatedAngles: string[] = [];

    if (/<ol\b|<li\b/i.test(rawDescHtml)) {
      const liMatches = rawDescHtml.match(/<li\b[\s\S]*?<\/li>/gi) ?? [];
      for (const li of liMatches) {
        const anchorText = stripTags(extractTag(li, 'a'));
        const text = anchorText || stripTags(li);
        if (
          text &&
          text.length >= 24 &&
          text !== rawTitle &&
          text.toLowerCase() !== source.toLowerCase() &&
          !/see more headlines|view full coverage/i.test(text) &&
          !relatedAngles.includes(text)
        ) {
          relatedAngles.push(text);
        }
        if (relatedAngles.length >= 2) break;
      }
    } else if (!/<a\b[^>]*news\.google\.com/i.test(rawDescHtml)) {
      const stripped = stripTags(rawDescHtml)
        .replace(/See more headlines & perspectives on Google News/gi, '')
        .trim();
      if (
        stripped &&
        stripped !== rawTitle &&
        stripped.toLowerCase() !== source.toLowerCase() &&
        stripped.length >= 28
      ) {
        cleanSnippet = stripped.replace(rawTitle, '').trim() || stripped;
      }
    }

    const pubDateMs = pubDateStr ? Date.parse(pubDateStr) : Date.now();
    const detectedLang = detectLanguageHeuristic(
      `${rawTitle} ${cleanSnippet}`,
      spec.lang,
      source
    );

    items.push({
      title: rawTitle,
      snippet: cleanSnippet,
      relatedAngles,
      source: normalizeSourceName(source),
      sourceDomain: extractDomain(sourceUrlAttr || link, spec.defaultDomain),
      sourceUrl: link || sourceUrlAttr,
      lang: detectedLang,
      pubDateMs: Number.isFinite(pubDateMs) ? pubDateMs : Date.now(),
      time: formatRelativeTime(pubDateMs),
      publishedTimestamp: formatMytTimestamp(pubDateMs),
      trendTopic: spec.topic,
    });
  }

  return items;
}

function parseTrendsRss(xml: string, spec: FeedSourceSpec): RawParsedArticle[] {
  const items: RawParsedArticle[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];

  for (const itemXml of itemMatches.slice(0, 12)) {
    const trendKeyword = stripTags(extractTag(itemXml, 'title'));
    const traffic = stripTags(extractTag(itemXml, 'ht:approx_traffic'));
    const pubDateStr = stripTags(extractTag(itemXml, 'pubDate'));
    const pubDateMs = pubDateStr ? Date.parse(pubDateStr) : Date.now();

    const newsBlocks = itemXml.match(/<ht:news_item\b[\s\S]*?<\/ht:news_item>/gi) ?? [];
    const firstNews = newsBlocks[0];
    if (!firstNews) continue;

    const newsTitle = stripTags(extractTag(firstNews, 'ht:news_item_title'));
    const newsUrl = stripTags(extractTag(firstNews, 'ht:news_item_url'));
    const newsSource = stripTags(extractTag(firstNews, 'ht:news_item_source'));
    const newsSnippet = stripTags(extractTag(firstNews, 'ht:news_item_snippet'));

    if (!newsTitle) continue;

    const relatedAngles: string[] = [];
    for (const block of newsBlocks.slice(1, 3)) {
      const altTitle = stripTags(extractTag(block, 'ht:news_item_title'))
        .replace(/\s*\|\s*[^|]+$/, '')
        .trim();
      if (altTitle && altTitle !== newsTitle) {
        relatedAngles.push(altTitle);
      }
    }

    const cleanTitle = newsTitle.replace(/\s*\|\s*[^|]+$/, '').trim();
    // Skip non-Malaysian European-language sports feeds (e.g. Portuguese/Spanish) in Trends
    if (/[ãõçêîôûáéíóúàèìòùñ]/i.test(cleanTitle)) {
      continue;
    }
    const detectedLang = detectLanguageHeuristic(
      cleanTitle,
      'EN',
      newsSource
    );
    const topicLabel = traffic
      ? `Trending "${trendKeyword}" (${traffic})`
      : `Trending "${trendKeyword}"`;

    items.push({
      title: cleanTitle,
      snippet: newsSnippet,
      relatedAngles,
      source: normalizeSourceName(newsSource || spec.defaultSource),
      sourceDomain: extractDomain(newsUrl, spec.defaultDomain),
      sourceUrl: newsUrl,
      lang: detectedLang,
      pubDateMs: Number.isFinite(pubDateMs) ? pubDateMs : Date.now(),
      time: formatRelativeTime(pubDateMs),
      publishedTimestamp: formatMytTimestamp(pubDateMs),
      trendTopic: topicLabel,
    });
  }

  return items;
}

async function fetchSingleFeed(spec: FeedSourceSpec): Promise<RawParsedArticle[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);

  try {
    const res = await fetch(spec.url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; SAYSNewsPulse/1.0; +https://says.com)',
        Accept: 'application/rss+xml, application/xml, application/json, text/xml',
      },
    });
    if (!res.ok) return [];

    if (spec.kind === 'reddit-json') {
      const json = (await res.json()) as {
        data?: {
          children?: Array<{
            data?: {
              title?: string;
              selftext?: string;
              permalink?: string;
              url?: string;
              created_utc?: number;
              score?: number;
              num_comments?: number;
              stickied?: boolean;
              link_flair_text?: string;
            };
          }>;
        };
      };

      const posts = json.data?.children ?? [];
      const parsed: RawParsedArticle[] = [];

      for (const child of posts) {
        const d = child.data;
        if (!d || d.stickied || !d.title) continue;

        const pubDateMs = (d.created_utc ?? Date.now() / 1000) * 1000;
        const snippet = d.selftext
          ? d.selftext.replace(/\s+/g, ' ').trim().slice(0, 220)
          : `Active r/malaysia community thread with ${d.score ?? 0} upvotes and ${d.num_comments ?? 0} comments.`;

        const permalink = d.permalink
          ? `https://www.reddit.com${d.permalink}`
          : d.url ?? 'https://www.reddit.com/r/malaysia/';

        parsed.push({
          title: d.title.trim(),
          snippet,
          relatedAngles: [],
          source: 'RedditMY',
          sourceDomain: 'reddit.com/r/malaysia',
          sourceUrl: permalink,
          lang: detectLanguageHeuristic(d.title, 'EN'),
          pubDateMs,
          time: formatRelativeTime(pubDateMs),
          publishedTimestamp: formatMytTimestamp(pubDateMs),
          trendTopic: d.link_flair_text
            ? `r/malaysia · ${d.link_flair_text}`
            : 'Viral Discussion',
        });
      }
      return parsed;
    }

    const xml = await res.text();
    if (spec.kind === 'trends-rss') {
      return parseTrendsRss(xml, spec);
    }
    return parseStandardRss(xml, spec);
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\u4e00-\u9fff]+/g, ' ').trim();
}

async function fetchWaveArticles(
  waveIndex: number,
  langFilter: LangFilter
): Promise<RawParsedArticle[]> {
  const cacheKey = `${waveIndex}:${langFilter}`;
  const cached = waveCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.items;
  }

  const wave = FEED_WAVES[waveIndex % FEED_WAVES.length];
  const specs =
    langFilter === 'All'
      ? wave
      : FEED_WAVES.flat().filter((spec) => spec.lang === langFilter);

  const results = await Promise.all(specs.map(fetchSingleFeed));
  const merged = results.flat();

  // Deduplicate and sort newest first
  const seen = new Set<string>();
  const deduped: RawParsedArticle[] = [];
  for (const item of merged.sort((a, b) => b.pubDateMs - a.pubDateMs)) {
    if (langFilter !== 'All' && item.lang !== langFilter) continue;
    const key = normalizeText(item.title);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(item);
  }

  // If language filter is 'All', interleave EN/BM/ZH/Trends so feed feels balanced
  let ordered = deduped;
  if (langFilter === 'All') {
    const en = deduped.filter((i) => i.lang === 'EN');
    const bm = deduped.filter((i) => i.lang === 'BM');
    const zh = deduped.filter((i) => i.lang === 'ZH');
    const interleaved: RawParsedArticle[] = [];
    const maxLen = Math.max(en.length, bm.length, zh.length);
    for (let i = 0; i < maxLen; i++) {
      if (en[i]) interleaved.push(en[i]);
      if (bm[i]) interleaved.push(bm[i]);
      if (zh[i]) interleaved.push(zh[i]);
    }
    ordered = interleaved;
  }

  waveCache.set(cacheKey, {
    expiresAt: Date.now() + 90_000,
    items: ordered,
  });

  return ordered;
}

interface GeminiEnrichedItem {
  index: number;
  englishHeadline: string;
  englishPreview: string;
  bullets: [string, string, string];
}

async function enrichWithGemini(
  batch: RawParsedArticle[]
): Promise<Map<number, GeminiEnrichedItem>> {
  const enrichedMap = new Map<number, GeminiEnrichedItem>();
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY' || batch.length === 0) {
    return enrichedMap;
  }

  try {
    const payload = batch.map((item, index) => ({
      index,
      lang: item.lang,
      source: item.source,
      title: item.title,
      snippet: item.snippet,
      topic: item.trendTopic,
    }));

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `You are an editor at SAYS News Pulse in Malaysia.
For each news item below, return:
1. englishHeadline: A crisp, accurate English headline (translate if the original title is in BM or ZH; keep faithful to the facts).
2. englishPreview: A concise 1-sentence English preview.
3. bullets: Exactly 3 concise English editorial bullet points summarizing the story based strictly on the provided title, source, and snippet.

Input items:
${JSON.stringify(payload)}`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              index: { type: Type.INTEGER },
              englishHeadline: { type: Type.STRING },
              englishPreview: { type: Type.STRING },
              bullets: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['index', 'englishHeadline', 'englishPreview', 'bullets'],
          },
        },
      },
    });

    const parsed = JSON.parse(response.text ?? '[]') as Array<{
      index?: number;
      englishHeadline?: string;
      englishPreview?: string;
      bullets?: string[];
    }>;

    for (const entry of parsed) {
      if (typeof entry.index !== 'number') continue;
      if (!entry.englishHeadline?.trim()) continue;
      const b = Array.isArray(entry.bullets)
        ? entry.bullets.filter((s) => typeof s === 'string' && s.trim().length > 0)
        : [];
      enrichedMap.set(entry.index, {
        index: entry.index,
        englishHeadline: entry.englishHeadline.trim(),
        englishPreview:
          entry.englishPreview?.trim() || entry.englishHeadline.trim(),
        bullets: [
          b[0] ?? entry.englishPreview?.trim() ?? entry.englishHeadline.trim(),
          b[1] ?? `Sourced from ${batch[entry.index]?.source ?? 'Malaysian wire'}.`,
          b[2] ?? 'Editorial desk tracking Malaysian public reaction and developments.',
        ],
      });
    }
  } catch (err) {
    console.warn(
      '[api/news] Gemini enrichment skipped:',
      err instanceof Error ? err.message : String(err)
    );
  }

  return enrichedMap;
}

const translationCache = new Map<string, string>();

function getMyMemoryLangPair(lang: LangCode, text: string): string {
  if (lang === 'ZH' || /[\u4e00-\u9fff]/.test(text)) {
    return 'zh-CN|en';
  }
  return 'ms|en';
}

async function translateSingleWithMyMemory(
  text: string,
  langPair: string
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4500);

  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 450)
    )}&langpair=${encodeURIComponent(langPair)}&de=editorial@says.com`;
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;

    const data = (await res.json()) as {
      responseStatus?: number;
      responseData?: { translatedText?: string };
    };
    const translated = data?.responseData?.translatedText?.trim();
    if (
      data?.responseStatus === 200 &&
      translated &&
      !translated.startsWith('MYMEMORY WARNING') &&
      !translated.startsWith('PLEASE SELECT')
    ) {
      return decodeHtmlEntities(translated);
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function translateToEnglish(text: string, lang: LangCode): Promise<string> {
  const trimmed = text.trim();
  if (!trimmed) return '';

  const cacheKey = `${lang}:${trimmed}`;
  const cached = translationCache.get(cacheKey);
  if (cached) return cached;

  const langPair = getMyMemoryLangPair(lang, trimmed);
  const myMemoryResult = await translateSingleWithMyMemory(trimmed, langPair);
  if (myMemoryResult) {
    translationCache.set(cacheKey, myMemoryResult);
    return myMemoryResult;
  }

  // Secondary fallback via translate.googleapis.com if MyMemory fails
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(
      trimmed.slice(0, 1200)
    )}`;
    const res = await fetch(url, { signal: controller.signal });
    if (res.ok) {
      const data = (await res.json()) as [Array<[string, ...unknown[]]>?, ...unknown[]];
      const segments = Array.isArray(data?.[0]) ? data[0] : [];
      const translated = segments
        .map((seg) => (Array.isArray(seg) && typeof seg[0] === 'string' ? seg[0] : ''))
        .join('')
        .trim();
      if (translated) {
        translationCache.set(cacheKey, translated);
        return translated;
      }
    }
  } catch {
    // Ignore fallback error
  } finally {
    clearTimeout(timer);
  }

  return trimmed;
}

function needsEnglishTranslation(text: string, lang: LangCode): boolean {
  if (!text.trim()) return false;
  if (lang !== 'EN') return true;
  return /[\u4e00-\u9fff]/.test(text);
}

async function getEndlessNewsPage(params: {
  lang: LangFilter;
  page: number;
  excludeHeadlines: string[];
}): Promise<{ stories: NormalizedWireStory[]; hasMore: boolean }> {
  const PAGE_SIZE = 6;
  const excludeSet = new Set(params.excludeHeadlines.map(normalizeText));

  const waveToTryStart = params.page % FEED_WAVES.length;
  const collected: RawParsedArticle[] = [];
  const localSeen = new Set<string>();

  // Walk through waves starting at page % FEED_WAVES.length to always find unseen live stories
  for (let offset = 0; offset < FEED_WAVES.length; offset++) {
    const waveIndex = (waveToTryStart + offset) % FEED_WAVES.length;
    const waveItems = await fetchWaveArticles(waveIndex, params.lang);

    for (const item of waveItems) {
      const key = normalizeText(item.title);
      if (excludeSet.has(key) || localSeen.has(key)) continue;
      localSeen.add(key);
      collected.push(item);
      if (collected.length >= PAGE_SIZE) break;
    }

    if (collected.length >= PAGE_SIZE) break;
  }

  const batch = collected.slice(0, PAGE_SIZE);
  const enrichedMap = await enrichWithGemini(batch);

  // Translate any items not already translated by Gemini so All News is 100% English
  const translatedFallbacks = await Promise.all(
    batch.map(async (item, idx) => {
      if (enrichedMap.has(idx)) {
        return null;
      }

      const shouldTranslateTitle = needsEnglishTranslation(item.title, item.lang);
      const secondaryText =
        item.snippet || item.relatedAngles[0] || '';
      const shouldTranslateSecondary =
        Boolean(secondaryText) && needsEnglishTranslation(secondaryText, item.lang);

      // Combine title + secondary text with newline into 1 single call when short enough
      let headlineEn = item.title;
      let secondaryEn = secondaryText;

      if (
        shouldTranslateTitle &&
        shouldTranslateSecondary &&
        item.title.length + secondaryText.length + 1 <= 430
      ) {
        const joined = `${item.title}\n${secondaryText}`;
        const translatedJoined = await translateToEnglish(joined, item.lang);
        const parts = translatedJoined.split(/\n+/);
        if (parts.length >= 2) {
          headlineEn = parts[0].trim();
          secondaryEn = parts.slice(1).join(' ').trim();
        } else {
          headlineEn = translatedJoined;
          secondaryEn = await translateToEnglish(secondaryText, item.lang);
        }
      } else {
        const [tEn, sEn] = await Promise.all([
          shouldTranslateTitle
            ? translateToEnglish(item.title, item.lang)
            : Promise.resolve(item.title),
          shouldTranslateSecondary
            ? translateToEnglish(secondaryText, item.lang)
            : Promise.resolve(secondaryText),
        ]);
        headlineEn = tEn;
        secondaryEn = sEn;
      }

      const topicEn = /[\u4e00-\u9fff]/.test(item.trendTopic)
        ? await translateToEnglish(item.trendTopic, 'ZH')
        : item.trendTopic;

      return {
        headlineEn,
        snippetEn: item.snippet ? secondaryEn : '',
        anglesEn: item.snippet ? [] : secondaryEn ? [secondaryEn] : [],
        topicEn,
      };
    })
  );

  const baseId = Date.now() * 100;

  const stories: NormalizedWireStory[] = batch.map((item, idx) => {
    const aiItem = enrichedMap.get(idx);
    const fb = translatedFallbacks[idx];

    const headline = aiItem?.englishHeadline || fb?.headlineEn || item.title;
    const topicEn = fb?.topicEn || item.trendTopic;

    const preview =
      aiItem?.englishPreview ||
      fb?.snippetEn ||
      fb?.anglesEn?.[0] ||
      `Live ${topicEn} update reported by ${item.source} (${item.sourceDomain}).`;

    const bullets: [string, string, string] = aiItem?.bullets ?? [
      headline,
      fb?.snippetEn ||
        fb?.anglesEn?.[0] ||
        `Reported by ${item.source} (${item.sourceDomain}) ${item.time}.`,
      fb?.anglesEn?.[1] ||
        `Tracked under ${topicEn} on the Malaysian editorial wire (${item.publishedTimestamp}).`,
    ];

    const langLabel =
      item.lang === 'BM'
        ? 'Translated from BM'
        : item.lang === 'ZH'
          ? 'Translated from ZH'
          : 'EN';

    const originalExcerpt = item.snippet
      ? [item.snippet]
      : item.relatedAngles.length > 0
        ? item.relatedAngles
        : [`Published by ${item.source} (${item.publishedTimestamp}).`];

    return {
      id: baseId + idx + 1,
      headline,
      preview,
      source: item.source,
      sourceDomain: item.sourceDomain,
      sourceUrl: item.sourceUrl,
      lang: item.lang,
      langLabel,
      time: item.time,
      trendTopic: topicEn,
      claimedBy: null,
      claimedAt: null,
      bullets,
      originalHeadline: item.title,
      originalExcerpt,
      publishedTimestamp: item.publishedTimestamp,
    };
  });

  return {
    stories,
    hasMore: stories.length > 0,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.post('/api/news', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        lang?: unknown;
        page?: unknown;
        excludeHeadlines?: unknown;
      };

      const langRaw = typeof body.lang === 'string' ? body.lang : 'All';
      const lang: LangFilter =
        langRaw === 'EN' || langRaw === 'BM' || langRaw === 'ZH' ? langRaw : 'All';

      const page =
        typeof body.page === 'number' && Number.isFinite(body.page) && body.page >= 0
          ? Math.floor(body.page)
          : 0;

      const excludeHeadlines = Array.isArray(body.excludeHeadlines)
        ? body.excludeHeadlines
            .filter((item): item is string => typeof item === 'string')
            .slice(-150)
        : [];

      const result = await getEndlessNewsPage({
        lang,
        page,
        excludeHeadlines,
      });

      if (result.stories.length === 0 && page === 0) {
        res.status(502).json({
          error:
            'Unable to reach live Malaysian news feeds right now. Please try again.',
        });
        return;
      }

      res.json({
        stories: result.stories,
        page,
        hasMore: result.hasMore,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      const errObj = error as Error & { status?: number };
      const message =
        errObj.message || 'Unable to fetch live Malaysian news stories right now.';
      console.error('[api/news] error:', message);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SAYS News Pulse server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
