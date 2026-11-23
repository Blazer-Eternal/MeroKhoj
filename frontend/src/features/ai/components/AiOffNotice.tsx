'use client';

/**
 * Shared helpers for the Phase 2 AI screens — one place for the
 * "AI is not configured" signal so every page degrades the same way
 * (backend answers 503 AI_NOT_CONFIGURED without an OPENAI_API_KEY).
 */
import { ApiRequestError } from '@/services/api-client';

/** True when the backend refused because no API key is configured. */
export const isAiUnavailable = (err: unknown): boolean =>
  err instanceof ApiRequestError && err.code === 'AI_NOT_CONFIGURED';

/** Error text for AI calls, with a friendly line for the 503 case. */
export const aiErrorMessage = (err: unknown, fallback: string): string => {
  if (err instanceof ApiRequestError) {
    if (err.code === 'AI_NOT_CONFIGURED') {
      return 'AI is not enabled on this server yet.';
    }
    return err.message;
  }
  return fallback;
};

/** Inline notice shown when a generative feature is unavailable. */
export function AiOffNotice({ className = '' }: { className?: string }) {
  return (
    <div
      className={`rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 ${className}`}
    >
      AI is not enabled on this server yet. Once an OpenAI API key is added to
      the backend, this feature starts working with no further setup.
    </div>
  );
}
