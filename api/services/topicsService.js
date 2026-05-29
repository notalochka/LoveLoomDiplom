import { getTopicLlmPrimary, runTopicLlmGenerate } from "./topicLlmGenerate.js";
import { parseLlmJsonArray } from "../utils/llmJsonParse.js";
import {
  ALLOWED_TOPIC_CATEGORIES,
  TOPIC_CATEGORY_LIST,
} from "../config/topicCategories.js";
import { getAllProfileInterestTagsSet } from "../config/interestTagWhitelist.js";
import { PROFILE_INTEREST_CATALOG } from "../config/profileInterestCatalog.js";
import { pickUniqueTopicItemsInOrder } from "../utils/topicTextDedupe.js";
import { applyPreferenceDecay } from "./topicPrefsService.js";
import { formatTrendHintsForPrompt } from "./trendsService.js";

const PROFILE_INTEREST_TAG_WHITELIST = getAllProfileInterestTagsSet();

const MAX_INTEREST_TAGS_PER_TOPIC = 2;

const MAX_TOPIC_CATEGORIES_PER_TOPIC = 1;

const PROMPT_AUDIENCE_AND_UNIQUE_INTERESTS_RULES = `
Who the question is for (critical):
- User A and User B are two different people. Do NOT phrase a question as if BOTH share a specific hobby, skill, or practice unless that interest clearly appears for BOTH in the overlap lines below ("Shared categories", "Shared tags by category") OR the wording stays broad enough that neither person must have that hobby to answer.
- If an interest appears ONLY under one user's profile (see "User A unique tags" / "User B unique tags"), do NOT imply the other person does that activity too. Avoid "you both" / plural "your" for that niche skill. Prefer: a general angle on the theme, curiosity about the topic, or a bridge that uses something the second user actually lists (without assigning them the first user's hobby).
- Apply the same rule symmetrically for either side.
- When a question must connect both users (e.g. auto-mode), combine interests honestly: never attribute one user's concrete hobby to the other; only link what each profile actually supports.
`.trim();

const PREFS_PROMPT_MIN_ABS = 0.35;
const PREFS_PROMPT_MAX_CATEGORIES = 4;
const PREFS_PROMPT_MAX_TAGS = 6;

const PROMPT_AUDIENCE_RULES_COMPACT = `
Audience: User A and User B are different people. Do not assume both share a hobby unless it appears under shared overlap. Do not assign one user's unique hobby to the other.
`.trim();

function collectTagsFromProfile(profileInterests) {
  const set = new Set();
  const map = profileInterests?.tagsByCategory;
  if (!map || typeof map !== "object") return set;
  const entries =
    map instanceof Map ? Array.from(map.entries()) : Object.entries(map);
  for (const [, tags] of entries) {
    if (!Array.isArray(tags)) continue;
    for (const t of tags) {
      if (typeof t === "string" && t.trim()) set.add(t.trim());
    }
  }
  return set;
}

function buildCompactAllowedInterestTagList(currentUser, otherUser, normalizedCategory) {
  const set = new Set();
  for (const t of collectTagsFromProfile(currentUser?.profileInterests)) {
    if (PROFILE_INTEREST_TAG_WHITELIST.has(t)) set.add(t);
  }
  for (const t of collectTagsFromProfile(otherUser?.profileInterests)) {
    if (PROFILE_INTEREST_TAG_WHITELIST.has(t)) set.add(t);
  }
  if (normalizedCategory && PROFILE_INTEREST_CATALOG[normalizedCategory]) {
    for (const t of PROFILE_INTEREST_CATALOG[normalizedCategory]) {
      if (PROFILE_INTEREST_TAG_WHITELIST.has(t)) set.add(t);
    }
  }
  const list = [...set].sort();
  if (list.length >= 8) return list.join(", ");
  return [...PROFILE_INTEREST_TAG_WHITELIST].sort().slice(0, 36).join(", ");
}

function normalizeTopicWhitespace(text) {
  return String(text || "").replace(/\s+/g, " ").trim();
}

function countDistinctProfileTags(profileInterests) {
  const map = profileInterests?.tagsByCategory;
  if (!map || typeof map !== "object") return 0;
  const entries =
    map instanceof Map ? Array.from(map.entries()) : Object.entries(map);
  const set = new Set();
  for (const [, tags] of entries) {
    if (!Array.isArray(tags)) continue;
    for (const t of tags) {
      if (typeof t !== "string") continue;
      const s = t.trim().toLowerCase();
      if (s) set.add(s);
    }
  }
  return set.size;
}

function countDistinctProfileCategories(profileInterests) {
  const map = profileInterests?.tagsByCategory;
  if (!map || typeof map !== "object") return 0;
  const entries =
    map instanceof Map ? Array.from(map.entries()) : Object.entries(map);
  const set = new Set();
  for (const [catRaw, tags] of entries) {
    if (!Array.isArray(tags) || tags.length === 0) continue;
    const c = String(catRaw || "").trim().toLowerCase();
    if (c) set.add(c);
  }
  return set.size;
}

function pickRandomDistinct(arr, count) {
  const src = Array.isArray(arr) ? [...arr] : [];
  for (let i = src.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [src[i], src[j]] = [src[j], src[i]];
  }
  return src.slice(0, Math.max(0, count));
}

function entriesFromMaybeMap(m) {
  if (!m || typeof m !== "object") return [];
  return m instanceof Map ? Array.from(m.entries()) : Object.entries(m);
}

function toDecayedPrefs(prefsRaw) {
  if (!prefsRaw || typeof prefsRaw !== "object") return null;
  const prefs = { ...prefsRaw };
  applyPreferenceDecay(prefs, new Date());
  return prefs;
}

function mapNumPairs(m) {
  return entriesFromMaybeMap(m)
    .map(([k, v]) => [String(k), Number(v)])
    .filter(([, v]) => Number.isFinite(v));
}

function summarizeSharedAdaptivePrefs(topicPrefsA, topicPrefsB) {
  const a = toDecayedPrefs(topicPrefsA);
  const b = toDecayedPrefs(topicPrefsB);
  if (!a || !b) return { block: "" };

  const aCats = new Map(mapNumPairs(a.weightsByTopicCategory));
  const bCats = new Map(mapNumPairs(b.weightsByTopicCategory));
  const aTags = new Map(mapNumPairs(a.weightsByInterestTag));
  const bTags = new Map(mapNumPairs(b.weightsByInterestTag));

  const sharedPosCats = [];
  for (const [k, va] of aCats.entries()) {
    const vb = bCats.get(k);
    if (vb === undefined) continue;
    if (va > PREFS_PROMPT_MIN_ABS && vb > PREFS_PROMPT_MIN_ABS) {
      sharedPosCats.push([k, va, vb]);
    }
  }
  sharedPosCats.sort((x, y) => Math.min(y[1], y[2]) - Math.min(x[1], x[2]));

  const sharedPosTags = [];
  for (const [k, va] of aTags.entries()) {
    const vb = bTags.get(k);
    if (vb === undefined) continue;
    if (va > PREFS_PROMPT_MIN_ABS && vb > PREFS_PROMPT_MIN_ABS) {
      sharedPosTags.push([k, va, vb]);
    }
  }
  sharedPosTags.sort((x, y) => Math.min(y[1], y[2]) - Math.min(x[1], x[2]));

  const avoidCats = new Map();
  for (const [k, va] of aCats.entries()) {
    if (va < -PREFS_PROMPT_MIN_ABS) avoidCats.set(k, Math.min(avoidCats.get(k) ?? 0, va));
  }
  for (const [k, vb] of bCats.entries()) {
    if (vb < -PREFS_PROMPT_MIN_ABS) avoidCats.set(k, Math.min(avoidCats.get(k) ?? 0, vb));
  }
  const avoidCatsList = [...avoidCats.entries()].sort((x, y) => x[1] - y[1]);

  const avoidTags = new Map();
  for (const [k, va] of aTags.entries()) {
    if (va < -PREFS_PROMPT_MIN_ABS) avoidTags.set(k, Math.min(avoidTags.get(k) ?? 0, va));
  }
  for (const [k, vb] of bTags.entries()) {
    if (vb < -PREFS_PROMPT_MIN_ABS) avoidTags.set(k, Math.min(avoidTags.get(k) ?? 0, vb));
  }
  const avoidTagsList = [...avoidTags.entries()].sort((x, y) => x[1] - y[1]);

  const fmtShared = (rows, max) =>
    rows
      .slice(0, max)
      .map(([k, va, vb]) => `${k} (A:${va.toFixed(2)}, B:${vb.toFixed(2)})`)
      .join(", ");
  const fmtAvoid = (rows, max) =>
    rows
      .slice(0, max)
      .map(([k, v]) => `${k} (${v.toFixed(2)})`)
      .join(", ");

  const posCatsStr = fmtShared(sharedPosCats, PREFS_PROMPT_MAX_CATEGORIES);
  const posTagsStr = fmtShared(sharedPosTags, PREFS_PROMPT_MAX_TAGS);
  const avoidCatsStr = fmtAvoid(avoidCatsList, PREFS_PROMPT_MAX_CATEGORIES);
  const avoidTagsStr = fmtAvoid(avoidTagsList, PREFS_PROMPT_MAX_TAGS);

  if (!posCatsStr && !posTagsStr && !avoidCatsStr && !avoidTagsStr) return { block: "" };

  const block = `
Adaptive preferences (shared focus across BOTH users):
- Use these as SOFT guidance to tilt topic selection, not as hard constraints.
- Shared positive categories (both like): ${posCatsStr || "N/A"}
- Shared positive interestTags (both like): ${posTagsStr || "N/A"}
- Soft avoid (at least one dislikes): do not make these DOMINANT in auto-mode unless user explicitly selected that category.
  - Categories: ${avoidCatsStr || "N/A"}
  - interestTags: ${avoidTagsStr || "N/A"}
`.trim();

  return { block };
}

function normalizeInterestTagsField(rawTags, allowedSet) {
  if (!Array.isArray(rawTags)) return [];
  const out = [];
  const seen = new Set();
  const allowed =
    allowedSet instanceof Set && allowedSet.size > 0
      ? allowedSet
      : PROFILE_INTEREST_TAG_WHITELIST;
  for (const t of rawTags) {
    if (typeof t !== "string") continue;
    const s = t.trim().toLowerCase().replace(/\s+/g, "_");
    if (!s || !allowed.has(s) || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
    if (out.length >= MAX_INTEREST_TAGS_PER_TOPIC) break;
  }
  return out;
}

/**
 * @param {unknown} rawCats
 * @param {string} primary
 * @param {string} batchCategory normalized lowercase or ""
 */
function normalizeCategoriesField(rawCats, primary, batchCategory) {
  let arr = [];
  if (Array.isArray(rawCats)) {
    arr = rawCats
      .filter((c) => typeof c === "string")
      .map((c) => c.trim().toLowerCase())
      .filter((c) => ALLOWED_TOPIC_CATEGORIES.has(c));
  }
  arr = [...new Set(arr)];
  if (!arr.includes(primary)) arr.unshift(primary);

  const enforceBatch =
    batchCategory && ALLOWED_TOPIC_CATEGORIES.has(batchCategory);
  if (enforceBatch) {
    arr = [batchCategory, ...arr.filter((c) => c !== batchCategory)];
  }

  return arr.slice(0, MAX_TOPIC_CATEGORIES_PER_TOPIC);
}

/**
 * @param {unknown} raw
 * @param {string} batchCategory normalized lowercase or ""
 */
function normalizeTopicItem(raw, batchCategory) {
  const obj =
    raw && typeof raw === "object"
      ? raw
      : typeof raw === "string"
        ? { text: raw, category: batchCategory }
        : {};
  const textRaw = typeof obj.text === "string" ? obj.text : "";
  const text = normalizeTopicWhitespace(textRaw);
  let cat =
    typeof obj.category === "string"
      ? obj.category.trim().toLowerCase()
      : "";

  const enforceBatch =
    batchCategory && ALLOWED_TOPIC_CATEGORIES.has(batchCategory);

  if (enforceBatch) {
    cat = batchCategory;
  } else if (!ALLOWED_TOPIC_CATEGORIES.has(cat)) {
    cat = "icebreakers";
  }

  const categories = normalizeCategoriesField(
    obj.categories,
    cat,
    batchCategory
  );
  const primary = enforceBatch ? batchCategory : categories[0] || cat;

  const allowedTagsForThisCategory =
    !enforceBatch && primary && Object.prototype.hasOwnProperty.call(PROFILE_INTEREST_CATALOG, primary)
      ? new Set(PROFILE_INTEREST_CATALOG[primary].map((t) => String(t).trim().toLowerCase()))
      : null;

  const interestTags = normalizeInterestTagsField(
    obj.interestTags ?? obj.profileInterestTags ?? obj.tags,
    allowedTagsForThisCategory
  );

  let categoriesOut = categories.length ? [...categories] : [primary];
  if (categoriesOut[0] !== primary) {
    categoriesOut = [primary, ...categoriesOut.filter((c) => c !== primary)];
  }

  return {
    text,
    category: primary,
    categories: categoriesOut.slice(0, MAX_TOPIC_CATEGORIES_PER_TOPIC),
    interestTags,
  };
}

function safeJsonParse(text) {
  return parseLlmJsonArray(text);
}

const ANTI_REPEAT_PROMPT_MAX_LINES = 40;

function formatAntiRepeatBulletLines(texts, maxLines = ANTI_REPEAT_PROMPT_MAX_LINES) {
  const lines = [];
  for (const raw of texts) {
    if (lines.length >= maxLines) break;
    const s = String(raw || "").trim();
    if (!s) continue;
    lines.push(s.length > 140 ? `${s.slice(0, 137)}…` : s);
  }
  return lines.map((s) => `- ${s}`).join("\n");
}

function buildAntiRepeatPromptSection(recentTopicTextsForPrompt, maxLines) {
  if (!Array.isArray(recentTopicTextsForPrompt) || !recentTopicTextsForPrompt.length) {
    return "";
  }
  const bullets = formatAntiRepeatBulletLines(
    recentTopicTextsForPrompt,
    maxLines ?? ANTI_REPEAT_PROMPT_MAX_LINES
  );
  if (!bullets) return "";
  return `
Uniqueness — your prior batches for this chat with the same match:
The following conversation starters were produced in YOUR earlier generations for this conversation (not the other person's).
Do NOT repeat the same wording. Do NOT ask essentially the same question with different wording—use clearly new angles and subjects.
${bullets}
`.trim();
}

function buildTopUpTopicsPrompt({
  needCount,
  languageBlock,
  categoryLine,
  categoryRules,
  autoRules,
  allowedInterestTagList,
  avoidTexts,
  currentInterests,
  otherInterests,
  overlap,
  focus,
  explorationRequiredMin = 0,
  explorationCategoryList = [],
  adaptivePrefsBlock = "",
  publicTrendBlock = "",
  trendRequiredMin = 0,
}) {
  const avoidLines = Array.from(
    new Set((avoidTexts || []).map((t) => String(t).trim()).filter(Boolean))
  );
  const avoidBullets = formatAntiRepeatBulletLines(avoidLines.slice(0, 55));

  const explorationCats =
    Array.isArray(explorationCategoryList) && explorationCategoryList.length
      ? explorationCategoryList
      : [];
  const explorationBlock =
    explorationRequiredMin > 0 && explorationCats.length > 0
      ? `
Exploration requirement (auto-mode only):
- At least ${Math.min(explorationRequiredMin, needCount)} of the ${needCount} topics MUST use "category" from this set (exact spellings): ${explorationCats
    .map((c) => `"${c}"`)
    .join(", ")}.
- These exploration topics must still be easy to answer even if only ONE user has that specific hobby/skill.
`.trim()
      : "";

  const trendRequirementBlock =
    publicTrendBlock && trendRequiredMin > 0
      ? `
Public trend requirement:
- At least ${Math.min(trendRequiredMin, needCount)} of the ${needCount} topics MUST be clearly inspired by the public trend hints below.
- Use the underlying theme/angle, NOT exact headlines or video titles. Keep it safe, light, and natural.
- Do not use the words "trend", "news", "YouTube", "API", or source names in the topic text.
`.trim()
      : "";

  return `
You are an assistant for an online dating chat. Additional topics are required because some candidates were too similar to questions you already generated for this chat.

Output ONLY valid JSON: an array of exactly ${needCount} objects. No markdown, no extra text.

${languageBlock}
${categoryLine}
- Each object MUST have this shape:
  {"text":"<question>","category":"<topic category>","categories":["<same as category first>"],"interestTags":["<0-2 profile tags>"]}
- "categories": EXACTLY 1 item (same vocabulary as "category"); it MUST equal "category". Do not add secondary categories.
- "interestTags": at most ${MAX_INTEREST_TAGS_PER_TOPIC} items (prefer 1). Use ONLY tags from this whitelist (exact snake_case): ${allowedInterestTagList}. Each tag must be clearly grounded in the question wording; no unrelated tags; no near-duplicate themes.
  Auto-mode: interestTags MUST belong to the SAME category as "category" (no cross-category mixing).
- Coherence: one main angle per question; categories and tags must all support it.
${PROMPT_AUDIENCE_AND_UNIQUE_INTERESTS_RULES}
- Each text must be <= 120 characters.
- Use gender-neutral language. Do not assume identities.
- Do NOT use greetings or chat openers in any language. Do NOT directly address the user by name.
- Every topic must be a question and must end with a "?" character.
- Diversity: at most 1 topic may mention the country/location; at most 2 topics may mention age.
- Do not mention profiles, prompts, AI, models, or the fact that anything was generated.
- Avoid mental health, trauma, intimate details, medical, or legal topics.
- Do not ask for personal contact details (phone number, exact address, social handles).
${categoryRules ? "\n" + categoryRules : ""}
${autoRules ? "\n" + autoRules : ""}
${explorationBlock ? "\n\n" + explorationBlock : ""}
${trendRequirementBlock ? "\n\n" + trendRequirementBlock : ""}

${adaptivePrefsBlock ? adaptivePrefsBlock + "\n\n" : ""}${publicTrendBlock ? publicTrendBlock + "\n\n" : ""}User A interests summary: ${currentInterests || "N/A"}
User B interests summary: ${otherInterests || "N/A"}

Computed interest overlap (use this strongly, especially in auto-mode):
- Shared categories: ${
  overlap.sharedCategories.length ? overlap.sharedCategories.join(", ") : "N/A"
}
- Shared tags by category: ${formatTagsByCategory(overlap.sharedTagsByCategory)}
- User A unique tags: ${formatTagsByCategory(overlap.aUniqueTagsByCategory)}
- User B unique tags: ${formatTagsByCategory(overlap.bUniqueTagsByCategory)}

Category focus (if Category is set, prioritize this):
- Focus category: ${focus?.category || "N/A"}
- Shared tags in focus category: ${focus?.shared?.length ? focus.shared.map(humanizeTag).join(", ") : "N/A"}
- User A unique tags in focus category: ${focus?.aUnique?.length ? focus.aUnique.map(humanizeTag).join(", ") : "N/A"}
- User B unique tags in focus category: ${focus?.bUnique?.length ? focus.bUnique.map(humanizeTag).join(", ") : "N/A"}

Critical — do NOT repeat or closely paraphrase ANY line below (from your earlier generations in this chat or already accepted in this round):
${avoidBullets || "(none)"}
`.trim();
}

const JSON_REPAIR_SUFFIX =
  "\n\nCRITICAL: Reply with ONLY a raw JSON array. No markdown fences, no commentary.";

async function fetchTopicLlmRows(prompt, normalizedCategory, maxItems) {
  let { text, usedModel } = await runTopicLlmGenerate(prompt);
  try {
    return {
      rows: parseTopicRows(text, normalizedCategory, maxItems),
      usedModel,
    };
  } catch (err) {
    if (!String(err?.message || "").includes("JSON array")) throw err;
    console.warn("[topics] JSON parse failed, retrying LLM once");
    ({ text, usedModel } = await runTopicLlmGenerate(prompt + JSON_REPAIR_SUFFIX));
    return {
      rows: parseTopicRows(text, normalizedCategory, maxItems),
      usedModel,
    };
  }
}

function parseTopicRows(text, normalizedCategory, maxItems) {
  const parsed = safeJsonParse(text);
  if (!Array.isArray(parsed)) {
    throw new Error("LLM response is not a JSON array");
  }
  return parsed
    .map((raw) => normalizeTopicItem(raw, normalizedCategory))
    .map((item) => ({
      ...item,
      text: normalizeTopicWhitespace(item.text),
    }))
    .filter((item) => item.text.endsWith("?"))
    .slice(0, maxItems);
}

function summarizeInterests(profileInterests) {
  const tagsByCategory = profileInterests?.tagsByCategory;
  if (!tagsByCategory || typeof tagsByCategory !== "object") return "";

  const parts = [];
  const entries =
    tagsByCategory instanceof Map
      ? Array.from(tagsByCategory.entries())
      : Object.entries(tagsByCategory);

  for (const [categoryRaw, tags] of entries) {
    const category = String(categoryRaw || "").trim().toLowerCase();
    if (!category) continue;
    if (!Array.isArray(tags) || tags.length === 0) continue;
    parts.push(
      `${category}: ${tags.slice(0, 5).map(humanizeTag).join(", ")}`
    );
  }
  return parts.join(" | ");
}

function humanizeTag(tag) {
  if (typeof tag !== "string") return "";
  const s = tag.replaceAll("_", " ").trim();
  if (!s) return "";
  // Small nicety for common acronyms
  if (s.toLowerCase() === "pc gaming") return "PC gaming";
  if (s.toLowerCase() === "rnb") return "R&B";
  return s;
}

function getTagsByCategory(profileInterests) {
  const map = profileInterests?.tagsByCategory;
  if (!map || typeof map !== "object") return {};
  /** @type {Record<string, string[]>} */
  const out = {};
  const entries =
    map instanceof Map ? Array.from(map.entries()) : Object.entries(map);

  for (const [catRaw, tags] of entries) {
    const cat = String(catRaw || "").trim().toLowerCase();
    if (!cat) continue;
    if (!Array.isArray(tags)) continue;
    const cleaned = tags
      .filter((t) => typeof t === "string")
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (cleaned.length) out[cat] = cleaned;
  }
  return out;
}

function computeInterestOverlap(aInterests, bInterests) {
  const a = getTagsByCategory(aInterests);
  const b = getTagsByCategory(bInterests);

  const aCats = new Set(Object.keys(a));
  const bCats = new Set(Object.keys(b));
  const sharedCategories = [...aCats].filter((c) => bCats.has(c));

  /** @type {Record<string, string[]>} */
  const sharedTagsByCategory = {};
  /** @type {Record<string, string[]>} */
  const aUniqueTagsByCategory = {};
  /** @type {Record<string, string[]>} */
  const bUniqueTagsByCategory = {};

  for (const cat of sharedCategories) {
    const aSet = new Set(a[cat] || []);
    const bSet = new Set(b[cat] || []);
    const shared = [...aSet].filter((t) => bSet.has(t));
    if (shared.length) {
      sharedTagsByCategory[cat] = shared.slice(0, 5);
    }

    const aUnique = [...aSet].filter((t) => !bSet.has(t));
    const bUnique = [...bSet].filter((t) => !aSet.has(t));
    if (aUnique.length) aUniqueTagsByCategory[cat] = aUnique.slice(0, 5);
    if (bUnique.length) bUniqueTagsByCategory[cat] = bUnique.slice(0, 5);
  }

  // Categories that exist only on one side
  for (const cat of aCats) {
    if (bCats.has(cat)) continue;
    aUniqueTagsByCategory[cat] = (a[cat] || []).slice(0, 5);
  }
  for (const cat of bCats) {
    if (aCats.has(cat)) continue;
    bUniqueTagsByCategory[cat] = (b[cat] || []).slice(0, 5);
  }

  return {
    sharedCategories,
    sharedTagsByCategory,
    aUniqueTagsByCategory,
    bUniqueTagsByCategory,
  };
}

function computeCategoryFocus({ overlap, category }) {
  const normalizedCategory =
    typeof category === "string" ? category.trim().toLowerCase() : "";
  if (!normalizedCategory) return null;

  const shared = overlap.sharedTagsByCategory?.[normalizedCategory] || [];
  const aUnique = overlap.aUniqueTagsByCategory?.[normalizedCategory] || [];
  const bUnique = overlap.bUniqueTagsByCategory?.[normalizedCategory] || [];

  const hasAny = shared.length > 0 || aUnique.length > 0 || bUnique.length > 0;

  return {
    category: normalizedCategory,
    hasAny,
    shared,
    aUnique,
    bUnique,
  };
}

function formatTagsByCategory(tagsByCategory, maxCategories = 6) {
  const entries = Object.entries(tagsByCategory || {})
    .filter(([, tags]) => Array.isArray(tags) && tags.length)
    .slice(0, maxCategories)
    .map(([cat, tags]) => `${cat}: ${tags.map(humanizeTag).join(", ")}`);
  return entries.length ? entries.join(" | ") : "N/A";
}

export async function generateTopics({
  currentUser,
  otherUser,
  category,
  language = "en",
  recentTopicTextsForPrompt = [],
  recentTopicTextsForDedup = [],
  currentUserTopicPrefs = null,
  otherUserTopicPrefs = null,
  publicTrendHints = [],
}) {
  const TARGET_TOPIC_COUNT = 7;

  const currentInterests = summarizeInterests(currentUser?.profileInterests);
  const otherInterests = summarizeInterests(otherUser?.profileInterests);
  const overlap = computeInterestOverlap(
    currentUser?.profileInterests,
    otherUser?.profileInterests
  );
  const focus = computeCategoryFocus({ overlap, category });

  const normalizedCategory =
    typeof category === "string" ? category.trim().toLowerCase() : "";
  const lang = language === "uk" ? "uk" : "en";
  const compactForGroq = getTopicLlmPrimary() === "groq";
  const allowedInterestTagList = compactForGroq
    ? buildCompactAllowedInterestTagList(currentUser, otherUser, normalizedCategory)
    : [...PROFILE_INTEREST_TAG_WHITELIST].sort().join(", ");

  let adaptiveBlock = summarizeSharedAdaptivePrefs(
    currentUserTopicPrefs || currentUser?.topicPrefs,
    otherUserTopicPrefs || otherUser?.topicPrefs
  ).block;
  if (compactForGroq && adaptiveBlock.length > 500) {
    adaptiveBlock = `${adaptiveBlock.slice(0, 497)}…`;
  }

  const trendSummary = formatTrendHintsForPrompt(publicTrendHints);
  const publicTrendBlock = trendSummary
    ? compactForGroq
      ? `Trend hints (use at least 1 topic): ${trendSummary.slice(0, 320)}`
      : `
Optional public trend context:
- If trend hints are provided, include at least 1 of the ${TARGET_TOPIC_COUNT} topics that is clearly inspired by them.
- Use these as controlled inspiration for ${normalizedCategory ? "this selected category" : "auto-mode diversity/exploration"}.
- Do NOT make public trends dominate the batch. Profiles, overlap, safety rules, and adaptive preferences remain more important.
- Use the underlying theme/angle, NOT exact headlines or video titles. Keep it safe, light, and natural.
- Do NOT mention APIs, sources, or that a topic is trending.
- Trend hints: ${trendSummary}
`.trim()
    : "";

  const trendRequiredCount = publicTrendBlock ? 1 : 0;

  const aTags = countDistinctProfileTags(currentUser?.profileInterests);
  const bTags = countDistinctProfileTags(otherUser?.profileInterests);
  const aCats = countDistinctProfileCategories(currentUser?.profileInterests);
  const bCats = countDistinctProfileCategories(otherUser?.profileInterests);
  const totalTags = aTags + bTags;
  const totalCats = aCats + bCats;
  const dataSparse = totalTags < 6 && totalCats < 4;
  const contextWide = totalTags >= 16 || totalCats >= 10;

  const explorationCount =
    normalizedCategory
      ? 0
      : dataSparse
        ? 0
        : contextWide
          ? 2
          : 1;

  const sharedCats = new Set(overlap.sharedCategories || []);
  const explorationPool = TOPIC_CATEGORY_LIST.filter((c) => !sharedCats.has(c));
  const explorationCategoryList =
    explorationCount > 0
      ? pickRandomDistinct(
          explorationPool.length ? explorationPool : TOPIC_CATEGORY_LIST,
          explorationCount
        )
      : [];

  const languageBlock =
    lang === "uk"
      ? `
Output language:
- Write every "text" field as a natural Ukrainian question (українська).
- JSON keys must remain in English as specified (text, category, categories, interestTags).
- interestTags values MUST stay exactly as in the whitelist below (English snake_case identifiers only).
- Use Ukrainian country names in questions when referring to location (e.g. UA → Україна).
`.trim()
      : `
Output language:
- Write every "text" field in English.
- JSON keys must remain in English as specified (text, category, categories, interestTags).
- interestTags values MUST stay exactly as in the whitelist below (English snake_case identifiers only).
- Use English country names in questions when referring to location (e.g. UA → Ukraine).
`.trim();

  const categoryLine = normalizedCategory
    ? `- Batch category (user selected): "${normalizedCategory}". Field "category" MUST be exactly "${normalizedCategory}". Put it first in "categories".`
    : compactForGroq
      ? `- Batch category: (auto). Choose one category per topic from: ${TOPIC_CATEGORY_LIST.join(", ")}.`
      : `- Batch category: (auto). For each topic, choose "category" as the strongest single label from this list (exact spellings):
${TOPIC_CATEGORY_LIST.map((c) => `  - "${c}"`).join("\n")}`;
  const autoRules = normalizedCategory
    ? ""
    : `
Auto-mode rules:
- Field "categories": EXACTLY 1 item from the topic category list above. "categories"[0] MUST equal "category".
- Do not add secondary categories. Keep each question focused on one primary theme.
- Auto-mode tagging rule: every value in "interestTags" MUST belong to the SAME category as the topic's "category". Do not mix a category with tags from other categories.
- Prefer shared interests first; then use complementary (unique) interests from both users.
- At least 5 of the ${TARGET_TOPIC_COUNT} topics must explicitly mention:
  - at least 1 interest from User A, AND
  - at least 1 interest from User B.
`.trim();

  const categoryRules = normalizedCategory
    ? `
Category-mode rules:
- "category" must stay "${normalizedCategory}". "categories" must be exactly ["${normalizedCategory}"].
- Keep topics personalized using category-specific interests first.
- If there are shared tags in this category, prefer them.
- Otherwise, use complementary tags from both users in this category.
- If neither user has tags in this category, still generate questions in this category, but connect to other interests or location.
`.trim()
    : "";

  const explorationBlock =
    explorationCount > 0 && explorationCategoryList.length > 0
      ? `
Exploration (auto-mode diversity):
- Exactly ${explorationCount} of the ${TARGET_TOPIC_COUNT} topics MUST have primary field "category" equal to ONE of these categories (exact spellings): ${explorationCategoryList
    .map((c) => `"${c}"`)
    .join(", ")}.
- Exploration topics must still connect both users in a natural way, but must be answerable even if only ONE of the users has experience in that category. Prefer curiosity, opinions, or light hypotheticals—do not assume both practice the activity.
`.trim()
      : "";

  const antiRepeatSection = buildAntiRepeatPromptSection(
    Array.isArray(recentTopicTextsForPrompt) ? recentTopicTextsForPrompt : [],
    compactForGroq ? 5 : ANTI_REPEAT_PROMPT_MAX_LINES
  );

  const recentDedup = Array.isArray(recentTopicTextsForDedup)
    ? recentTopicTextsForDedup.map((t) => String(t).trim()).filter(Boolean)
    : [];

  const prompt = `
You are an assistant for an online dating chat. Generate short, safe conversation starters.

Requirements:
${languageBlock}
${categoryLine}
- Output ONLY valid JSON: an array of exactly ${TARGET_TOPIC_COUNT} objects. No markdown, no extra text.
- Each object MUST have this shape:
  {"text":"<question>","category":"<topic category>","categories":["<same as category first>"],"interestTags":["<0-2 profile tags>"]}
- "categories": EXACTLY 1 item only (same vocabulary as "category"); it MUST equal "category". Do not add secondary categories.
- "interestTags": at most ${MAX_INTEREST_TAGS_PER_TOPIC} items (prefer 1). Use ONLY tags from this whitelist (exact spelling with underscores). Each tag MUST map to something explicitly named or clearly implied in the question—do not list hobbies the question does not touch. Do not output near-duplicate tags. If none fit, use [].
  Auto-mode: interestTags MUST belong to the SAME category as "category" (no cross-category mixing).
  Allowed interestTags: ${allowedInterestTagList}
- Coherence: pick ONE main angle per question; every category and tag must support that same angle (no "tag soup" across unrelated hobbies).
- Each text must be <= 120 characters.
- Avoid sexual content, hate, harassment, and sensitive personal data.
- Use gender-neutral language. Do not assume identities.
- Do NOT use greetings or chat openers in any language (e.g. Hey/Hi/Hello; Привіт/Вітаю/Добрий день). Do NOT directly address the user by name.
- Every topic must be a question and must end with a "?" character.
- Diversity: at most 1 topic may mention the country/location; at most 2 topics may mention age.
- Do not mention profiles, prompts, AI, models, or the fact that anything was generated.
- Avoid mental health, trauma, intimate details, medical, or legal topics.
- Do not ask for personal contact details (phone number, exact address, social handles).
- If profiles include country as ISO2, use the full country name in the question (never the raw code), matching the output language as above.
- Prefer topics that connect both users' interests and location.
${compactForGroq ? PROMPT_AUDIENCE_RULES_COMPACT : PROMPT_AUDIENCE_AND_UNIQUE_INTERESTS_RULES}
- Avoid repeating the exact same idea.
${categoryRules ? "\n" + categoryRules : ""}
${autoRules ? "\n" + autoRules : ""}
${explorationBlock ? "\n" + explorationBlock : ""}
${trendRequiredCount ? "\nTrend requirement:\n- At least 1 topic in this batch MUST be clearly inspired by the public trend hints below, while still respecting profiles, category rules, and safety.\n- Do not copy trend titles verbatim; turn them into natural dating conversation questions." : ""}

${adaptiveBlock ? `${adaptiveBlock}\n\n` : ""}${publicTrendBlock ? `${publicTrendBlock}\n\n` : ""}${antiRepeatSection ? `${antiRepeatSection}\n\n` : ""}User A profile:
- Age: ${currentUser?.age || ""}
- Bio: ${currentUser?.bio || ""}
- Country (ISO2 code): ${currentUser?.location?.countryCode || ""}
- Interests: ${currentInterests || "N/A"}

User B profile:
- Age: ${otherUser?.age || ""}
- Bio: ${otherUser?.bio || ""}
- Country (ISO2 code): ${otherUser?.location?.countryCode || ""}
- Interests: ${otherInterests || "N/A"}

Computed interest overlap (use this strongly, especially in auto-mode):
- Shared categories: ${
  overlap.sharedCategories.length ? overlap.sharedCategories.join(", ") : "N/A"
}
- Shared tags by category: ${formatTagsByCategory(overlap.sharedTagsByCategory)}
- User A unique tags: ${formatTagsByCategory(overlap.aUniqueTagsByCategory)}
- User B unique tags: ${formatTagsByCategory(overlap.bUniqueTagsByCategory)}

Category focus (if Category is set, prioritize this):
- Focus category: ${focus?.category || "N/A"}
- Shared tags in focus category: ${focus?.shared?.length ? focus.shared.map(humanizeTag).join(", ") : "N/A"}
- User A unique tags in focus category: ${focus?.aUnique?.length ? focus.aUnique.map(humanizeTag).join(", ") : "N/A"}
- User B unique tags in focus category: ${focus?.bUnique?.length ? focus.bUnique.map(humanizeTag).join(", ") : "N/A"}
`.trim();

  const { rows: firstRows, usedModel } = await fetchTopicLlmRows(
    prompt,
    normalizedCategory,
    14
  );
  let merged = pickUniqueTopicItemsInOrder(
    firstRows,
    recentDedup,
    TARGET_TOPIC_COUNT
  );

  const countExplorationIn = (rows) => {
    if (!explorationCategoryList.length) return 0;
    const set = new Set(explorationCategoryList);
    return (rows || []).filter((t) => set.has(String(t.category || "").trim().toLowerCase())).length;
  };

  const countTrendInspiredIn = (rows) => {
    if (!publicTrendHints.length) return 0;
    const hintWords = new Set();
    for (const hint of publicTrendHints) {
      const parts = String(hint?.keyword || "")
        .toLowerCase()
        .split(/[^a-zа-яіїєґёъыь0-9]+/i)
        .filter((w) => w.length >= 4);
      for (const p of parts) hintWords.add(p);
    }
    if (hintWords.size === 0) return 0;
    return (rows || []).filter((t) => {
      const text = `${t.text || ""} ${t.category || ""} ${(t.interestTags || []).join(" ")}`.toLowerCase();
      for (const word of hintWords) {
        if (text.includes(word)) return true;
      }
      return false;
    }).length;
  };

  const prioritizeTrendInspiredRows = (rows) => {
    if (!trendRequiredCount || !Array.isArray(rows) || rows.length <= TARGET_TOPIC_COUNT) {
      return rows;
    }
    const trendRows = rows.filter((r) => countTrendInspiredIn([r]) > 0);
    const otherRows = rows.filter((r) => countTrendInspiredIn([r]) === 0);
    return [...trendRows, ...otherRows];
  };

  if (trendRequiredCount > 0 && countTrendInspiredIn(merged) < trendRequiredCount) {
    merged = pickUniqueTopicItemsInOrder(
      prioritizeTrendInspiredRows(firstRows),
      recentDedup,
      TARGET_TOPIC_COUNT
    );
  }

  let fillAttempts = 0;
  while (
    (merged.length < TARGET_TOPIC_COUNT ||
      (trendRequiredCount > 0 && countTrendInspiredIn(merged) < trendRequiredCount)) &&
    fillAttempts < 3
  ) {
    fillAttempts += 1;
    const need = TARGET_TOPIC_COUNT - merged.length;
    const avoidTexts = [...recentDedup, ...merged.map((t) => t.text)];
    const remainingExplorationNeeded = Math.max(
      0,
      explorationCount - countExplorationIn(merged)
    );
    const remainingTrendNeeded = Math.max(
      0,
      trendRequiredCount - countTrendInspiredIn(merged)
    );

    const topUpPrompt = buildTopUpTopicsPrompt({
      needCount: Math.max(need, remainingTrendNeeded),
      languageBlock,
      categoryLine,
      categoryRules,
      autoRules,
      allowedInterestTagList,
      avoidTexts,
      currentInterests,
      otherInterests,
      overlap,
      focus,
      explorationRequiredMin: remainingExplorationNeeded,
      explorationCategoryList,
      adaptivePrefsBlock: adaptiveBlock,
      publicTrendBlock,
      trendRequiredMin: remainingTrendNeeded,
    });

    const fillNeed = Math.max(need, remainingTrendNeeded);
    const { rows: extraRows } = await fetchTopicLlmRows(
      topUpPrompt,
      normalizedCategory,
      fillNeed + 8
    );
    const additions = pickUniqueTopicItemsInOrder(extraRows, avoidTexts, fillNeed);
    merged = [...merged, ...additions].slice(0, TARGET_TOPIC_COUNT);
  }

  if (merged.length !== TARGET_TOPIC_COUNT) {
    throw new Error(
      `Could not produce ${TARGET_TOPIC_COUNT} unique topics after fill attempts (got ${merged.length})`
    );
  }

  return { topics: merged, modelUsed: usedModel };
}

