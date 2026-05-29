export const TOPIC_GENERATION_LANGUAGES = ["en", "uk"];

export const ALLOWED_TOPIC_GENERATION_LANGUAGES = new Set(TOPIC_GENERATION_LANGUAGES);

/**
 * @param {unknown} raw
 * @returns {"en" | "uk"}
 */
export function normalizeTopicGenerationLanguage(raw) {
  const s = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  return ALLOWED_TOPIC_GENERATION_LANGUAGES.has(s) ? s : "en";
}
