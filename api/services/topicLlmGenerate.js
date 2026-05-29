import {
  createGeminiClient,
  getGeminiModel,
  getGeminiModelCandidates,
} from "./geminiClient.js";
import { hasGroqApiKey, runGroqGenerate } from "./groqClient.js";

export function hasGeminiApiKey() {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

function shouldLogGeminiTokenUsage() {
  return process.env.TOPIC_LLM_LOG_TOKENS === "1";
}

function logGeminiTokenUsage({ modelName, attempt, prompt, usageMetadata }) {
  if (!shouldLogGeminiTokenUsage()) return;

  const promptTokens = Number(usageMetadata?.promptTokenCount ?? 0);
  const outputTokens = Number(usageMetadata?.candidatesTokenCount ?? 0);
  const totalTokens = Number(usageMetadata?.totalTokenCount ?? 0);
  const promptChars = typeof prompt === "string" ? prompt.length : 0;

  console.info(
    `[topicLlm][gemini] model=${modelName} attempt=${attempt + 1} promptTokens=${promptTokens} outputTokens=${outputTokens} totalTokens=${totalTokens} promptChars=${promptChars}`
  );
}

export function getTopicLlmPrimary() {
  const v = (process.env.TOPIC_LLM_PRIMARY || "gemini").trim().toLowerCase();
  return v === "groq" ? "groq" : "gemini";
}

function isGroqOnlyMode() {
  return (
    getTopicLlmPrimary() === "groq" &&
    process.env.TOPIC_LLM_GROQ_ONLY === "1"
  );
}

function isLlmFallbackEligible(err) {
  if (isGroqOnlyMode()) return false;

  const status = err?.status ?? err?.response?.status;
  if (
    status === 429 ||
    status === 503 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    status === 404
  ) {
    return true;
  }
  const msg = String(err?.message || "").toLowerCase();
  return (
    msg.includes("quota") ||
    msg.includes("rate limit") ||
    msg.includes("not found") ||
    msg.includes("high demand")
  );
}

async function runGeminiGenerate(genAI, candidates, prompt) {
  let lastError = null;
  let text = "";
  let usedModel = "";

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const isRetryable = (err) => {
    const status = err?.status ?? err?.response?.status;
    return status === 429 || status === 503 || status === 500 || status === 502 || status === 504;
  };
  const isModelNotFound = (err) => {
    const status = err?.status ?? err?.response?.status;
    const message = String(err?.message || "").toLowerCase();
    return status === 404 || message.includes("not found") || message.includes("is not found");
  };

  for (const modelName of candidates) {
    const model = getGeminiModel(genAI, modelName);
    const maxAttempts = 2;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      try {
        const result = await model.generateContent(prompt);
        const response = result?.response;
        logGeminiTokenUsage({
          modelName,
          attempt,
          prompt,
          usageMetadata: response?.usageMetadata,
        });
        text = response?.text?.() ?? "";
        usedModel = `gemini:${modelName}`;
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        if (isModelNotFound(err)) break;
        if (isRetryable(err) && attempt < maxAttempts - 1) {
          const base = 700 * Math.pow(2, attempt);
          const jitter = Math.floor(Math.random() * 250);
          await sleep(base + jitter);
          continue;
        }
        break;
      }
    }

    if (!lastError) break;
  }

  if (lastError) throw lastError;
  return { text, usedModel };
}

async function tryGemini(prompt) {
  const genAI = createGeminiClient();
  const candidates = getGeminiModelCandidates();
  return runGeminiGenerate(genAI, candidates, prompt);
}

async function tryGroq(prompt) {
  return runGroqGenerate(prompt);
}


export async function runTopicLlmGenerate(prompt) {
  const primary = getTopicLlmPrimary();
  const order =
    primary === "groq"
      ? [
          { name: "groq", run: tryGroq, hasKey: hasGroqApiKey },
          { name: "gemini", run: tryGemini, hasKey: hasGeminiApiKey },
        ]
      : [
          { name: "gemini", run: tryGemini, hasKey: hasGeminiApiKey },
          { name: "groq", run: tryGroq, hasKey: hasGroqApiKey },
        ];

  let lastError = null;

  for (let i = 0; i < order.length; i += 1) {
    const provider = order[i];
    if (!provider.hasKey()) continue;

    try {
      return await provider.run(prompt);
    } catch (err) {
      lastError = err;
      const hasNext = order.slice(i + 1).some((p) => p.hasKey());
      if (!hasNext || !isLlmFallbackEligible(err)) {
        throw err;
      }
      console.warn(
        `[topicLlm] ${provider.name} failed, trying ${order[i + 1].name}:`,
        err?.message || err
      );
    }
  }

  if (lastError) throw lastError;
  throw new Error("No LLM configured: set GEMINI_API_KEY and/or GROQ_API_KEY");
}
