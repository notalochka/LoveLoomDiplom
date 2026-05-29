
export const TOPIC_GENERATIONS_IN_PROMPT_WINDOW = 5;
export const TOPIC_GENERATIONS_IN_DEDUPE_WINDOW = 10;
  
export const TOPIC_HISTORY_PAGE_SIZE = 2;

export const TOPIC_HISTORY_MAX_PAGE_SIZE = 30;

export const TOPIC_HISTORY_MAX_VISIBLE_GENERATIONS = 10;

const DEFAULT_TOPIC_GENERATE_COOLDOWN_MS = 25_000;
const DEFAULT_TOPIC_GENERATE_PER_HOUR_LIMIT = 2;
const DEFAULT_TOPIC_GENERATE_PER_DAY_LIMIT = 5;

function readClampedInt(raw, fallback, min, max) {
  if (raw === undefined || raw === "") return fallback;
  const n = parseInt(String(raw).trim(), 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(Math.max(n, min), max);
}


export function getTopicGenerateCooldownMs() {
  return readClampedInt(
    process.env.TOPIC_GENERATE_COOLDOWN_MS,
    DEFAULT_TOPIC_GENERATE_COOLDOWN_MS,
    3000,
    600_000
  );
}

export function getTopicGeneratePerHourLimit() {
  return readClampedInt(
    process.env.TOPIC_GENERATE_PER_HOUR_LIMIT,
    DEFAULT_TOPIC_GENERATE_PER_HOUR_LIMIT,
    1,
    100
  );
}

export function getTopicGeneratePerDayLimit() {
  return readClampedInt(
    process.env.TOPIC_GENERATE_PER_DAY_LIMIT,
    DEFAULT_TOPIC_GENERATE_PER_DAY_LIMIT,
    1,
    1000
  );
}
