import { ALLOWED_TOPIC_CATEGORIES } from "../config/topicCategories.js";
import { PUBLIC_TREND_CATALOG } from "../config/publicTrendCatalog.js";

const MAX_TREND_HINTS = 8;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const cache = new Map();

const YOUTUBE_CATEGORY_TO_TOPIC = Object.freeze({
  "1": "movies_tv", 
  "10": "music",
  "17": "sports",
  "20": "gaming",
  "24": "movies_tv", 
  "26": "hobbies", 
});

const NEWS_CATEGORY_TO_TOPIC = Object.freeze({
  entertainment: "movies_tv",
  sports: "sports",
  technology: "gaming",
  science: "hobbies",
});

const YOUTUBE_CATEGORY_IDS = Object.keys(YOUTUBE_CATEGORY_TO_TOPIC);
const NEWS_CATEGORIES = Object.keys(NEWS_CATEGORY_TO_TOPIC);
const NEWSAPI_SUPPORTED_COUNTRIES = new Set([
  "AE",
  "AR",
  "AT",
  "AU",
  "BE",
  "BG",
  "BR",
  "CA",
  "CH",
  "CN",
  "CO",
  "CU",
  "CZ",
  "DE",
  "EG",
  "FR",
  "GB",
  "GR",
  "HK",
  "HU",
  "ID",
  "IE",
  "IL",
  "IN",
  "IT",
  "JP",
  "KR",
  "LT",
  "LV",
  "MA",
  "MX",
  "MY",
  "NG",
  "NL",
  "NO",
  "NZ",
  "PH",
  "PL",
  "PT",
  "RO",
  "RS",
  "RU",
  "SA",
  "SE",
  "SG",
  "SI",
  "SK",
  "TH",
  "TR",
  "TW",
  "US",
  "VE",
  "ZA",
]);

const UNSAFE_TREND_WORDS = [
  "war",
  "attack",
  "killed",
  "death",
  "murder",
  "crime",
  "shooting",
  "abuse",
  "assault",
  "terror",
  "tragedy",
  "politics",
  "election",
  "санкц",
  "війна",
  "атака",
  "загин",
  "вбив",
  "смерт",
  "злочин",
  "стрілян",
  "політик",
  "вибор",
];

function normalizeCountry(raw) {
  const code = typeof raw === "string" ? raw.trim().toUpperCase() : "";
  return /^[A-Z]{2}$/.test(code) ? code : "US";
}

function normalizeCategory(raw) {
  const cat = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return ALLOWED_TOPIC_CATEGORIES.has(cat) ? cat : "";
}

function safeKeyword(raw) {
  let s = String(raw || "")
    .replace(/\s+-\s+YouTube$/i, "")
    .replace(/\s+\|\s+.*$/g, "")
    .replace(/\s+-\s+[^-]{2,40}$/g, "")
    .replace(/[^\p{L}\p{N}\s'&:-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!s || s.length < 3) return "";
  if (s.length > 70) s = `${s.slice(0, 67).trim()}...`;
  const lower = s.toLowerCase();
  if (UNSAFE_TREND_WORDS.some((w) => lower.includes(w))) return "";
  return s;
}

function pushHint(out, seen, source, category, keyword) {
  const cat = normalizeCategory(category);
  const k = safeKeyword(keyword);
  if (!cat || !k) return;
  const key = `${cat}:${k.toLowerCase()}`;
  if (seen.has(key)) return;
  seen.add(key);
  out.push({ source, category: cat, keyword: k });
}

function staticTrendHints({ category, maxHints = MAX_TREND_HINTS }) {
  const out = [];
  const seen = new Set();
  const cats = category
    ? [category]
    : Object.keys(PUBLIC_TREND_CATALOG);

  for (const cat of cats) {
    const list = PUBLIC_TREND_CATALOG[cat] || [];
    for (const keyword of list) {
      pushHint(out, seen, "static", cat, keyword);
      if (out.length >= maxHints) return out;
    }
  }
  return out;
}

async function fetchJson(url) {
  if (typeof fetch !== "function") return null;
  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}

async function youtubeTrendHints({ countryCode, category }) {
  const key = process.env.YOUTUBE_API_KEY || process.env.YOUTUBE_DATA_API_KEY;
  if (!key) return [];

  const out = [];
  const seen = new Set();
  const categoryIds = category
    ? YOUTUBE_CATEGORY_IDS.filter((id) => YOUTUBE_CATEGORY_TO_TOPIC[id] === category)
    : YOUTUBE_CATEGORY_IDS;

  for (const id of categoryIds) {
    const params = new URLSearchParams({
      part: "snippet",
      chart: "mostPopular",
      regionCode: countryCode,
      maxResults: "5",
      videoCategoryId: id,
      key,
    });
    const data = await fetchJson(
      `https://www.googleapis.com/youtube/v3/videos?${params.toString()}`
    );
    for (const item of data?.items || []) {
      pushHint(out, seen, "youtube", YOUTUBE_CATEGORY_TO_TOPIC[id], item?.snippet?.title);
    }
  }
  return out;
}

async function newsTrendHints({ countryCode, language, category }) {
  const key = process.env.NEWS_API_KEY;
  if (!key) return [];

  const out = [];
  const seen = new Set();
  const newsCats = category
    ? NEWS_CATEGORIES.filter((c) => NEWS_CATEGORY_TO_TOPIC[c] === category)
    : NEWS_CATEGORIES;

  for (const newsCategory of newsCats) {
    const params = new URLSearchParams({
      apiKey: key,
      category: newsCategory,
      pageSize: "5",
      language: language === "uk" ? "en" : language,
    });
    // NewsAPI top-headlines supports a limited country list. For unsupported
    // countries, skip country to get global category headlines instead.
    if (NEWSAPI_SUPPORTED_COUNTRIES.has(countryCode)) {
      params.set("country", countryCode.toLowerCase());
    }
    const data = await fetchJson(
      `https://newsapi.org/v2/top-headlines?${params.toString()}`
    );
    for (const item of data?.articles || []) {
      pushHint(out, seen, "news", NEWS_CATEGORY_TO_TOPIC[newsCategory], item?.title);
    }
  }
  return out;
}

export async function getPublicTrendHints({
  currentUser,
  otherUser,
  category = "",
  language = "en",
  maxHints = MAX_TREND_HINTS,
}) {
  const normalizedCategory = normalizeCategory(category);
  const countryCode = normalizeCountry(
    currentUser?.location?.countryCode || otherUser?.location?.countryCode
  );
  const lang = language === "uk" ? "uk" : "en";
  const cacheKey = `${countryCode}:${lang}:${normalizedCategory || "auto"}:${maxHints}`;
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  const seen = new Set();
  const combined = [];
  for (const h of [
    ...(await youtubeTrendHints({ countryCode, category: normalizedCategory })),
    ...(await newsTrendHints({ countryCode, language: lang, category: normalizedCategory })),
    ...staticTrendHints({ category: normalizedCategory, maxHints }),
  ]) {
    pushHint(combined, seen, h.source, h.category, h.keyword);
    if (combined.length >= maxHints) break;
  }

  cache.set(cacheKey, { at: Date.now(), value: combined });
  return combined;
}

export function formatTrendHintsForPrompt(hints) {
  const rows = Array.isArray(hints) ? hints : [];
  if (!rows.length) return "";
  const byCategory = new Map();
  for (const h of rows) {
    const cat = normalizeCategory(h?.category);
    const keyword = safeKeyword(h?.keyword);
    if (!cat || !keyword) continue;
    const list = byCategory.get(cat) || [];
    if (!list.some((x) => x.toLowerCase() === keyword.toLowerCase())) {
      list.push(keyword);
    }
    byCategory.set(cat, list.slice(0, 4));
  }

  return [...byCategory.entries()]
    .map(([cat, list]) => `${cat}: ${list.join(", ")}`)
    .join(" | ");
}

