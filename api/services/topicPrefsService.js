import { ALLOWED_TOPIC_CATEGORIES } from "../config/topicCategories.js";
import { getAllProfileInterestTagsSet } from "../config/interestTagWhitelist.js";

const PROFILE_INTEREST_TAGS = getAllProfileInterestTagsSet();

export const PREF_WEIGHT_MIN = -10;
export const PREF_WEIGHT_MAX = 10;

export const CATEGORY_SELECTION_DELTA = 0.08;

export const SEND_TOPIC_DELTA = 0.10;

export const PREF_DECAY_PER_DAY = 0.99;

export const PREF_PRUNE_EPS = 0.02;

function clamp(n, min = PREF_WEIGHT_MIN, max = PREF_WEIGHT_MAX) {
  return Math.max(min, Math.min(max, n));
}

function bumpWeightMap(map, key, delta, min = PREF_WEIGHT_MIN, max = PREF_WEIGHT_MAX) {
  if (!delta || !key) return;
  const cur = Number(map.get(key)) || 0;
  map.set(key, clamp(cur + delta, min, max));
}

function mapFromMaybeMap(prev) {
  return prev instanceof Map
    ? new Map(prev)
    : new Map(Object.entries(prev && typeof prev === "object" ? prev : {}));
}

function normalizeCat(raw) {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

function normalizeTag(raw) {
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

function getOrderedCategories(item) {
  const primary = normalizeCat(item?.category);
  if (!primary || !ALLOWED_TOPIC_CATEGORIES.has(primary)) return { primary: "", ordered: [] };
  const raw =
    Array.isArray(item?.categories) && item.categories.length ? item.categories : [primary];
  const unique = [
    ...new Set(
      raw
        .filter((c) => typeof c === "string")
        .map((c) => c.trim().toLowerCase())
        .filter((c) => ALLOWED_TOPIC_CATEGORIES.has(c))
    ),
  ];
  const ordered = unique.includes(primary)
    ? [primary, ...unique.filter((c) => c !== primary)]
    : [primary, ...unique];
  return { primary, ordered };
}

function applyDecayToMap(map, factor) {
  for (const [k, v] of map.entries()) {
    const next = Number(v) * factor;
    if (!Number.isFinite(next) || Math.abs(next) < PREF_PRUNE_EPS) {
      map.delete(k);
      continue;
    }
    map.set(k, clamp(next));
  }
}

export function applyPreferenceDecay(topicPrefs, now = new Date()) {
  const prefs = topicPrefs && typeof topicPrefs === "object" ? topicPrefs : {};
  const updatedAt = prefs.updatedAt ? new Date(prefs.updatedAt) : null;
  if (!updatedAt || Number.isNaN(updatedAt.getTime())) return;

  const msPerDay = 24 * 60 * 60 * 1000;
  const days = Math.floor((now.getTime() - updatedAt.getTime()) / msPerDay);
  if (days <= 0) return;

  const factor = Math.pow(PREF_DECAY_PER_DAY, days);
  const catMap = mapFromMaybeMap(prefs.weightsByTopicCategory);
  const tagMap = mapFromMaybeMap(prefs.weightsByInterestTag);
  applyDecayToMap(catMap, factor);
  applyDecayToMap(tagMap, factor);

  prefs.weightsByTopicCategory = catMap;
  prefs.weightsByInterestTag = tagMap;
  prefs.updatedAt = now;
}

export function applyTopicSignalToUser(userDoc, item, delta, opts = {}) {
  if (!userDoc || !delta) return;

  userDoc.topicPrefs = userDoc.topicPrefs || {};
  applyPreferenceDecay(userDoc.topicPrefs, new Date());

  const catMap = mapFromMaybeMap(userDoc.topicPrefs.weightsByTopicCategory);
  const tagMap = mapFromMaybeMap(userDoc.topicPrefs.weightsByInterestTag);

  const categorySecondaryMultiplier =
    typeof opts.categorySecondaryMultiplier === "number" ? opts.categorySecondaryMultiplier : 0.5;
  const tagMultiplier = typeof opts.tagMultiplier === "number" ? opts.tagMultiplier : 0.35;

  const { primary, ordered } = getOrderedCategories(item);
  if (!primary) return;

  bumpWeightMap(catMap, primary, delta);
  for (const c of ordered.slice(1)) bumpWeightMap(catMap, c, delta * categorySecondaryMultiplier);

  const tags = Array.isArray(item?.interestTags) ? item.interestTags : [];
  for (const raw of tags) {
    const tag = normalizeTag(raw);
    if (!tag || !PROFILE_INTEREST_TAGS.has(tag)) continue;
    bumpWeightMap(tagMap, tag, delta * tagMultiplier);
  }

  userDoc.topicPrefs.weightsByTopicCategory = catMap;
  userDoc.topicPrefs.weightsByInterestTag = tagMap;
  userDoc.topicPrefs.updatedAt = new Date();
}

export function applyCategorySelectionToUser(userDoc, category) {
  const cat = normalizeCat(category);
  if (!cat || !ALLOWED_TOPIC_CATEGORIES.has(cat)) return;

  userDoc.topicPrefs = userDoc.topicPrefs || {};
  applyPreferenceDecay(userDoc.topicPrefs, new Date());

  const catMap = mapFromMaybeMap(userDoc.topicPrefs.weightsByTopicCategory);
  bumpWeightMap(catMap, cat, CATEGORY_SELECTION_DELTA);
  userDoc.topicPrefs.weightsByTopicCategory = catMap;
  userDoc.topicPrefs.updatedAt = new Date();
}

export function syncTopicPrefsWithProfile(userDoc, newProfileInterests) {
  if (!userDoc) return;
  userDoc.topicPrefs = userDoc.topicPrefs || {};
  applyPreferenceDecay(userDoc.topicPrefs, new Date());

  const tagSet = new Set();
  const map = newProfileInterests?.tagsByCategory;
  const entries =
    map instanceof Map ? Array.from(map.entries()) : Object.entries(map || {});
  for (const [, tags] of entries) {
    if (!Array.isArray(tags)) continue;
    for (const raw of tags) {
      const t = normalizeTag(raw);
      if (t) tagSet.add(t);
    }
  }

  const tagMap = mapFromMaybeMap(userDoc.topicPrefs.weightsByInterestTag);
  for (const k of tagMap.keys()) {
    if (!tagSet.has(k)) tagMap.delete(k);
  }
  userDoc.topicPrefs.weightsByInterestTag = tagMap;
  userDoc.topicPrefs.updatedAt = new Date();
}

