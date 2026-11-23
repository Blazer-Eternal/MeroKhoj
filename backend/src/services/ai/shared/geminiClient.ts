import { env } from '../../../config';
import { aiProviderError, aiResponseError, requireAI } from './aiConfig';
import { parseJsonFromText } from './jsonFromText';

/**
 * Minimal Google Gemini client (Phase 2).
 *
 * Plain `fetch` against the Generative Language REST API
 * (`/models/{model}:generateContent` and `/models/{model}:batchEmbedContents`)
 * — no SDK dependency, so request shape, timeouts and error mapping stay
 * under our control. The API key travels as a `key` query parameter, which is
 * the documented auth for this API. Every failure surfaces as an AppError the
 * central handler renders as 502 with a safe message.
 */

interface IChatInput {
  system?: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
  /** Ask Gemini for a strict JSON body (used by chatJSON). */
  json?: boolean;
}

/** POST a JSON payload at the provider; returns the parsed body. */
const MAX_ATTEMPTS = 4;

/** Wait for the provider's own retry hint, else exponential backoff. */
const retryDelayMs = (attempt: number, message: string): number => {
  const match = /retry in ([\d.]+)s/i.exec(message);
  if (match) return Math.ceil(Number(match[1]) * 1000);
  return 2000 * 2 ** attempt;
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

const request = async (path: string, payload: unknown): Promise<unknown> => {
  const key = requireAI();

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), env.ai.timeoutMs);

    try {
      const response = await fetch(`${env.ai.baseUrl}${path}?key=${encodeURIComponent(key)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;

      if (!response.ok) {
        const error = body?.error as { message?: string } | undefined;
        const message = error?.message ?? '';

        // Free-tier Gemini throttles per minute — back off and retry rather
        // than surfacing a transient 429 as a 502.
        if (response.status === 429 && attempt < MAX_ATTEMPTS - 1) {
          await sleep(retryDelayMs(attempt, message));
          continue;
        }

        throw aiProviderError(
          `AI provider request failed (${response.status})${message ? `: ${message}` : ''}`,
          { status: response.status },
        );
      }
      return body;
    } catch (error) {
      if (error instanceof Error && error.name === 'AbortError') {
        throw aiProviderError(`AI provider timed out after ${env.ai.timeoutMs}ms`);
      }
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  /* istanbul ignore next — the loop either returns or throws. */
  throw aiProviderError('AI provider request failed (retries exhausted)');
};

/** One chat completion as plain text. */
export const chatText = async (input: IChatInput): Promise<string> => {
  const generationConfig: Record<string, unknown> = {
    temperature: input.temperature ?? 0.4,
    maxOutputTokens: input.maxTokens ?? env.ai.maxTokens,
  };
  // Full Flash models spend output tokens on thinking by default, which can
  // truncate our JSON; the budget keeps answers whole. Lite models don't
  // think and reject the field with a 400, so only send it when supported.
  if (!env.ai.chatModel.includes('lite')) {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }
  if (input.json) generationConfig.responseMimeType = 'application/json';

  const payload: Record<string, unknown> = {
    contents: [{ role: 'user', parts: [{ text: input.user }] }],
    generationConfig,
  };
  if (input.system) {
    payload.systemInstruction = { parts: [{ text: input.system }] };
  }

  const body = (await request(`/models/${env.ai.chatModel}:generateContent`, payload)) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  const parts = body.candidates?.[0]?.content?.parts ?? [];
  const content = parts.map((part) => part.text ?? '').join('');
  if (content.trim().length === 0) {
    throw aiResponseError('AI provider returned an empty completion');
  }
  return content.trim();
};

/** One chat completion parsed as JSON (prose/fences tolerated). */
export const chatJSON = async <T>(input: IChatInput): Promise<T> =>
  parseJsonFromText<T>(await chatText({ ...input, json: true }));

/** Embed a batch of texts (chunked to the provider's batch limit). */
export const embed = async (texts: string[]): Promise<number[][]> => {
  if (texts.length === 0) return [];

  const CHUNK_SIZE = 100; // batchEmbedContents accepts up to 100 requests.
  const vectors: number[][] = [];
  for (let index = 0; index < texts.length; index += CHUNK_SIZE) {
    const chunk = texts.slice(index, index + CHUNK_SIZE);
    const body = (await request(`/models/${env.ai.embeddingModel}:batchEmbedContents`, {
      requests: chunk.map((text) => ({
        model: `models/${env.ai.embeddingModel}`,
        content: { parts: [{ text }] },
        // Fixed output size keeps job and query vectors the same length so
        // cosine scoring stays valid across the whole table.
        outputDimensionality: env.ai.embeddingDimensions,
      })),
    })) as { embeddings?: Array<{ values?: number[] }> };

    const rows = body.embeddings ?? [];
    if (rows.length !== chunk.length || rows.some((row) => !Array.isArray(row.values))) {
      throw aiResponseError('AI provider returned an incomplete embeddings batch');
    }
    vectors.push(...rows.map((row) => row.values as number[]));
  }
  return vectors;
};

export const geminiClient = { chatText, chatJSON, embed };

export default geminiClient;
