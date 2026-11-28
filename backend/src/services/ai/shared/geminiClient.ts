import { env } from '../../../config';
import { AppError } from '../../../utils';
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
 *
 * Free-tier capacity is spiky, so transient upstream failures (429/500/503)
 * are retried with backoff, and chat calls rotate through the comma-separated
 * `GEMINI_CHAT_MODEL` list — the first model that answers wins.
 */

interface IChatInput {
  system?: string;
  user: string;
  temperature?: number;
  maxTokens?: number;
  /** Ask Gemini for a strict JSON body (used by chatJSON). */
  json?: boolean;
}

/** Transient upstream statuses worth retrying (408 = our own timeout). */
const TRANSIENT_STATUSES = new Set([408, 429, 500, 503]);
const MAX_ATTEMPTS = 6;

/** The HTTP status a provider error carries, or null. */
const transientStatus = (error: unknown): number | null => {
  if (!(error instanceof AppError)) return null;
  const details = error.details as { status?: number } | undefined;
  const status = typeof details?.status === 'number' ? details.status : null;
  return status !== null && TRANSIENT_STATUSES.has(status) ? status : null;
};

const isTransient = (error: unknown): boolean => transientStatus(error) !== null;

/** Wait for the provider's own retry hint, else exponential backoff. */
const delayMs = (error: unknown, attempt: number): number => {
  const message = error instanceof Error ? error.message : '';
  const match = /retry in ([\d.]+)s/i.exec(message);
  if (match && transientStatus(error) === 429) {
    return Math.min(Math.ceil(Number(match[1]) * 1000), 30_000);
  }
  return Math.min(2000 * 2 ** attempt, 16_000);
};

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, ms);
  });

/** POST once; failures become AppError (AI_PROVIDER_ERROR) with the status. */
const postOnce = async (path: string, payload: unknown): Promise<unknown> => {
  const key = requireAI();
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
      throw aiProviderError(
        `AI provider request failed (${response.status})${error?.message ? `: ${error.message}` : ''}`,
        { status: response.status },
      );
    }
    return body;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') {
      // 408 marks our own timeout as transient so withTransientRetry re-runs it.
      throw aiProviderError(`AI provider timed out after ${env.ai.timeoutMs}ms`, { status: 408 });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
};

/**
 * Run `fn`, retrying transient provider failures with backoff.
 * `fn` receives the attempt index so callers can rotate models.
 */
const withTransientRetry = async <T>(fn: (attempt: number) => Promise<T>): Promise<T> => {
  let lastError: unknown;
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    if (attempt > 0) await sleep(delayMs(lastError, attempt - 1));
    try {
      return await fn(attempt);
    } catch (error) {
      lastError = error;
      if (!isTransient(error)) throw error;
    }
  }
  throw lastError;
};

/** Chat models in order: primary first, then any comma-separated fallbacks. */
const chatModels = (): string[] =>
  env.ai.chatModel
    .split(',')
    .map((model) => model.trim())
    .filter(Boolean);

/** One chat completion as plain text. */
export const chatText = async (input: IChatInput): Promise<string> => {
  const models = chatModels();

  return withTransientRetry(async (attempt) => {
    const model = models[attempt % models.length];
    const generationConfig: Record<string, unknown> = {
      temperature: input.temperature ?? 0.4,
      maxOutputTokens: input.maxTokens ?? env.ai.maxTokens,
    };
    // Full Flash models spend output tokens on thinking by default, which can
    // truncate our JSON; the budget keeps answers whole. Lite models don't
    // think and reject the field with a 400, so only send it when supported.
    if (!model.includes('lite')) {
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

    const body = (await postOnce(`/models/${model}:generateContent`, payload)) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };

    const parts = body.candidates?.[0]?.content?.parts ?? [];
    const content = parts.map((part) => part.text ?? '').join('');
    if (content.trim().length === 0) {
      throw aiResponseError('AI provider returned an empty completion');
    }
    return content.trim();
  });
};

/**
 * One chat completion parsed as JSON (prose/fences tolerated).
 *
 * A malformed completion (truncated mid-token, stray prose the extractor
 * cannot rescue) is worth another shot: each retry re-enters chatText, which
 * rotates to the next model in the list. Configuration and provider errors
 * surface immediately.
 */
export const chatJSON = async <T>(input: IChatInput): Promise<T> => {
  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) await sleep(1000 * attempt);
    try {
      return parseJsonFromText<T>(await chatText({ ...input, json: true }));
    } catch (error) {
      if (!(error instanceof AppError) || error.code !== 'AI_INVALID_RESPONSE') throw error;
      lastError = error;
    }
  }
  throw lastError;
};

/** Embed a batch of texts (chunked to the provider's batch limit). */
export const embed = async (texts: string[]): Promise<number[][]> => {
  if (texts.length === 0) return [];

  const CHUNK_SIZE = 100; // batchEmbedContents accepts up to 100 requests.
  const vectors: number[][] = [];
  for (let index = 0; index < texts.length; index += CHUNK_SIZE) {
    const chunk = texts.slice(index, index + CHUNK_SIZE);
    const body = await withTransientRetry(() =>
      postOnce(`/models/${env.ai.embeddingModel}:batchEmbedContents`, {
        requests: chunk.map((text) => ({
          model: `models/${env.ai.embeddingModel}`,
          content: { parts: [{ text }] },
          // Fixed output size keeps job and query vectors the same length so
          // cosine scoring stays valid across the whole table.
          outputDimensionality: env.ai.embeddingDimensions,
        })),
      }),
    );

    const rows = (body as { embeddings?: Array<{ values?: number[] }> }).embeddings ?? [];
    if (rows.length !== chunk.length || rows.some((row) => !Array.isArray(row.values))) {
      throw aiResponseError('AI provider returned an incomplete embeddings batch');
    }
    vectors.push(...rows.map((row) => row.values as number[]));
  }
  return vectors;
};

export const geminiClient = { chatText, chatJSON, embed };

export default geminiClient;
