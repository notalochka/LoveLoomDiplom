function collapseWhitespace(s) {
  return String(s || "")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeTopicDedupeKey(text) {
  return collapseWhitespace(text)
    .toLowerCase()
    .replace(/\?+$/, "")
    .trim();
}

export function topicTokenSet(text) {
  const base = normalizeTopicDedupeKey(text);
  const parts = base.split(/[^a-zа-яіїєґёъыь0-9_]+/i).filter((w) => w.length >= 2);
  return new Set(parts);
}

export function jaccardTokenSimilarity(a, b) {
  const A = topicTokenSet(a);
  const B = topicTokenSet(b);
  if (A.size === 0 && B.size === 0) return 1;
  let inter = 0;
  for (const x of A) {
    if (B.has(x)) inter += 1;
  }
  const union = A.size + B.size - inter;
  return union === 0 ? 0 : inter / union;
}

export const TOPIC_DEDUPE_JACCARD_THRESHOLD = 0.58;

/**
 * Greedy pass: keep items in order that are not exact- or near-duplicates of
 * anything already in `priorTexts` or previously accepted in this pass.
 *
 * @param {Array<{ text: string }>} items
 * @param {string[]} priorTexts
 * @param {number} targetCount
 * @param {{ jaccardThreshold?: number }} [opts]
 */
export function pickUniqueTopicItemsInOrder(
  items,
  priorTexts,
  targetCount,
  opts = {}
) {
  const jaccardThreshold =
    typeof opts.jaccardThreshold === "number"
      ? opts.jaccardThreshold
      : TOPIC_DEDUPE_JACCARD_THRESHOLD;

  const corpus = priorTexts
    .map((t) => String(t).trim())
    .filter(Boolean);

  const accepted = [];

  for (const item of items) {
    const text = typeof item.text === "string" ? item.text : "";
    if (!collapseWhitespace(text)) continue;
    const key = normalizeTopicDedupeKey(text);
    if (!key) continue;

    let clash = false;
    for (const t of corpus) {
      if (normalizeTopicDedupeKey(t) === key) {
        clash = true;
        break;
      }
      if (jaccardTokenSimilarity(text, t) >= jaccardThreshold) {
        clash = true;
        break;
      }
    }
    if (clash) continue;

    accepted.push(item);
    corpus.push(text);
    if (accepted.length >= targetCount) break;
  }

  return accepted;
}
