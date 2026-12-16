import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  areHeadlinesSameStory,
  areStoriesSameEvent,
  normalizeClusterHeadline,
} from './src/utils/storyClustering.ts';
import {
  assessStoryVelocity,
  type VelocityInput,
} from './src/utils/storyVelocity.ts';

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

type LangCode = 'EN' | 'BM' | 'ZH' | 'TA';
type LangFilter = 'All' | LangCode;
type BeatCategory =
  | 'Travel'
  | 'Tech'
  | 'Economy'
  | 'Entertainment'
  | 'Crime'
  | 'Politics'
  | 'Reddit';
type BeatFilter = 'All Beats' | BeatCategory;

const MAX_ARTICLE_AGE_MS = 24 * 60 * 60 * 1000;

interface FeedSourceSpec {
  url: string;
  kind: 'rss' | 'trends-rss' | 'reddit-json' | 'reddit-arctic';
  lang: LangCode;
  defaultSource: string;
  defaultDomain: string;
  topic: string;
  beat: BeatCategory;
  autoClassifyBeat?: boolean;
  subredditDisplay?: string;
}

interface ClusterSourceItem {
  source: string;
  sourceDomain: string;
  sourceUrl?: string;
  headline: string;
  lang: LangCode;
  time: string;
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
  beat: BeatCategory;
  engagement?: VelocityInput['engagement'];
  mergedSources?: Array<{
    source: string;
    sourceDomain: string;
    sourceUrl: string;
    title: string;
    lang: LangCode;
    time: string;
    snippet: string;
    engagement?: VelocityInput['engagement'];
  }>;
}

interface NormalizedWireStory {
  id: number;
  headline: string;
  preview: string;
  source: string;
  sourceDomain: string;
  sourceUrl?: string;
  lang: LanguageCode;
  langLabel: string;
  time: string;
  trendTopic: string;
  beat: BeatCategory;
  clusterSources?: ClusterSourceItem[];
  isHeatingUp?: boolean;
  velocityReason?: string;
  claimedBy: null;
  claimedAt: null;
  bullets: [string, string, string];
  originalHeadline: string;
  originalExcerpt: string[];
  publishedTimestamp: string;
}

type LanguageCode = LangCode;

const FEED_WAVES: FeedSourceSpec[][] = [
  // Wave 0: Top Malaysian Wire + Google Trends MY + Reddit r/malaysia (last 24h)
  [
    {
      url: 'https://trends.google.com/trending/rss?geo=MY',
      kind: 'trends-rss',
      lang: 'EN',
      defaultSource: 'GoogleTrendsMY',
      defaultDomain: 'trends.google.com',
      topic: 'Trending MY',
      beat: 'Entertainment',
      autoClassifyBeat: true,
    },
    {
      url: 'https://news.google.com/rss?hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'GoogleNewsMY',
      defaultDomain: 'news.google.com',
      topic: 'Top Wire',
      beat: 'Politics',
      autoClassifyBeat: true,
    },
    {
      url: 'https://news.google.com/rss?hl=ms-MY&gl=MY&ceid=MY:ms',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'BeritaMY',
      defaultDomain: 'news.google.com',
      topic: 'Berita Semasa',
      beat: 'Politics',
      autoClassifyBeat: true,
    },
    {
      url: 'https://news.google.com/rss?hl=zh-CN&gl=MY&ceid=MY:zh-Hans',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'GoogleNewsZH',
      defaultDomain: 'news.google.com',
      topic: 'Malaysia ZH',
      beat: 'Politics',
      autoClassifyBeat: true,
    },
    {
      url: 'https://www.malaysiakini.com/rss/zh/news.rss',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'MalaysiakiniZH',
      defaultDomain: 'malaysiakini.com',
      topic: 'Malaysia ZH',
      beat: 'Politics',
      autoClassifyBeat: true,
    },
    {
      url: 'https://news.google.com/rss/search?q=%E9%A9%AC%E6%9D%A5%E8%A5%BF%E4%BA%9A+when:1d&hl=zh-CN&gl=MY&ceid=MY:zh-Hans',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'ChineseWireMY',
      defaultDomain: 'news.google.com',
      topic: 'Malaysia ZH',
      beat: 'Politics',
      autoClassifyBeat: true,
    },
    {
      url: 'https://makkalosai.com.my/feed/',
      kind: 'rss',
      lang: 'TA',
      defaultSource: 'Makkal Osai',
      defaultDomain: 'makkalosai.com.my',
      topic: 'Malaysia Tamil',
      beat: 'Politics',
      autoClassifyBeat: true,
    },
    {
      url: 'https://astroulagam.com.my/rss.xml',
      kind: 'rss',
      lang: 'TA',
      defaultSource: 'Astro Ulagam',
      defaultDomain: 'astroulagam.com.my',
      topic: 'Malaysia Tamil',
      beat: 'Entertainment',
      autoClassifyBeat: true,
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent('மலேசியா when:1d')}&hl=ta&gl=MY&ceid=MY:ta`,
      kind: 'rss',
      lang: 'TA',
      defaultSource: 'TamilWireMY',
      defaultDomain: 'news.google.com',
      topic: 'Malaysia Tamil',
      beat: 'Politics',
      autoClassifyBeat: true,
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent('(site:makkalosai.com.my OR site:malaysiananban.com.my OR site:vanakkammalaysia.com.my OR site:vanakkammalaysia.com OR site:astroulagam.com.my OR site:bernama.com/tam OR site:selliyal.com OR site:tamilmalar.my OR site:tamilnesan.com)')}&hl=ta&gl=MY&ceid=MY:ta`,
      kind: 'rss',
      lang: 'TA',
      defaultSource: 'TamilPortalsMY',
      defaultDomain: 'news.google.com',
      topic: 'Malaysia Tamil',
      beat: 'Politics',
      autoClassifyBeat: true,
    },
    {
      url: 'https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=malaysia&after={after24h}&limit=25&sort=desc',
      kind: 'reddit-arctic',
      lang: 'EN',
      defaultSource: 'r/Malaysia',
      defaultDomain: 'reddit.com/r/Malaysia',
      topic: 'r/Malaysia',
      beat: 'Reddit',
      subredditDisplay: 'r/Malaysia',
    },
    {
      url: 'https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=Malaysianow&after={after24h}&limit=15&sort=desc',
      kind: 'reddit-arctic',
      lang: 'EN',
      defaultSource: 'r/Malaysianow',
      defaultDomain: 'reddit.com/r/Malaysianow',
      topic: 'r/Malaysianow',
      beat: 'Reddit',
      subredditDisplay: 'r/Malaysianow',
    },
    {
      url: 'https://news.google.com/rss/search?q=(%22on+Threads%22+OR+%22di+Threads%22+OR+viral+OR+tular)+Malaysia+when:1d&hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'ThreadsBuzzMY',
      defaultDomain: 'threads.com',
      topic: 'Social Velocity',
      beat: 'Entertainment',
      autoClassifyBeat: true,
    },
  ],
  // Wave 1: Politics & Crime (last 24h)
  [
    {
      url: 'https://www.malaymail.com/feed/rss/malaysia',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'MalayMail',
      defaultDomain: 'malaymail.com',
      topic: 'Malaysia',
      beat: 'Politics',
      autoClassifyBeat: true,
    },
    {
      url: 'https://www.freemalaysiatoday.com/feed/',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'FMT',
      defaultDomain: 'freemalaysiatoday.com',
      topic: 'Malaysia',
      beat: 'Politics',
      autoClassifyBeat: true,
    },
    {
      url: 'https://news.google.com/rss/search?q=(Malaysia+politics+OR+parliament+OR+cabinet+OR+minister+OR+Anwar)+when:1d&hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'PoliticsMY',
      defaultDomain: 'news.google.com',
      topic: 'Politics',
      beat: 'Politics',
    },
    {
      url: 'https://news.google.com/rss/search?q=(politik+OR+parlimen+OR+menteri+OR+kerajaan)+Malaysia+when:1d&hl=ms-MY&gl=MY&ceid=MY:ms',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'PolitikMY',
      defaultDomain: 'news.google.com',
      topic: 'Politics',
      beat: 'Politics',
    },
    {
      url: 'https://news.google.com/rss/headlines/section/topic/NATION?hl=zh-CN&gl=MY&ceid=MY:zh-Hans',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'PoliticsZH',
      defaultDomain: 'news.google.com',
      topic: 'Politics',
      beat: 'Politics',
      autoClassifyBeat: true,
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent('(அரசியல் OR நாடாளுமன்றம் OR அமைச்சர் OR பிரதமர்) மலேசியா when:1d')}&hl=ta&gl=MY&ceid=MY:ta`,
      kind: 'rss',
      lang: 'TA',
      defaultSource: 'PoliticsTA',
      defaultDomain: 'news.google.com',
      topic: 'Politics',
      beat: 'Politics',
    },
    {
      url: 'https://news.google.com/rss/search?q=(police+OR+arrested+OR+charged+OR+crime+OR+court+OR+fraud)+Malaysia+when:1d&hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'CrimeWatchMY',
      defaultDomain: 'news.google.com',
      topic: 'Crime',
      beat: 'Crime',
    },
    {
      url: 'https://news.google.com/rss/search?q=(polis+OR+ditahan+OR+mahkamah+OR+jenayah+OR+siasatan)+Malaysia+when:1d&hl=ms-MY&gl=MY&ceid=MY:ms',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'JenayahMY',
      defaultDomain: 'news.google.com',
      topic: 'Crime',
      beat: 'Crime',
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent('(警方 OR 逮捕 OR 法庭 OR 罪案 OR 诈骗) 马来西亚 when:1d')}&hl=zh-CN&gl=MY&ceid=MY:zh-Hans`,
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'CrimeZH',
      defaultDomain: 'news.google.com',
      topic: 'Crime',
      beat: 'Crime',
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent('(போலீஸ் OR கைது OR நீதிமன்றம் OR குற்றம் OR மோசடி) மலேசியா when:1d')}&hl=ta&gl=MY&ceid=MY:ta`,
      kind: 'rss',
      lang: 'TA',
      defaultSource: 'CrimeTA',
      defaultDomain: 'news.google.com',
      topic: 'Crime',
      beat: 'Crime',
    },
  ],
  // Wave 2: Tech & Economy (last 24h)
  [
    {
      url: 'https://soyacincau.com/feed/',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'SoyaCincau',
      defaultDomain: 'soyacincau.com',
      topic: 'Tech',
      beat: 'Tech',
    },
    {
      url: 'https://amanz.my/feed/',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'Amanz',
      defaultDomain: 'amanz.my',
      topic: 'Tech',
      beat: 'Tech',
    },
    {
      url: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'TechMY',
      defaultDomain: 'news.google.com',
      topic: 'Tech',
      beat: 'Tech',
    },
    {
      url: 'https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=zh-CN&gl=MY&ceid=MY:zh-Hans',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'TechZH',
      defaultDomain: 'news.google.com',
      topic: 'Tech',
      beat: 'Tech',
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent('(தொழில்நுட்பம் OR செயற்கை நுண்ணறிவு OR டிஜிட்டல் OR இணையம்) மலேசியா when:1d')}&hl=ta&gl=MY&ceid=MY:ta`,
      kind: 'rss',
      lang: 'TA',
      defaultSource: 'TechTA',
      defaultDomain: 'news.google.com',
      topic: 'Tech',
      beat: 'Tech',
    },
    {
      url: 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'BusinessMY',
      defaultDomain: 'news.google.com',
      topic: 'Economy',
      beat: 'Economy',
    },
    {
      url: 'https://news.google.com/rss/search?q=(ekonomi+OR+ringgit+OR+Bank+Negara+OR+Bursa)+Malaysia+when:1d&hl=ms-MY&gl=MY&ceid=MY:ms',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'EkonomiMY',
      defaultDomain: 'news.google.com',
      topic: 'Economy',
      beat: 'Economy',
    },
    {
      url: 'https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=zh-CN&gl=MY&ceid=MY:zh-Hans',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'EconomyZH',
      defaultDomain: 'news.google.com',
      topic: 'Economy',
      beat: 'Economy',
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent('(பொருளாதாரம் OR ரிங்கிட் OR வணிகம் OR முதலீடு) மலேசியா when:1d')}&hl=ta&gl=MY&ceid=MY:ta`,
      kind: 'rss',
      lang: 'TA',
      defaultSource: 'EconomyTA',
      defaultDomain: 'news.google.com',
      topic: 'Economy',
      beat: 'Economy',
    },
  ],
  // Wave 3: Entertainment & Travel (last 24h)
  [
    {
      url: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'EntertainmentMY',
      defaultDomain: 'news.google.com',
      topic: 'Entertainment',
      beat: 'Entertainment',
    },
    {
      url: 'https://news.google.com/rss/search?q=(hiburan+OR+selebriti+OR+konsert+OR+artis+OR+filem)+Malaysia+when:1d&hl=ms-MY&gl=MY&ceid=MY:ms',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'HiburanMY',
      defaultDomain: 'news.google.com',
      topic: 'Entertainment',
      beat: 'Entertainment',
    },
    {
      url: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=zh-CN&gl=MY&ceid=MY:zh-Hans',
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'EntertainmentZH',
      defaultDomain: 'news.google.com',
      topic: 'Entertainment',
      beat: 'Entertainment',
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent('(சினிமா OR இசை OR பொழுதுபோக்கு OR நடிகர் OR வைரல்) மலேசியா when:1d')}&hl=ta&gl=MY&ceid=MY:ta`,
      kind: 'rss',
      lang: 'TA',
      defaultSource: 'EntertainmentTA',
      defaultDomain: 'news.google.com',
      topic: 'Entertainment',
      beat: 'Entertainment',
    },
    {
      url: 'https://news.google.com/rss/search?q=(travel+OR+tourism+OR+airline+OR+AirAsia+OR+KLIA)+Malaysia+when:1d&hl=en-MY&gl=MY&ceid=MY:en',
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'TravelMY',
      defaultDomain: 'news.google.com',
      topic: 'Travel',
      beat: 'Travel',
    },
    {
      url: 'https://news.google.com/rss/search?q=(pelancongan+OR+penerbangan+OR+KLIA+OR+AirAsia)+Malaysia+when:1d&hl=ms-MY&gl=MY&ceid=MY:ms',
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'PelanconganMY',
      defaultDomain: 'news.google.com',
      topic: 'Travel',
      beat: 'Travel',
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent('(旅游 OR 航班 OR 机场 OR 亚航) 马来西亚 when:1d')}&hl=zh-CN&gl=MY&ceid=MY:zh-Hans`,
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'TravelZH',
      defaultDomain: 'news.google.com',
      topic: 'Travel',
      beat: 'Travel',
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent('(சுற்றுலா OR விமானம் OR ஏர் ஏசியா OR பயணிகள்) மலேசியா when:1d')}&hl=ta&gl=MY&ceid=MY:ta`,
      kind: 'rss',
      lang: 'TA',
      defaultSource: 'TravelTA',
      defaultDomain: 'news.google.com',
      topic: 'Travel',
      beat: 'Travel',
    },
  ],
];

const MALAYSIA_REDDIT_SPECS: FeedSourceSpec[] = [
  {
    url: 'https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=malaysia&after={after24h}&limit=25&sort=desc',
    kind: 'reddit-arctic',
    lang: 'EN',
    defaultSource: 'r/Malaysia',
    defaultDomain: 'reddit.com/r/Malaysia',
    topic: 'r/Malaysia',
    beat: 'Reddit',
    subredditDisplay: 'r/Malaysia',
  },
  {
    url: 'https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=Malaysianow&after={after24h}&limit=20&sort=desc',
    kind: 'reddit-arctic',
    lang: 'EN',
    defaultSource: 'r/Malaysianow',
    defaultDomain: 'reddit.com/r/Malaysianow',
    topic: 'r/Malaysianow',
    beat: 'Reddit',
    subredditDisplay: 'r/Malaysianow',
  },
  {
    url: 'https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=Malaysians&after={after24h}&limit=25&sort=desc',
    kind: 'reddit-arctic',
    lang: 'EN',
    defaultSource: 'r/Malaysians',
    defaultDomain: 'reddit.com/r/Malaysians',
    topic: 'r/Malaysians',
    beat: 'Reddit',
    subredditDisplay: 'r/Malaysians',
  },
  {
    url: 'https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=KualaLumpur&after={after24h}&limit=25&sort=desc',
    kind: 'reddit-arctic',
    lang: 'EN',
    defaultSource: 'r/KualaLumpur',
    defaultDomain: 'reddit.com/r/KualaLumpur',
    topic: 'r/KualaLumpur',
    beat: 'Reddit',
    subredditDisplay: 'r/KualaLumpur',
  },
  {
    url: 'https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=ExpatInMalaysia&after={after24h}&limit=20&sort=desc',
    kind: 'reddit-arctic',
    lang: 'EN',
    defaultSource: 'r/ExpatInMalaysia',
    defaultDomain: 'reddit.com/r/ExpatInMalaysia',
    topic: 'r/ExpatInMalaysia',
    beat: 'Reddit',
    subredditDisplay: 'r/ExpatInMalaysia',
  },
  {
    url: 'https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=MalaysianFood&after={after24h}&limit=20&sort=desc',
    kind: 'reddit-arctic',
    lang: 'EN',
    defaultSource: 'r/Malaysianfood',
    defaultDomain: 'reddit.com/r/Malaysianfood',
    topic: 'r/Malaysianfood',
    beat: 'Reddit',
    subredditDisplay: 'r/Malaysianfood',
  },
  {
    url: `https://news.google.com/rss/search?q=${encodeURIComponent(
      '(site:reddit.com/r/malaysia OR site:reddit.com/r/Malaysianow OR site:reddit.com/r/malaysians OR site:reddit.com/r/KualaLumpur OR site:reddit.com/r/ExpatInMalaysia OR site:reddit.com/r/Malaysianfood) when:1d'
    )}&hl=en-MY&gl=MY&ceid=MY:en`,
    kind: 'rss',
    lang: 'EN',
    defaultSource: 'r/Malaysia',
    defaultDomain: 'reddit.com/r/Malaysia',
    topic: 'Malaysian Reddit',
    beat: 'Reddit',
  },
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

function isForeignNonMalaysianText(text: string): boolean {
  // Reject non-Malaysian scripts (Burmese, Thai, Cyrillic, Arabic, Devanagari, Hangul, Vietnamese)
  if (
    /[\u1000-\u109F\u0E00-\u0E7F\u0400-\u04FF\u0600-\u06FF\u0900-\u097F\uAC00-\uD7AF\u1EA0-\u1EF9]/.test(
      text
    )
  ) {
    return true;
  }
  // Reject Turkish-specific (ğ, ş, ı, İ, ç) and Spanish/Portuguese-specific (ã, õ, ñ, ¿, ¡) characters
  if (/[ğşçıİĞŞãõñ¿¡]/.test(text)) {
    return true;
  }
  return false;
}

function detectLanguageHeuristic(
  text: string,
  fallback: LangCode,
  _source = ''
): LangCode {
  if (/[\u4e00-\u9fff]/.test(text)) {
    return 'ZH';
  }
  if (/[\u0B80-\u0BFF]/.test(text)) {
    return 'TA';
  }

  const lower = ` ${text.toLowerCase()} `;
  const bmMatches =
    lower.match(
      /\b(dan|yang|untuk|dalam|kepada|dengan|pada|tidak|akan|sudah|telah|sedang|kerana|oleh|selepas|sebelum|semasa|berita|polis|kata|katanya|berkata|mengatakan|didakwa|mendakwa|dijangka|kerajaan|negeri|bukan|juga|ini|itu|bulan|tahun|bilion|juta|lelaki|wanita|kes|mahkamah|menteri|jawatan|isu|tular|hiburan|negara|mengenai|teguran|rasuah|pihak|diminta|menurut|mohon|buru|ahli|kumpulan|terancang|seramai|ditahan|menahan|tahan|mangsa|kemalangan|esok|kini|beliau|tiba|suspek|utama|dadah|seorang|remaja|kanak|ketika|antara|terhadap|masih|berlaku|membuat|laporan|siasatan|menyiasat|dakwa|hukuman|bicara|pecah|amanah|pegawai|kanan|persekutuan|dengar|didengar|cabaran|perlembagaan|tangguh|terbakar|lebuhraya|penumpang|dipercayai|pitam|jatuh|landasan|lantik|teliti|cadangan|pekerja|kategori|penerima|gaji|sasar|pelaburan|tambahan|tawar|menjelang|peratus|rakyat|mula|di|ke|kalau|saya|aku|kami|kita|awak|kamu|mereka|daripada|lebih|hebat|menang|kalah|boleh|mahu|nak|kena|tahu|buat|jadi|macam|memang|tapi|tetapi|sebab|belum|pernah|lagi|sahaja|pula|pun|sangat|ramai|orang|bakal|kongsi|pentas|bersama|waris|seni|keluarga|bola|sepak|makin|hilang|tubuh|jawatankuasa|berhubung|kematian|lawatan|perluas|rangkaian|perkhidmatan|bekerjasama|dibawa|pulang|direman|syarikat|emas|panggil|pengurusan|tertinggi|guna|pelaku|jenayah|seksual|membina|bakat|menghubungkan|ilmu|masa|depan|ekonomi|konsert|penonton|misteri|kampung|teater|gabungkan|serta|bagi|perlu|hendak|supaya|hingga|sehingga|walaupun|apabila|bahawa|berjaya|gagal|pemandu|kenderaan|jalan|raya|bandar|daerah|kawasan|pusat|hospital|pesakit|pendakwaan|saksi|tertuduh|pesalah|harga|jualan|pelancong|pelancongan|filem|lagu|artis|perkukuh|daya|saing|menyeluruh|penting|kecairan|pasaran|modal|mencukupi|menyokong|rujuk|persoalan|perlembagaan|syaitan|hidup|waspada|ingatkan|berwaspada|utara|tipu|saman|bayar|naik|turun|lulus|tolak|minta|desak|gesa|dedah|bongkar|terima|beri|ambil|hantar|keluar|masuk|cari|jumpa|maut|cedera|parah|bantu|buka|tutup|tukar|ganti|pilih|undi|jual|beli|cukai|bantuan|kilang|kedai|pasar|sekolah|pelajar|doktor|hakim|peguam|penjara|denda|bunuh|rompak|samun|curi|bakar|banjir|jerebu|hujan|semalam|hari|minggu|pagi|petang|malam|baharu|cepat|lambat|tiada|tak|terus|segera|akibat|punca|tindakan|keputusan|kenyataan|amaran|kejadian|insiden|warganet|penduduk|anak|ibu|bapa|ketua|pemimpin|pengarah|pengerusi|timbalan|anggota|kakitangan|majikan|pengguna|peniaga|pelanggan|perdana|menteri)\b/g
    )?.length ?? 0;

  const enMatches =
    lower.match(
      /\b(the|is|are|was|were|has|have|had|will|would|could|should|in|on|at|to|of|by|as|into|and|for|with|from|that|this|after|against|says|say|said|amid|over|new|alleged|named|report|reports|minister|police|government|expects|profit|year|next|lodges|considering|during|facing|sharp|drop|charged|arrested|found|killed|injured|court|probe|claim|trial|struggle|reach|trapped|projected|gains|momentum|extends|hours|urges|warns|calls|opens|launches|reveals|announces|shows|finds|makes|gets|takes|gives|hits|wins|loses|plans|seeks|faces|eyes|backs|vows|slams|probes|seizes|nabs|breaks|shares|invests|signs|targets|raises|drops|despite|expected|under|between|about|regarding)\b/g
    )?.length ?? 0;

  if (bmMatches >= 2 && bmMatches >= enMatches) {
    return 'BM';
  }
  if (bmMatches >= 1 && enMatches === 0) {
    return 'BM';
  }
  if (enMatches >= 1 || fallback === 'ZH' || fallback === 'TA') {
    return 'EN';
  }
  return fallback;
}

function classifyBeatHeuristic(
  text: string,
  fallback: BeatCategory
): BeatCategory {
  const lower = ` ${text.toLowerCase()} `;
  if (
    /(\bpolice\b|\bpolis\b|\barrest|\bditahan\b|\bcourt\b|\bmahkamah\b|\bcrime\b|\bjenayah\b|\bmurder\b|\bbunuh\b|\bfraud\b|\bscam\b|\bdrug\b|\bdadah\b|\brape\b|\brobbery\b|\bsamun\b|\bcharged\b|\bdidakwa\b|\binvestigat|\bsiasat|\bsuspect\b|\bsuspek\b|\bmacc\b|\bsprm\b|警方|逮捕|法庭|罪案|诈骗|போலீஸ்|கைது|நீதிமன்றம்|குற்றம்|மோசடி|விசாரணை|கொலை)/i.test(
      lower
    )
  ) {
    return 'Crime';
  }
  if (
    /(\bparliament\b|\bparlimen\b|\bminister\b|\bmenteri\b|\bcabinet\b|\bkabinet\b|\bpm\b|\banwar\b|\bumno\b|\bpas\b|\bdap\b|\bpkr\b|\bmadani\b|\belection\b|\bpilihan raya\b|\bpolitic|\bpolitik\b|\bpolicy\b|\bdasar\b|\bgovernment\b|\bkerajaan\b|国会|部长|首相|政治|政府|நாடாளுமன்றம்|அமைச்சர்|பிரதமர்|அரசியல்|அரசாங்கம்|தேர்தல்|அன்வார்)/i.test(
      lower
    )
  ) {
    return 'Politics';
  }
  if (
    /(\btravel\b|\btourism\b|\bpelancongan\b|\bflight\b|\bpenerbangan\b|\bairline|\bairasia\b|\bmalaysia airlines\b|\bklia\b|\bairport\b|\bhotel\b|\bresort\b|\bvisa\b|\bcuti\b|\bholiday\b|\blangkawi\b|旅游|航班|机场|签证|酒店|சுற்றுலா|விமானம்|ஏர் ஏசியா|ஹோட்டல்|விடுமுறை)/i.test(
      lower
    )
  ) {
    return 'Travel';
  }
  if (
    /(\beconomy\b|\bekonomi\b|\bringgit\b|\bbank negara\b|\bbnm\b|\bbursa\b|\binflation\b|\bgdp\b|\btrade\b|\btariff|\binvestment\b|\bpelaburan\b|\btax\b|\bcukai\b|\bsubsid|\bprice\b|\bharga\b|\bsalary\b|\bgaji\b|经济|令吉|股市|通胀|投资|贸易|பொருளாதாரம்|ரிங்கிட்|வணிகம்|முதலீடு|வரி|விலை|சம்பளம்)/i.test(
      lower
    )
  ) {
    return 'Economy';
  }
  if (
    /(\btech\b|\bteknologi\b|\bai\b|\bapple\b|\biphone\b|\bsamsung\b|\belectric vehicle\b|\bev\b|\b5g\b|\btelco\b|\bcyber|\bapp\b|\bsoftware\b|\bdigital\b|\bsemiconductor\b|\bdata centre\b|科技|人工智能|电动车|芯片|数据中心|தொழில்நுட்பம்|செயற்கை நுண்ணறிவு|டிஜிட்டல்|இணையம்|செயலி)/i.test(
      lower
    )
  ) {
    return 'Tech';
  }
  if (
    /(\bentertainment\b|\bhiburan\b|\bconcert\b|\bkonsert\b|\bcelebrity\b|\bselebriti\b|\bartist\b|\bartis\b|\bmovie\b|\bfilm\b|\bfilem\b|\bnetflix\b|\bmusic\b|\bsinger\b|\bpenyanyi\b|\bbts\b|\bk-pop\b|\bviral\b|\btular\b|\bdrama\b|娱乐|演唱会|艺人|电影|明星|சினிமா|இசை|பொழுதுபோக்கு|நடிகர்|நடிகை|வைரல்|திரையுலகம்|பாடகர்)/i.test(
      lower
    )
  ) {
    return 'Entertainment';
  }
  return fallback;
}

function isWithinLast24Hours(pubDateMs: number, nowMs: number = Date.now()): boolean {
  if (!Number.isFinite(pubDateMs) || pubDateMs <= 0) return false;
  return pubDateMs >= nowMs - MAX_ARTICLE_AGE_MS && pubDateMs <= nowMs + 30 * 60 * 1000;
}

function parseStandardRss(xml: string, spec: FeedSourceSpec): RawParsedArticle[] {
  const items: RawParsedArticle[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const nowMs = Date.now();

  for (const itemXml of itemMatches.slice(0, 18)) {
    let rawTitle = stripTags(extractTag(itemXml, 'title'));
    if (!rawTitle) continue;
    // Skip unrelated non-Malaysian foreign-script or Turkish/Portuguese/Spanish articles
    if (isForeignNonMalaysianText(rawTitle)) {
      continue;
    }

    const sourceTag = stripTags(extractTag(itemXml, 'source'));
    const sourceUrlAttr = extractTagAttr(itemXml, 'source', 'url');
    const link = stripTags(extractTag(itemXml, 'link'));
    const pubDateStr = stripTags(extractTag(itemXml, 'pubDate'));
    const rawDescHtml = decodeHtmlEntities(extractTag(itemXml, 'description'));

    const pubDateMs = pubDateStr ? Date.parse(pubDateStr) : 0;
    if (!isWithinLast24Hours(pubDateMs, nowMs)) continue;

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

    const extractedDomain = extractDomain(sourceUrlAttr || link, spec.defaultDomain);
    if (
      spec.lang === 'TA' &&
      (/(tamilmurasu\.com\.sg|dailythanthi\.com|dinamalar\.com|dinamani\.com|hindutamil\.in|vikatan\.com|puthiyathalaimurai\.com|polimernews\.com|thanthitv\.com|oneindia\.com|asianetnews\.com|ibctamil\.com|lankasri\.com|tamilwin\.com|virakesari\.lk|thinakaran\.lk)/i.test(
        extractedDomain
      ) ||
        /^(overview:\s*latest news|latest news\s*[-–|]|quick news\s*&?\s*shorts)/i.test(
          rawTitle
        ))
    ) {
      continue;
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
        .replace(/\bThe post\b[\s\S]*?\bappeared first on\b[\s\S]*$/i, '')
        .replace(/\bappeared first on\b[\s\S]*$/i, '')
        .replace(/\[\s*(?:\.{3}|…)\s*\]\s*$/g, '')
        .trim();
      const withoutTitle = stripped.replace(rawTitle, '').trim();
      const candidateSnippet = withoutTitle.length >= 28 ? withoutTitle : stripped;
      if (
        candidateSnippet &&
        candidateSnippet !== rawTitle &&
        candidateSnippet.toLowerCase() !== source.toLowerCase() &&
        candidateSnippet.length >= 28
      ) {
        cleanSnippet = candidateSnippet;
      }
    }

    const detectedLang = detectLanguageHeuristic(
      `${rawTitle} ${cleanSnippet}`,
      spec.lang,
      source
    );
    const resolvedBeat = spec.autoClassifyBeat
      ? classifyBeatHeuristic(`${rawTitle} ${cleanSnippet}`, spec.beat)
      : spec.beat;

    let normalizedSource = normalizeSourceName(source);
    let finalDomain = extractedDomain;
    let resolvedTopic =
      detectedLang !== spec.lang &&
      (spec.topic === 'Malaysia ZH' || spec.topic === 'Malaysia Tamil')
        ? resolvedBeat
        : spec.topic;

    if (spec.beat === 'Reddit') {
      rawTitle = rawTitle.replace(/\s*[-–|]\s*Reddit$/i, '').trim();
      const subMatch = `${link} ${sourceUrlAttr} ${rawDescHtml}`.match(
        /reddit\.com\/r\/([a-zA-Z0-9_]+)/i
      );
      if (subMatch?.[1]) {
        const canonicalSub = canonicalizeSubredditLabel(subMatch[1]);
        normalizedSource = canonicalSub;
        finalDomain = `reddit.com/${canonicalSub}`;
        resolvedTopic = canonicalSub;
      }
    }

    const combinedText = `${rawTitle} ${cleanSnippet}`;
    const isThreadsSignal =
      normalizedSource.toLowerCase().includes('threads') ||
      finalDomain.toLowerCase().includes('threads.') ||
      /\bon threads\b|\bdi threads\b|\bthreads\b[\s\S]{0,40}\b(viral|tular|netizen|debate|spark|kecoh|trending)\b|\b(viral|tular|netizen)\b[\s\S]{0,40}\bthreads\b/i.test(
        combinedText
      );

    items.push({
      title: rawTitle,
      snippet: cleanSnippet,
      relatedAngles,
      source: normalizedSource,
      sourceDomain: finalDomain,
      sourceUrl: link || sourceUrlAttr,
      lang: detectedLang,
      pubDateMs,
      time: formatRelativeTime(pubDateMs),
      publishedTimestamp: formatMytTimestamp(pubDateMs),
      trendTopic: resolvedTopic,
      beat: resolvedBeat,
      engagement:
        spec.beat === 'Reddit'
          ? { platform: 'Reddit' }
          : isThreadsSignal
            ? { platform: 'Threads' }
            : undefined,
    });
  }

  return items;
}

function parseTrendsRss(xml: string, spec: FeedSourceSpec): RawParsedArticle[] {
  const items: RawParsedArticle[] = [];
  const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  const nowMs = Date.now();

  for (const itemXml of itemMatches.slice(0, 12)) {
    const trendKeyword = stripTags(extractTag(itemXml, 'title'));
    const traffic = stripTags(extractTag(itemXml, 'ht:approx_traffic'));
    const pubDateStr = stripTags(extractTag(itemXml, 'pubDate'));
    const pubDateMs = pubDateStr ? Date.parse(pubDateStr) : 0;
    if (!isWithinLast24Hours(pubDateMs, nowMs)) continue;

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
    // Skip non-Malaysian foreign-language feeds (e.g. Turkish/Portuguese/Spanish) in Trends
    if (
      isForeignNonMalaysianText(cleanTitle) ||
      /[ãõçêîôûáéíóúàèìòùñ]/i.test(cleanTitle)
    ) {
      continue;
    }
    const detectedLang = detectLanguageHeuristic(
      cleanTitle,
      'EN',
      newsSource
    );
    const resolvedBeat = spec.autoClassifyBeat
      ? classifyBeatHeuristic(`${cleanTitle} ${newsSnippet} ${trendKeyword}`, spec.beat)
      : spec.beat;
    const topicLabel = traffic
      ? `Trending "${trendKeyword}" (${traffic})`
      : `Trending "${trendKeyword}"`;

    const approxTrafficMatch = traffic.replace(/,/g, '').match(/(\d+)/);
    const approxTraffic = approxTrafficMatch ? Number(approxTrafficMatch[1]) : 0;

    items.push({
      title: cleanTitle,
      snippet: newsSnippet,
      relatedAngles,
      source: normalizeSourceName(newsSource || spec.defaultSource),
      sourceDomain: extractDomain(newsUrl, spec.defaultDomain),
      sourceUrl: newsUrl,
      lang: detectedLang,
      pubDateMs,
      time: formatRelativeTime(pubDateMs),
      publishedTimestamp: formatMytTimestamp(pubDateMs),
      trendTopic: topicLabel,
      beat: resolvedBeat,
      engagement:
        approxTraffic > 0
          ? { platform: 'Trends', approxTraffic }
          : undefined,
    });
  }

  return items;
}

const CANONICAL_SUBREDDITS: Record<string, string> = {
  malaysia: 'r/Malaysia',
  malaysianow: 'r/Malaysianow',
  malaysians: 'r/Malaysians',
  kualalumpur: 'r/KualaLumpur',
  expatinmalaysia: 'r/ExpatInMalaysia',
  malaysianfood: 'r/Malaysianfood',
};

function canonicalizeSubredditLabel(rawSub: string): string {
  const cleaned = rawSub.replace(/^r\//i, '').trim();
  const mapped = CANONICAL_SUBREDDITS[cleaned.toLowerCase()];
  return mapped ?? (cleaned ? `r/${cleaned}` : 'r/Malaysia');
}

interface RedditSubmissionPayload {
  title?: string;
  selftext?: string;
  permalink?: string;
  url?: string;
  domain?: string;
  is_self?: boolean;
  created_utc?: number;
  score?: number;
  num_comments?: number;
  stickied?: boolean;
  removed_by_category?: string | null;
  link_flair_text?: string | null;
  subreddit?: string;
}

function parseRedditSubmissions(
  posts: RedditSubmissionPayload[],
  spec: FeedSourceSpec
): RawParsedArticle[] {
  const parsed: RawParsedArticle[] = [];
  const nowMs = Date.now();

  for (const d of posts) {
    if (!d || d.stickied || d.removed_by_category || !d.title || !d.created_utc) {
      continue;
    }

    const cleanTitle = d.title.replace(/\s+/g, ' ').trim();
    if (cleanTitle.length < 6 || /^\[(deleted|removed)\]$/i.test(cleanTitle)) {
      continue;
    }

    const pubDateMs = d.created_utc * 1000;
    if (!isWithinLast24Hours(pubDateMs, nowMs)) continue;

    const subredditLabel =
      spec.subredditDisplay ||
      canonicalizeSubredditLabel(d.subreddit || spec.defaultSource);

    const rawSelfText =
      typeof d.selftext === 'string' &&
      !/^\[(deleted|removed)\]$/i.test(d.selftext.trim())
        ? decodeHtmlEntities(d.selftext)
            .replace(/[\u200B-\u200D\uFEFF]/g, '')
            .replace(/&\s*#?x?200b;?/gi, ' ')
            .replace(/!\[[^\]]*\]\([^)]+\)/g, ' ')
            .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
            .replace(/https?:\/\/\S+/g, ' ')
            .replace(/[#>*_`~]+/g, ' ')
            .replace(/\\+/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
        : '';

    const commentCount = d.num_comments ?? 0;
    const scoreCount = d.score ?? 0;
    const externalDomain =
      !d.is_self && d.domain && !/^(self\.|i\.redd\.it|v\.redd\.it|reddit\.com)/i.test(d.domain)
        ? d.domain.replace(/^www\./, '')
        : '';

    const snippet = rawSelfText
      ? rawSelfText.slice(0, 240)
      : externalDomain
        ? `Shared from ${externalDomain} on ${subredditLabel} (${scoreCount} upvotes · ${commentCount} comments).`
        : `Active ${subredditLabel} discussion (${scoreCount} upvotes · ${commentCount} comments).`;

    const permalink = d.permalink
      ? d.permalink.startsWith('http')
        ? d.permalink
        : `https://www.reddit.com${d.permalink}`
      : d.url ?? `https://www.reddit.com/${subredditLabel}/`;

    const resolvedBeat = spec.autoClassifyBeat
      ? classifyBeatHeuristic(`${cleanTitle} ${d.link_flair_text ?? ''} ${snippet}`, spec.beat)
      : spec.beat;

    const ageHours = Math.max(0.15, (nowMs - pubDateMs) / 3_600_000);
    const repliesPerHour = commentCount / ageHours;
    const flair = d.link_flair_text
      ? decodeHtmlEntities(d.link_flair_text)
          .replace(/:[a-zA-Z0-9_+-]+:/g, '')
          .replace(/\s+/g, ' ')
          .trim()
      : '';

    parsed.push({
      title: cleanTitle,
      snippet,
      relatedAngles: [],
      source: subredditLabel,
      sourceDomain: `reddit.com/${subredditLabel}`,
      sourceUrl: permalink,
      lang: detectLanguageHeuristic(`${cleanTitle} ${rawSelfText}`, 'EN'),
      pubDateMs,
      time: formatRelativeTime(pubDateMs),
      publishedTimestamp: formatMytTimestamp(pubDateMs),
      trendTopic: flair ? `${subredditLabel} · ${flair}` : subredditLabel,
      beat: resolvedBeat,
      engagement: {
        platform: 'Reddit',
        repliesOrComments: commentCount,
        score: scoreCount,
        repliesPerHour,
      },
    });
  }

  return parsed.sort((a, b) => {
    const heatA =
      (a.engagement?.repliesOrComments ?? 0) * 3 + (a.engagement?.score ?? 0);
    const heatB =
      (b.engagement?.repliesOrComments ?? 0) * 3 + (b.engagement?.score ?? 0);
    if (heatB !== heatA) return heatB - heatA;
    return b.pubDateMs - a.pubDateMs;
  });
}

async function fetchSingleFeed(spec: FeedSourceSpec): Promise<RawParsedArticle[]> {
  const controller = new AbortController();
  const timeoutMs = spec.kind === 'reddit-arctic' ? 6500 : 5000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const after24hSec = Math.floor((Date.now() - MAX_ARTICLE_AGE_MS) / 1000);
  const resolvedUrl = spec.url.replace('{after24h}', String(after24hSec));

  try {
    const res = await fetch(resolvedUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (compatible; SAYSNewsPulse/1.0; +https://says.com)',
        Accept: 'application/rss+xml, application/xml, application/json, text/xml',
      },
    });
    if (!res.ok) return [];

    if (spec.kind === 'reddit-arctic') {
      const json = (await res.json()) as {
        data?: RedditSubmissionPayload[];
      };
      return parseRedditSubmissions(json.data ?? [], spec);
    }

    if (spec.kind === 'reddit-json') {
      const json = (await res.json()) as {
        data?: {
          children?: Array<{ data?: RedditSubmissionPayload }>;
        };
      };
      const posts = (json.data?.children ?? [])
        .map((c) => c.data)
        .filter((d): d is RedditSubmissionPayload => Boolean(d));
      return parseRedditSubmissions(posts, spec);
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
  return value
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff\u0B80-\u0BFF]+/g, ' ')
    .trim();
}

function buildQueryFeedSpecs(query: string, beat: BeatFilter): FeedSourceSpec[] {
  const cleanQuery = query.trim();
  const topicLabel = beat === 'All Beats' ? `Search: ${cleanQuery}` : beat;
  const resolvedBeat: BeatCategory =
    beat === 'All Beats' ? 'Politics' : beat;
  const autoClassifyBeat = beat === 'All Beats';

  if (beat === 'Reddit') {
    const subredditNames = [
      { api: 'malaysia', display: 'r/Malaysia' },
      { api: 'Malaysianow', display: 'r/Malaysianow' },
      { api: 'Malaysians', display: 'r/Malaysians' },
      { api: 'KualaLumpur', display: 'r/KualaLumpur' },
      { api: 'ExpatInMalaysia', display: 'r/ExpatInMalaysia' },
      { api: 'MalaysianFood', display: 'r/Malaysianfood' },
    ];
    return [
      ...subredditNames.map(
        (sub): FeedSourceSpec => ({
          url: `https://arctic-shift.photon-reddit.com/api/posts/search?subreddit=${sub.api}&title=${encodeURIComponent(
            cleanQuery
          )}&after={after24h}&limit=15&sort=desc`,
          kind: 'reddit-arctic',
          lang: 'EN',
          defaultSource: sub.display,
          defaultDomain: `reddit.com/${sub.display}`,
          topic: sub.display,
          beat: 'Reddit',
          subredditDisplay: sub.display,
        })
      ),
      {
        url: `https://news.google.com/rss/search?q=${encodeURIComponent(
          `${cleanQuery} (site:reddit.com/r/malaysia OR site:reddit.com/r/Malaysianow OR site:reddit.com/r/malaysians OR site:reddit.com/r/KualaLumpur OR site:reddit.com/r/ExpatInMalaysia OR site:reddit.com/r/Malaysianfood) when:1d`
        )}&hl=en-MY&gl=MY&ceid=MY:en`,
        kind: 'rss',
        lang: 'EN',
        defaultSource: 'r/Malaysia',
        defaultDomain: 'reddit.com/r/Malaysia',
        topic: topicLabel,
        beat: 'Reddit',
      },
    ];
  }

  return [
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(
        `${cleanQuery} Malaysia when:1d`
      )}&hl=en-MY&gl=MY&ceid=MY:en`,
      kind: 'rss',
      lang: 'EN',
      defaultSource: 'GoogleNewsMY',
      defaultDomain: 'news.google.com',
      topic: topicLabel,
      beat: resolvedBeat,
      autoClassifyBeat,
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(
        `${cleanQuery} Malaysia when:1d`
      )}&hl=ms-MY&gl=MY&ceid=MY:ms`,
      kind: 'rss',
      lang: 'BM',
      defaultSource: 'BeritaMY',
      defaultDomain: 'news.google.com',
      topic: topicLabel,
      beat: resolvedBeat,
      autoClassifyBeat,
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(
        `${cleanQuery} 马来西亚 when:1d`
      )}&hl=zh-CN&gl=MY&ceid=MY:zh-Hans`,
      kind: 'rss',
      lang: 'ZH',
      defaultSource: 'ChineseWireMY',
      defaultDomain: 'news.google.com',
      topic: topicLabel,
      beat: resolvedBeat,
      autoClassifyBeat,
    },
    {
      url: `https://news.google.com/rss/search?q=${encodeURIComponent(
        `${cleanQuery} மலேசியா when:1d`
      )}&hl=ta&gl=MY&ceid=MY:ta`,
      kind: 'rss',
      lang: 'TA',
      defaultSource: 'TamilWireMY',
      defaultDomain: 'news.google.com',
      topic: topicLabel,
      beat: resolvedBeat,
      autoClassifyBeat,
    },
  ];
}

async function fetchWaveArticles(
  waveIndex: number,
  langFilter: LangFilter,
  beatFilter: BeatFilter,
  query: string
): Promise<RawParsedArticle[]> {
  const nowMs = Date.now();
  const cleanQuery = query.trim().toLowerCase();
  const cacheKey = `${waveIndex}:${langFilter}:${beatFilter}:${cleanQuery}`;
  const cached = waveCache.get(cacheKey);
  if (cached && cached.expiresAt > nowMs) {
    return cached.items.filter((item) => isWithinLast24Hours(item.pubDateMs, nowMs));
  }

  let specs: FeedSourceSpec[];
  if (cleanQuery) {
    if (beatFilter === 'Reddit') {
      specs = [
        ...MALAYSIA_REDDIT_SPECS,
        ...buildQueryFeedSpecs(query, 'Reddit').filter((s) => s.kind === 'rss'),
      ];
    } else {
      const querySpecs = buildQueryFeedSpecs(query, beatFilter);
      specs =
        langFilter === 'All'
          ? querySpecs
          : querySpecs.filter((spec) => spec.lang === langFilter);
    }
  } else if (beatFilter === 'Reddit') {
    specs = MALAYSIA_REDDIT_SPECS;
  } else if (beatFilter !== 'All Beats') {
    const beatSpecs = FEED_WAVES.flat().filter(
      (spec) => !spec.autoClassifyBeat && spec.beat === beatFilter
    );
    specs =
      langFilter === 'All'
        ? beatSpecs
        : beatSpecs.filter((spec) => spec.lang === langFilter);
    if (specs.length === 0) {
      specs = buildQueryFeedSpecs(beatFilter, beatFilter).filter((spec) =>
        langFilter === 'All' ? true : spec.lang === langFilter
      );
    }
  } else {
    const wave = FEED_WAVES[waveIndex % FEED_WAVES.length];
    if (langFilter === 'All') {
      specs = wave;
    } else if (langFilter === 'TA') {
      // Fetch Wave 0 Malaysian Tamil portals first alongside rotating beat feeds to avoid Google News burst 429s
      const primaryWaveSpecs = FEED_WAVES[0].filter((spec) => spec.lang === 'TA');
      const rotatedBeatSpecs =
        waveIndex % FEED_WAVES.length === 0
          ? FEED_WAVES[1].filter((spec) => spec.lang === 'TA')
          : wave.filter((spec) => spec.lang === 'TA');
      specs = [...primaryWaveSpecs, ...rotatedBeatSpecs];
    } else {
      specs = FEED_WAVES.flat().filter((spec) => spec.lang === langFilter);
    }
  }

  // Fetch Arctic Shift subreddit calls in small batches of 2 with a brief pause to prevent upstream burst drops
  const arcticSpecs = specs.filter((s) => s.kind === 'reddit-arctic');
  const otherSpecs = specs.filter((s) => s.kind !== 'reddit-arctic');

  const otherPromise = Promise.all(otherSpecs.map(fetchSingleFeed));
  const arcticResults: RawParsedArticle[][] = [];
  for (let i = 0; i < arcticSpecs.length; i += 2) {
    const pair = arcticSpecs.slice(i, i + 2);
    const pairRes = await Promise.all(pair.map(fetchSingleFeed));
    arcticResults.push(...pairRes);
    if (i + 2 < arcticSpecs.length) {
      await new Promise((r) => setTimeout(r, 120));
    }
  }
  const otherResults = await otherPromise;
  const merged = [...arcticResults.flat(), ...otherResults.flat()];

  // Deduplicate & merge similar stories (pre-translation), enforce 24-hour recency window
  // For Reddit beat, prioritize active discussion heat (comments*3 + score) over 0-comment newest posts
  const sortedMerged =
    beatFilter === 'Reddit'
      ? [...merged].sort((a, b) => {
          const heatA =
            (a.engagement?.repliesOrComments ?? 0) * 3 + (a.engagement?.score ?? 0);
          const heatB =
            (b.engagement?.repliesOrComments ?? 0) * 3 + (b.engagement?.score ?? 0);
          if (heatB !== heatA) return heatB - heatA;
          return b.pubDateMs - a.pubDateMs;
        })
      : [...merged].sort((a, b) => b.pubDateMs - a.pubDateMs);

  const queryTerms = cleanQuery ? cleanQuery.split(/\s+/).filter(Boolean) : [];
  const seen = new Set<string>();
  const deduped: RawParsedArticle[] = [];
  for (const item of sortedMerged) {
    if (!isWithinLast24Hours(item.pubDateMs, nowMs)) continue;
    if (langFilter !== 'All' && item.lang !== langFilter) continue;
    if (beatFilter !== 'All Beats' && item.beat !== beatFilter) continue;
    if (beatFilter === 'Reddit' && queryTerms.length > 0) {
      const hay = `${item.title} ${item.snippet} ${item.source} ${item.trendTopic}`.toLowerCase();
      if (!queryTerms.every((t) => hay.includes(t))) continue;
    }
    const key = normalizeText(item.title);
    if (!key) continue;

    if (seen.has(key)) {
      const exactMatch = deduped.find((d) => normalizeText(d.title) === key);
      if (exactMatch && exactMatch.source.toLowerCase() !== item.source.toLowerCase()) {
        exactMatch.mergedSources = exactMatch.mergedSources ?? [];
        if (
          exactMatch.mergedSources.length < 5 &&
          !exactMatch.mergedSources.some(
            (m) => m.source.toLowerCase() === item.source.toLowerCase()
          )
        ) {
          exactMatch.mergedSources.push({
            source: item.source,
            sourceDomain: item.sourceDomain,
            sourceUrl: item.sourceUrl,
            title: item.title,
            lang: item.lang,
            time: item.time,
            snippet: item.snippet,
          });
        }
      }
      continue;
    }

    // Check similarity against already-accepted clusters
    const similarExisting = deduped.find((d) =>
      areStoriesSameEvent(
        {
          headline: item.title,
          preview: item.snippet,
          members: (item.mergedSources ?? []).map((m) => ({
            headline: m.title,
            preview: m.snippet,
          })),
        },
        {
          headline: d.title,
          preview: d.snippet,
          members: (d.mergedSources ?? []).map((m) => ({
            headline: m.title,
            preview: m.snippet,
          })),
        }
      )
    );
    if (similarExisting) {
      similarExisting.mergedSources = similarExisting.mergedSources ?? [];
      if (
        similarExisting.mergedSources.length < 5 &&
        similarExisting.source.toLowerCase() !== item.source.toLowerCase() &&
        !similarExisting.mergedSources.some(
          (m) => m.source.toLowerCase() === item.source.toLowerCase()
        )
      ) {
        similarExisting.mergedSources.push({
          source: item.source,
          sourceDomain: item.sourceDomain,
          sourceUrl: item.sourceUrl,
          title: item.title,
          lang: item.lang,
          time: item.time,
          snippet: item.snippet,
        });
      }
      if (!similarExisting.snippet && item.snippet) {
        similarExisting.snippet = item.snippet;
      }
      seen.add(key);
      continue;
    }

    seen.add(key);
    deduped.push({ ...item, mergedSources: item.mergedSources ? [...item.mergedSources] : [] });
  }

  let ordered = deduped;
  if (beatFilter === 'Reddit') {
    // Round-robin interleave across Malaysian subreddits so every page shows diverse communities
    const subOrder = [
      'r/Malaysia',
      'r/Malaysianow',
      'r/Malaysians',
      'r/KualaLumpur',
      'r/ExpatInMalaysia',
      'r/Malaysianfood',
    ];
    const buckets = new Map<string, RawParsedArticle[]>();
    for (const sub of subOrder) buckets.set(sub, []);
    for (const item of deduped) {
      const bucket = buckets.get(item.source);
      if (bucket) {
        bucket.push(item);
      } else {
        const other = buckets.get('other') ?? [];
        other.push(item);
        buckets.set('other', other);
      }
    }
    const interleavedReddit: RawParsedArticle[] = [];
    const allBuckets = Array.from(buckets.values());
    const maxLen = Math.max(0, ...allBuckets.map((b) => b.length));
    for (let i = 0; i < maxLen; i++) {
      for (const b of allBuckets) {
        if (b[i]) interleavedReddit.push(b[i]);
      }
    }
    ordered = interleavedReddit;
  } else if (langFilter === 'All') {
    // If language filter is 'All', interleave EN/BM/ZH/TA so feed feels balanced
    const en = deduped.filter((i) => i.lang === 'EN');
    const bm = deduped.filter((i) => i.lang === 'BM');
    const zh = deduped.filter((i) => i.lang === 'ZH');
    const ta = deduped.filter((i) => i.lang === 'TA');
    const interleaved: RawParsedArticle[] = [];
    const maxLen = Math.max(en.length, bm.length, zh.length, ta.length);
    for (let i = 0; i < maxLen; i++) {
      if (en[i]) interleaved.push(en[i]);
      if (bm[i]) interleaved.push(bm[i]);
      if (zh[i]) interleaved.push(zh[i]);
      if (ta[i]) interleaved.push(ta[i]);
    }
    ordered = interleaved;
  }

  if (ordered.length > 0) {
    waveCache.set(cacheKey, {
      expiresAt: nowMs + 90_000,
      items: ordered,
    });
  }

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
1. englishHeadline: A crisp, accurate English headline (translate if the original title is in BM, ZH, or Tamil; keep faithful to the facts).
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
let ddgVqdCache: { token: string; expiresAt: number } | null = null;
let ddgVqdInFlight: Promise<string | null> | null = null;
let myMemoryCooldownUntil = 0;
let googleTranslateCooldownUntil = 0;

async function getDuckDuckGoVqd(forceRefresh = false): Promise<string | null> {
  const now = Date.now();
  if (!forceRefresh && ddgVqdCache && ddgVqdCache.expiresAt > now) {
    return ddgVqdCache.token;
  }
  if (ddgVqdInFlight) return ddgVqdInFlight;

  ddgVqdInFlight = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const res = await fetch('https://duckduckgo.com/?q=translate&ia=web', {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
        },
        signal: controller.signal,
      });
      if (!res.ok) return null;
      const html = await res.text();
      const match =
        html.match(/vqd=["']([^"']+)["']/) ?? html.match(/vqd=([0-9-]+)/);
      const token = match?.[1]?.trim() || null;
      if (token) {
        ddgVqdCache = { token, expiresAt: Date.now() + 10 * 60_000 };
      }
      return token;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      ddgVqdInFlight = null;
    }
  })();

  return ddgVqdInFlight;
}

async function translateSingleWithDuckDuckGo(
  text: string,
  lang: LangCode
): Promise<string | null> {
  const fromCode =
    lang === 'ZH' || /[\u4e00-\u9fff]/.test(text)
      ? 'zh-Hans'
      : lang === 'TA' || /[\u0B80-\u0BFF]/.test(text)
        ? 'ta'
        : 'ms';

  for (let attempt = 0; attempt < 2; attempt++) {
    const vqd = await getDuckDuckGoVqd(attempt > 0);
    if (!vqd) return null;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const url = `https://duckduckgo.com/translation.js?vqd=${encodeURIComponent(
        vqd
      )}&query=translate&from=${encodeURIComponent(fromCode)}&to=en`;
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36',
          'Content-Type': 'text/plain;charset=UTF-8',
        },
        body: text.slice(0, 1200),
        signal: controller.signal,
      });

      if (res.status === 400 || res.status === 403) {
        ddgVqdCache = null;
        continue;
      }
      if (!res.ok) return null;

      const data = (await res.json()) as { translated?: string };
      const translated = data?.translated?.trim();
      if (translated) {
        return decodeHtmlEntities(translated);
      }
      return null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

async function translateSingleWithMozhi(
  text: string,
  lang: LangCode
): Promise<string | null> {
  const fromCode =
    lang === 'ZH' || /[\u4e00-\u9fff]/.test(text)
      ? 'zh'
      : lang === 'TA' || /[\u0B80-\u0BFF]/.test(text)
        ? 'ta'
        : 'ms';

  for (const engine of ['duckduckgo', 'yandex'] as const) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    try {
      const url = `https://mozhi.aryak.me/api/translate?engine=${engine}&from=${encodeURIComponent(
        fromCode
      )}&to=en&text=${encodeURIComponent(text.slice(0, 500))}`;
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) continue;
      const data = (await res.json()) as { 'translated-text'?: string };
      const translated = data?.['translated-text']?.trim();
      if (translated) {
        return decodeHtmlEntities(translated);
      }
    } catch {
      // Try next engine
    } finally {
      clearTimeout(timer);
    }
  }

  return null;
}

function getMyMemoryLangPair(lang: LangCode, text: string): string {
  if (lang === 'ZH' || /[\u4e00-\u9fff]/.test(text)) {
    return 'zh-CN|en';
  }
  if (lang === 'TA' || /[\u0B80-\u0BFF]/.test(text)) {
    return 'ta|en';
  }
  return 'ms|en';
}

async function translateSingleWithMyMemory(
  text: string,
  langPair: string
): Promise<string | null> {
  if (Date.now() < myMemoryCooldownUntil) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);

  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(
      text.slice(0, 450)
    )}&langpair=${encodeURIComponent(langPair)}&de=editorial@says.com`;
    const res = await fetch(url, { signal: controller.signal });
    if (res.status === 429) {
      myMemoryCooldownUntil = Date.now() + 15 * 60_000;
      return null;
    }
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

  const effectiveLang: LangCode = /[\u4e00-\u9fff]/.test(trimmed)
    ? 'ZH'
    : /[\u0B80-\u0BFF]/.test(trimmed)
      ? 'TA'
      : lang;
  const cacheKey = `${effectiveLang}:${trimmed}`;
  const cached = translationCache.get(cacheKey);
  if (cached) return cached;

  // 1. Primary keyless translator: DuckDuckGo Translate (fast POST, no IP daily cap)
  const ddgResult = await translateSingleWithDuckDuckGo(trimmed, effectiveLang);
  if (ddgResult) {
    translationCache.set(cacheKey, ddgResult);
    return ddgResult;
  }

  // 2. Secondary fallback: Mozhi multi-engine (DuckDuckGo / Yandex)
  const mozhiResult = await translateSingleWithMozhi(trimmed, effectiveLang);
  if (mozhiResult) {
    translationCache.set(cacheKey, mozhiResult);
    return mozhiResult;
  }

  // 3. Tertiary fallback: MyMemory (skipped for 15m if rate-limited)
  const langPair = getMyMemoryLangPair(effectiveLang, trimmed);
  const myMemoryResult = await translateSingleWithMyMemory(trimmed, langPair);
  if (myMemoryResult) {
    translationCache.set(cacheKey, myMemoryResult);
    return myMemoryResult;
  }

  // 4. Final fallback: Google Translate gtx endpoint (skipped for 15m if 429)
  if (Date.now() >= googleTranslateCooldownUntil) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=en&dt=t&q=${encodeURIComponent(
        trimmed.slice(0, 1200)
      )}`;
      const res = await fetch(url, { signal: controller.signal });
      if (res.status === 429) {
        googleTranslateCooldownUntil = Date.now() + 15 * 60_000;
      } else if (res.ok) {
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
  }

  return trimmed;
}

function needsEnglishTranslation(text: string, lang: LangCode): boolean {
  if (!text.trim()) return false;
  if (lang !== 'EN') return true;
  if (/[\u4e00-\u9fff\u0B80-\u0BFF]/.test(text)) return true;
  return detectLanguageHeuristic(text, 'EN') !== 'EN';
}

function matchesExcludedHeadline(
  headline: string,
  excludeSet: Set<string>,
  excludeList: string[]
): boolean {
  const norm = normalizeText(headline);
  if (!norm) return true;
  if (excludeSet.has(norm)) return true;
  return excludeList.some((ex) => areHeadlinesSameStory(headline, ex));
}

function mergeRawIntoCandidate(
  target: RawParsedArticle,
  incoming: RawParsedArticle
) {
  target.mergedSources = target.mergedSources ?? [];
  const toMerge = [
    {
      source: incoming.source,
      sourceDomain: incoming.sourceDomain,
      sourceUrl: incoming.sourceUrl,
      title: incoming.title,
      lang: incoming.lang,
      time: incoming.time,
      snippet: incoming.snippet,
      engagement: incoming.engagement,
    },
    ...(incoming.mergedSources ?? []),
  ];
  for (const m of toMerge) {
    if (target.mergedSources.length >= 5) break;
    if (
      target.source.toLowerCase() !== m.source.toLowerCase() &&
      !target.mergedSources.some(
        (existing) => existing.source.toLowerCase() === m.source.toLowerCase()
      )
    ) {
      target.mergedSources.push(m);
    }
  }
  if (!target.engagement && incoming.engagement) {
    target.engagement = incoming.engagement;
  }
  if (!target.snippet && incoming.snippet) {
    target.snippet = incoming.snippet;
  }
}

async function getEndlessNewsPage(params: {
  lang: LangFilter;
  beat: BeatFilter;
  query: string;
  page: number;
  excludeHeadlines: string[];
}): Promise<{ stories: NormalizedWireStory[]; hasMore: boolean }> {
  const PAGE_SIZE = 6;
  const CANDIDATE_POOL = 22;
  const excludeList = params.excludeHeadlines
    .map((h) => h.trim())
    .filter((h) => h.length > 0);
  const excludeSet = new Set(excludeList.map(normalizeText));

  const collected: RawParsedArticle[] = [];
  const localSeen = new Set<string>();

  const pushOrMergeCandidate = (item: RawParsedArticle) => {
    const key = normalizeText(item.title);
    if (!key || localSeen.has(key)) return;
    if (matchesExcludedHeadline(item.title, excludeSet, excludeList)) return;

    const existing = collected.find((c) =>
      areStoriesSameEvent(
        {
          headline: item.title,
          preview: item.snippet,
          members: (item.mergedSources ?? []).map((m) => ({
            headline: m.title,
            preview: m.snippet,
          })),
        },
        {
          headline: c.title,
          preview: c.snippet,
          members: (c.mergedSources ?? []).map((m) => ({
            headline: m.title,
            preview: m.snippet,
          })),
        }
      )
    );
    if (existing) {
      mergeRawIntoCandidate(existing, item);
      localSeen.add(key);
      return;
    }

    localSeen.add(key);
    collected.push({
      ...item,
      mergedSources: item.mergedSources ? [...item.mergedSources] : [],
    });
  };

  if (params.query.trim() || params.beat !== 'All Beats') {
    const items = await fetchWaveArticles(
      0,
      params.lang,
      params.beat,
      params.query
    );
    for (const item of items) {
      pushOrMergeCandidate(item);
      if (collected.length >= CANDIDATE_POOL) break;
    }
  } else {
    const waveToTryStart = params.page % FEED_WAVES.length;
    // Walk through waves starting at page % FEED_WAVES.length to always find unseen live stories
    for (let offset = 0; offset < FEED_WAVES.length; offset++) {
      const waveIndex = (waveToTryStart + offset) % FEED_WAVES.length;
      const waveItems = await fetchWaveArticles(
        waveIndex,
        params.lang,
        'All Beats',
        ''
      );

      for (const item of waveItems) {
        pushOrMergeCandidate(item);
        if (collected.length >= CANDIDATE_POOL) break;
      }

      if (collected.length >= CANDIDATE_POOL) break;
    }
  }

  const batch = collected.slice(0, CANDIDATE_POOL);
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

      const [headlineEn, secondaryEn, topicEn] = await Promise.all([
        shouldTranslateTitle
          ? translateToEnglish(item.title, item.lang)
          : Promise.resolve(item.title),
        shouldTranslateSecondary
          ? translateToEnglish(secondaryText, item.lang)
          : Promise.resolve(secondaryText),
        /[\u4e00-\u9fff]/.test(item.trendTopic)
          ? translateToEnglish(item.trendTopic, 'ZH')
          : /[\u0B80-\u0BFF]/.test(item.trendTopic)
            ? translateToEnglish(item.trendTopic, 'TA')
            : Promise.resolve(item.trendTopic),
      ]);

      return {
        headlineEn,
        snippetEn: item.snippet ? secondaryEn : '',
        anglesEn: item.snippet ? [] : secondaryEn ? [secondaryEn] : [],
        topicEn,
      };
    })
  );

  interface TranslatedCandidate {
    item: RawParsedArticle;
    headline: string;
    preview: string;
    topicEn: string;
    bullets: [string, string, string];
    langLabel: string;
    originalExcerpt: string[];
  }

  const translatedCandidates: TranslatedCandidate[] = batch.map((item, idx) => {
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
          : item.lang === 'TA'
            ? 'Translated from Tamil'
            : 'EN';

    const originalExcerpt = item.snippet
      ? [item.snippet]
      : item.relatedAngles.length > 0
        ? item.relatedAngles
        : [`Published by ${item.source} (${item.publishedTimestamp}).`];

    return {
      item,
      headline,
      preview,
      topicEn,
      bullets,
      langLabel,
      originalExcerpt,
    };
  });

  // Post-translation semantic clustering (catches EN/BM/ZH cross-language duplicates too)
  interface StoryCluster {
    primary: TranslatedCandidate;
    clusterSources: ClusterSourceItem[];
    extraExcerpts: string[];
  }

  const clusters: StoryCluster[] = [];

  const appendClusterSource = (
    list: ClusterSourceItem[],
    candidate: ClusterSourceItem
  ) => {
    if (list.length >= 6) return;
    const exists = list.some(
      (s) =>
        s.source.toLowerCase() === candidate.source.toLowerCase() &&
        normalizeClusterHeadline(s.headline) ===
          normalizeClusterHeadline(candidate.headline)
    );
    if (!exists) {
      list.push(candidate);
    }
  };

  for (const cand of translatedCandidates) {
    if (matchesExcludedHeadline(cand.headline, excludeSet, excludeList)) {
      continue;
    }

    const candComparable = {
      headline: cand.headline,
      preview: cand.item.snippet || cand.preview,
      originalHeadline: cand.item.title,
      members: (cand.item.mergedSources ?? []).map((m) => ({
        headline: m.title,
        preview: m.snippet,
      })),
    };

    const matchingCluster = clusters.find((cluster) =>
      areStoriesSameEvent(candComparable, {
        headline: cluster.primary.headline,
        preview: cluster.primary.item.snippet || cluster.primary.preview,
        originalHeadline: cluster.primary.item.title,
        members: cluster.clusterSources.map((s) => ({ headline: s.headline })),
      })
    );

    const candSources: ClusterSourceItem[] = [
      {
        source: cand.item.source,
        sourceDomain: cand.item.sourceDomain,
        sourceUrl: cand.item.sourceUrl,
        headline: cand.headline,
        lang: cand.item.lang,
        time: cand.item.time,
      },
      ...(cand.item.mergedSources ?? []).map((m) => ({
        source: m.source,
        sourceDomain: m.sourceDomain,
        sourceUrl: m.sourceUrl,
        headline: m.title,
        lang: m.lang,
        time: m.time,
      })),
    ];

    if (matchingCluster) {
      // Promote EN candidate over non-EN primary if primary was translated and EN is available
      if (
        cand.item.lang === 'EN' &&
        matchingCluster.primary.item.lang !== 'EN'
      ) {
        const oldPrimary = matchingCluster.primary;
        matchingCluster.primary = cand;
        matchingCluster.extraExcerpts.unshift(
          `${oldPrimary.item.source}: ${oldPrimary.item.title}`
        );
      } else if (
        cand.item.source.toLowerCase() !==
        matchingCluster.primary.item.source.toLowerCase()
      ) {
        matchingCluster.extraExcerpts.push(
          `${cand.item.source}: ${cand.headline}`
        );
      }

      for (const s of candSources) {
        appendClusterSource(matchingCluster.clusterSources, s);
      }
      continue;
    }

    const initialSources: ClusterSourceItem[] = [];
    for (const s of candSources) {
      appendClusterSource(initialSources, s);
    }
    const extraExcerpts = (cand.item.mergedSources ?? []).map(
      (m) => `${m.source}: ${m.title}`
    );

    clusters.push({
      primary: cand,
      clusterSources: initialSources,
      extraExcerpts,
    });
  }

  const baseId = Date.now() * 100;

  const scoredClusters = clusters.map((cluster) => {
    const p = cluster.primary;
    const clusterEngagement =
      p.item.engagement ??
      (p.item.mergedSources ?? []).find((m) => Boolean(m.engagement))?.engagement;

    const velocity = assessStoryVelocity({
      source: p.item.source,
      sourceDomain: p.item.sourceDomain,
      lang: p.item.lang,
      pubDateMs: p.item.pubDateMs,
      trendTopic: p.topicEn,
      clusterSources: cluster.clusterSources,
      engagement: clusterEngagement,
    });

    return { cluster, velocity };
  });

  // Surface up to 3 genuine heating-up clusters in this batch so fast-moving
  // stories (cross-language crossovers, Trends/Reddit/Threads spikes) aren't buried
  const heatingBucket = scoredClusters
    .filter((entry) => entry.velocity.isHeatingUp)
    .sort((a, b) => b.velocity.velocityScore - a.velocity.velocityScore);
  const normalBucket = scoredClusters.filter(
    (entry) => !entry.velocity.isHeatingUp
  );

  const promotedHeating = heatingBucket.slice(0, 3);
  const remainingHeating = heatingBucket.slice(3);
  const orderedClusters = [
    ...promotedHeating,
    ...normalBucket,
    ...remainingHeating,
  ].slice(0, PAGE_SIZE);

  // Ensure secondary clusterSources headlines (merged pre-translation) are also translated to English
  await Promise.all(
    orderedClusters.flatMap(({ cluster }) =>
      cluster.clusterSources.map(async (src) => {
        if (needsEnglishTranslation(src.headline, src.lang)) {
          src.headline = await translateToEnglish(src.headline, src.lang);
        }
      })
    )
  );

  const stories: NormalizedWireStory[] = orderedClusters.map(
    ({ cluster, velocity }, idx) => {
      const p = cluster.primary;
      const otherSourceNames = cluster.clusterSources
        .slice(1, 4)
        .map((s) => s.source);

      const bullets: [string, string, string] = [
        p.bullets[0],
        p.bullets[1],
        otherSourceNames.length > 0
          ? `Also covered by ${otherSourceNames.join(', ')} (${cluster.clusterSources.length} total outlets in this cluster).`
          : p.bullets[2],
      ];

      const mergedExcerpt = [...p.originalExcerpt];
      for (const extra of cluster.extraExcerpts) {
        if (mergedExcerpt.length >= 6) break;
        if (!mergedExcerpt.includes(extra)) {
          mergedExcerpt.push(extra);
        }
      }

      return {
        id: baseId + idx + 1,
        headline: p.headline,
        preview: p.preview,
        source: p.item.source,
        sourceDomain: p.item.sourceDomain,
        sourceUrl: p.item.sourceUrl,
        lang: p.item.lang,
        langLabel: p.langLabel,
        time: p.item.time,
        trendTopic: p.topicEn,
        beat: p.item.beat,
        clusterSources: cluster.clusterSources,
        isHeatingUp: velocity.isHeatingUp ? true : undefined,
        velocityReason: velocity.velocityReason,
        claimedBy: null,
        claimedAt: null,
        bullets,
        originalHeadline: p.item.title,
        originalExcerpt: mergedExcerpt.slice(0, 6),
        publishedTimestamp: p.item.publishedTimestamp,
      };
    }
  );

  return {
    stories,
    hasMore: stories.length > 0,
  };
}

const VALID_BEATS = new Set<BeatFilter>([
  'All Beats',
  'Travel',
  'Tech',
  'Economy',
  'Entertainment',
  'Crime',
  'Politics',
  'Reddit',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.post('/api/news', async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        lang?: unknown;
        beat?: unknown;
        query?: unknown;
        page?: unknown;
        excludeHeadlines?: unknown;
      };

      const langRaw = typeof body.lang === 'string' ? body.lang.trim() : 'All';
      const lang: LangFilter =
        langRaw === 'EN' || langRaw === 'BM' || langRaw === 'ZH' || langRaw === 'TA'
          ? langRaw
          : langRaw.toLowerCase() === 'tamil'
            ? 'TA'
            : 'All';

      const beatRaw = typeof body.beat === 'string' ? body.beat : 'All Beats';
      const beat: BeatFilter = VALID_BEATS.has(beatRaw as BeatFilter)
        ? (beatRaw as BeatFilter)
        : 'All Beats';

      const query =
        typeof body.query === 'string' ? body.query.trim().slice(0, 120) : '';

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
        beat,
        query,
        page,
        excludeHeadlines,
      });

      if (
        result.stories.length === 0 &&
        page === 0 &&
        !query &&
        beat === 'All Beats'
      ) {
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
