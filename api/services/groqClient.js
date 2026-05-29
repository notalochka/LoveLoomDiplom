const GROQ_CHAT_URL = "https://api.groq.com/openai/v1/chat/completions";

const DEFAULT_GROQ_MODEL = "llama-3.1-8b-instant";

export function hasGroqApiKey() {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

export function getGroqModel() {
  const fromEnv = process.env.GROQ_MODEL?.trim();
  return fromEnv || DEFAULT_GROQ_MODEL;
}

function groqError(message, status) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function retryDelayMsFromMessage(message) {
  const msg = String(message || "");
  const m = msg.match(/try again in\s+([\d.]+)\s*s/i);
  const fromHeader = m ? Math.ceil(parseFloat(m[1]) * 1000) + 500 : 2500;
  if (/tokens per minute|tpm/i.test(msg)) {
    return Math.max(fromHeader, 18000);
  }
  return fromHeader;
}

/**
 * OpenAI-compatible chat completion (Groq inference API).
 * @returns {{ text: string, usedModel: string }}
 */
export async function runGroqGenerate(prompt) {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    throw groqError("GROQ_API_KEY is not set", 500);
  }

  const model = getGroqModel();
  const maxAttempts = 4;
  let lastError = null;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      const res = await fetch(GROQ_CHAT_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content:
                "You reply with a single raw JSON array only. No markdown code fences, no explanation before or after.",
            },
            { role: "user", content: prompt },
          ],
          temperature: 0.7,
          max_tokens: 1536,
        }),
      });

      if (!res.ok) {
        const body = await res.text().catch(() => "");
        const err = groqError(
          `Groq API ${res.status}: ${body.slice(0, 280) || res.statusText}`,
          res.status
        );
        if (res.status === 429 && attempt < maxAttempts - 1) {
          const waitMs = retryDelayMsFromMessage(body);
          console.warn(`[groq] 429 rate limit, waiting ${Math.round(waitMs / 1000)}s before retry`);
          await new Promise((r) => setTimeout(r, waitMs));
          continue;
        }
        throw err;
      }

      const data = await res.json();
      const text = data?.choices?.[0]?.message?.content ?? "";
      if (!String(text).trim()) {
        throw groqError("Groq returned empty content", 502);
      }

      return { text, usedModel: `groq:${model}` };
    } catch (err) {
      lastError = err;
      const status = err?.status;
      const retryable =
        status === 429 || status === 503 || status === 500 || status === 502 || status === 504;
      if (retryable && attempt < maxAttempts - 1) {
        const waitMs =
          status === 429
            ? retryDelayMsFromMessage(err.message)
            : 800 * (attempt + 1);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      break;
    }
  }

  throw lastError;
}
