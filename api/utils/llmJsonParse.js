export function stripLlmMarkdown(text) {
  let s = String(text || "").trim();
  const fenced = s.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) s = fenced[1].trim();
  else {
    s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");
  }
  return s.trim();
}

function tryParseJson(s) {
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
}

function arrayFromWrapper(obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) return obj;
  for (const key of ["topics", "items", "questions", "data", "results"]) {
    if (Array.isArray(obj[key])) return obj[key];
  }
  return null;
}

/**
 * Parse LLM text into a JSON array of topic objects (tolerates markdown / wrappers).
 * @returns {unknown[] | null}
 */
export function parseLlmJsonArray(text) {
  const stripped = stripLlmMarkdown(text);
  if (!stripped) return null;

  let parsed = tryParseJson(stripped);
  if (parsed !== undefined) {
    if (Array.isArray(parsed)) return parsed;
    const fromWrapper = arrayFromWrapper(parsed);
    if (Array.isArray(fromWrapper)) return fromWrapper;
  }

  const start = stripped.indexOf("[");
  const end = stripped.lastIndexOf("]");
  if (start !== -1 && end > start) {
    parsed = tryParseJson(stripped.slice(start, end + 1));
    if (Array.isArray(parsed)) return parsed;
  }

  const objStart = stripped.indexOf("{");
  const objEnd = stripped.lastIndexOf("}");
  if (objStart !== -1 && objEnd > objStart) {
    parsed = tryParseJson(stripped.slice(objStart, objEnd + 1));
    const fromWrapper = arrayFromWrapper(parsed);
    if (Array.isArray(fromWrapper)) return fromWrapper;
  }

  return null;
}
