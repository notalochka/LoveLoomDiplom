import { GoogleGenerativeAI } from "@google/generative-ai";

const DEFAULT_MODEL_FALLBACK = Object.freeze([
  "gemini-3.1-flash-lite",
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-3-flash-preview",
  "gemini-3.5-flash",
  "gemini-2.5-pro",
  "gemini-2.0-flash-lite",
]);

const UNSUPPORTED_LEGACY_MODELS = new Set([
  "gemini-1.5-flash",
  "gemini-1.5-flash-latest",
  "gemini-1.5-pro",
  "gemini-pro",
]);

export function createGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set");
  }
  return new GoogleGenerativeAI(apiKey);
}

export function getGeminiModelCandidates() {
  const preferred =
    (process.env.GEMINI_MODEL && process.env.GEMINI_MODEL.trim()) || "";
  const safePreferred = UNSUPPORTED_LEGACY_MODELS.has(preferred)
    ? ""
    : preferred;
  if (safePreferred) {
    const others = DEFAULT_MODEL_FALLBACK.filter((m) => m !== safePreferred);
    return [safePreferred, ...others];
  }
  return DEFAULT_MODEL_FALLBACK;
}

export function getGeminiModel(genAI, modelName) {
  return genAI.getGenerativeModel({ model: modelName });
}