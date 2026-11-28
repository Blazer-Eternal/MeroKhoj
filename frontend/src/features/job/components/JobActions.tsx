'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/context/auth-context';
import { apiGet, apiPost, apiDelete, ApiRequestError } from '@/services/api-client';
import { endpoints } from '@/services/api-endpoints';
import { Button, Modal, Input, Select, Textarea } from '@/components/ui';
import { QuestionType } from '@/enums';

/** Save/unsave a job (jobseeker only — backend enforces the role).
 *  `variant="icon"` renders a compact heart for job cards; the default block
 *  button is used on the job detail sidebar. */
export function SaveJobButton({
  jobId,
  initialSaved = false,
  variant = 'block',
}: {
  jobId: string;
  initialSaved?: boolean;
  variant?: 'block' | 'icon';
}) {
  const { isAuthenticated, area } = useAuth();
  const router = useRouter();
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const toggle = async () => {
    if (!isAuthenticated) {
      router.push(`/login?next=/jobs/${jobId}`);
      return;
    }
    setBusy(true);
    setMsg('');
    try {
      if (saved) {
        await apiDelete(endpoints.savedJobs.toggle(jobId));
        setSaved(false);
      } else {
        await apiPost(endpoints.savedJobs.list, { job_id: jobId });
        setSaved(true);
      }
    } catch (err) {
      setMsg(err instanceof ApiRequestError ? err.message : 'Could not update saved job.');
      if (err instanceof ApiRequestError && err.status === 403) {
        // Non-jobseeker (e.g. employer) — hide the button silently next render.
        setSaved(initialSaved);
      }
    } finally {
      setBusy(false);
    }
  };

  if (variant === 'icon') {
    return (
      <button
        type="button"
        aria-label={saved ? 'Remove saved job' : 'Save job'}
        aria-pressed={saved}
        disabled={busy}
        title={msg || (saved ? 'Saved' : 'Save job')}
        onClick={() => void toggle()}
        className={`grid h-9 w-9 shrink-0 place-items-center rounded-full border transition-colors disabled:opacity-60 ${
          saved
            ? 'border-amber-200 bg-amber-50 text-amber-500'
            : 'border-slate-200 bg-white text-slate-400 hover:border-brand-300 hover:bg-brand-50 hover:text-brand-600'
        }`}
      >
        <svg
          viewBox="0 0 24 24"
          fill={saved ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth={1.8}
          aria-hidden
          className="h-[18px] w-[18px]"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 20.3l-1.35-1.24C5.6 14.5 2.75 11.93 2.75 8.7 2.75 6.05 4.83 4 7.45 4c1.5 0 2.94.69 3.9 1.79A5.02 5.02 0 0 1 15.3 4c2.62 0 4.7 2.05 4.7 4.7 0 3.23-2.85 5.8-7.9 10.37L12 20.3z"
          />
        </svg>
      </button>
    );
  }

  return (
    <div>
      <Button variant="secondary" className="w-full" loading={busy} onClick={() => void toggle()}>
        {saved ? '★ Saved' : '☆ Save job'}
      </Button>
      {msg && <p className="field-error">{msg}</p>}
      {area && area !== 'jobseeker' && !msg && (
        <p className="mt-1 text-xs text-slate-400">Saving jobs is a jobseeker feature.</p>
      )}
    </div>
  );
}

/** Share a job: Web Share where the platform has it, clipboard otherwise. */
export function ShareJobButton({ title, path }: { title: string; path: string }) {
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(false);

  const share = async () => {
    const url = new URL(path, window.location.origin).href;

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title, url });
        return;
      } catch (err) {
        // A dismissed share sheet is not a failure — leave silently.
        if (err instanceof DOMException && err.name === 'AbortError') return;
        // Anything else (unsupported, blocked) falls through to the clipboard.
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setFailed(false);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setFailed(true);
    }
  };

  return (
    <div>
      <button type="button" className="btn-secondary w-full" onClick={() => void share()}>
        {copied ? 'Link copied' : 'Share job'}
      </button>
      {failed && (
        <p className="field-error">Could not copy the link — copy it from the address bar.</p>
      )}
    </div>
  );
}

/** A screening question on the apply form (options embedded for choice types). */
interface ApplyQuestion {
  id: string;
  question_text: string;
  question_type: QuestionType;
  is_required: boolean;
  position: number;
  options: Array<{ id: string; option_text: string }>;
}

/** Raw form state: string per question, string[] for multi-choice. */
type AnswerState = Record<string, string | string[]>;

/**
 * Apply to a job (jobseeker only).
 *
 * Two-step flow: fetch the job's screening questions first. No questions →
 * apply immediately (legacy path). Questions present → an answer modal, then
 * POST the application and POST the answers against its id (upserted
 * server-side). Required questions are checked before anything is sent.
 */
export function ApplyToJobButton({ jobId, disabled = false }: { jobId: string; disabled?: boolean }) {
  const { isAuthenticated } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const [questions, setQuestions] = useState<ApplyQuestion[]>([]);
  const [answers, setAnswers] = useState<AnswerState>({});
  const [modalOpen, setModalOpen] = useState(false);
  const [formError, setFormError] = useState('');

  const setAnswer = (questionId: string, value: string | string[]) => {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    setFormError('');
  };

  /** POST the application, then the answers (when any were given). */
  const submitApplication = async (payload: Array<{ question_id: string; value: string | number | boolean | string[] }>) => {
    setBusy(true);
    setError('');
    setFormError('');
    try {
      const created = await apiPost<{ application: { id: string } }>(
        endpoints.jobs.apply(jobId),
        {},
      );
      if (payload.length > 0) {
        await apiPost(endpoints.applications.answers(created.application.id), {
          answers: payload,
        });
      }
      setModalOpen(false);
      setDone(true);
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : 'Could not apply.';
      // Errors inside the modal stay there; a direct-apply failure shows below.
      if (modalOpen) setFormError(message);
      else setError(message);
    } finally {
      setBusy(false);
    }
  };

  /** Validate the answer form into the API payload. Returns payload or error. */
  const buildPayload = ():
    | { payload: Array<{ question_id: string; value: string | number | boolean | string[] }> }
    | { error: string } => {
    const payload: Array<{
      question_id: string;
      value: string | number | boolean | string[];
    }> = [];

    for (const question of questions) {
      const raw = answers[question.id];
      const isEmpty =
        raw === undefined ||
        (typeof raw === 'string' ? raw.trim() === '' : raw.length === 0);

      if (isEmpty) {
        if (question.is_required) {
          return { error: `Answer the required question: ${question.question_text}` };
        }
        continue; // optional and skipped
      }

      switch (question.question_type) {
        case QuestionType.TEXT:
          payload.push({ question_id: question.id, value: (raw as string).trim() });
          break;
        case QuestionType.NUMBER: {
          const value = Number(raw);
          if (!Number.isFinite(value)) {
            return { error: `"${question.question_text}" needs a number.` };
          }
          payload.push({ question_id: question.id, value });
          break;
        }
        case QuestionType.BOOLEAN:
          payload.push({ question_id: question.id, value: raw === 'true' });
          break;
        case QuestionType.DATE:
          payload.push({ question_id: question.id, value: raw as string });
          break;
        case QuestionType.SINGLE_CHOICE:
          payload.push({ question_id: question.id, value: raw as string });
          break;
        case QuestionType.MULTI_CHOICE:
          payload.push({ question_id: question.id, value: raw as string[] });
          break;
      }
    }
    return { payload };
  };

  const apply = async () => {
    if (!isAuthenticated) {
      router.push(`/login?next=/jobs/${jobId}`);
      return;
    }
    setError('');
    setBusy(true);

    // Load the screening form first; no questions → apply straight away.
    let list: ApplyQuestion[] = [];
    try {
      const res = await apiGet<{ questions: ApplyQuestion[] }>(endpoints.jobs.questions(jobId));
      list = res.questions ?? [];
    } catch (err) {
      setError(
        err instanceof ApiRequestError
          ? err.message
          : 'Could not load the screening questions. Try again.',
      );
      setBusy(false);
      return;
    }

    if (list.length === 0) {
      await submitApplication([]);
      return;
    }

    setQuestions([...list].sort((a, b) => a.position - b.position));
    setAnswers({});
    setFormError('');
    setBusy(false);
    setModalOpen(true);
  };

  const submitAnswers = (e: React.FormEvent) => {
    e.preventDefault();
    const checked = buildPayload();
    if ('error' in checked) {
      setFormError(checked.error);
      return;
    }
    void submitApplication(checked.payload);
  };

  if (done) {
    return (
      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
        Application submitted ✓{' '}
        <button
          type="button"
          className="font-semibold underline"
          onClick={() => router.push('/jobseeker/applications')}
        >
          Track it
        </button>
      </div>
    );
  }

  return (
    <div>
      <Button className="w-full" loading={busy} disabled={disabled} onClick={() => void apply()}>
        {disabled ? 'No longer accepting' : 'Apply now'}
      </Button>
      {error && <p className="field-error">{error}</p>}

      {/* Screening answers */}
      <Modal
        open={modalOpen}
        title="Screening questions"
        onClose={() => setModalOpen(false)}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={busy}>
              Cancel
            </Button>
            <Button type="submit" form="apply-answers-form" loading={busy}>
              Submit application
            </Button>
          </>
        }
      >
        <form
          id="apply-answers-form"
          onSubmit={submitAnswers}
          className="space-y-5"
          noValidate
        >
          <p className="text-sm text-slate-600">
            {questions.length} screening question{questions.length === 1 ? '' : 's'} from the
            employer. Required questions are marked.
          </p>

          {questions.map((question) => {
            const raw = answers[question.id];
            const value = typeof raw === 'string' ? raw : '';
            const selected = Array.isArray(raw) ? raw : [];
            return (
              <fieldset key={question.id} className="space-y-2">
                <legend className="text-sm font-semibold text-slate-800">
                  {question.question_text}
                  {question.is_required ? (
                    <span className="ml-1 text-red-500">*</span>
                  ) : (
                    <span className="ml-1 text-xs font-normal text-slate-400">optional</span>
                  )}
                </legend>

                {question.question_type === QuestionType.TEXT && (
                  <Textarea
                    rows={3}
                    maxLength={10000}
                    value={value}
                    onChange={(e) => setAnswer(question.id, e.target.value)}
                    placeholder="Your answer"
                  />
                )}
                {question.question_type === QuestionType.NUMBER && (
                  <Input
                    type="number"
                    value={value}
                    onChange={(e) => setAnswer(question.id, e.target.value)}
                    placeholder="e.g. 3"
                  />
                )}
                {question.question_type === QuestionType.DATE && (
                  <Input
                    type="date"
                    value={value}
                    onChange={(e) => setAnswer(question.id, e.target.value)}
                  />
                )}
                {question.question_type === QuestionType.BOOLEAN && (
                  <Select value={value} onChange={(e) => setAnswer(question.id, e.target.value)}>
                    <option value="">Select…</option>
                    <option value="true">Yes</option>
                    <option value="false">No</option>
                  </Select>
                )}
                {question.question_type === QuestionType.SINGLE_CHOICE && (
                  <div className="space-y-1.5">
                    {question.options.map((option) => (
                      <label
                        key={option.id}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                      >
                        <input
                          type="radio"
                          name={question.id}
                          checked={value === option.id}
                          onChange={() => setAnswer(question.id, option.id)}
                          className="h-4 w-4 border-slate-300 text-brand-600 focus:ring-brand-500"
                        />
                        {option.option_text}
                      </label>
                    ))}
                  </div>
                )}
                {question.question_type === QuestionType.MULTI_CHOICE && (
                  <div className="space-y-1.5">
                    {question.options.map((option) => {
                      const checked = selected.includes(option.id);
                      return (
                        <label
                          key={option.id}
                          className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setAnswer(
                                question.id,
                                checked
                                  ? selected.filter((id) => id !== option.id)
                                  : [...selected, option.id],
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                          />
                          {option.option_text}
                        </label>
                      );
                    })}
                  </div>
                )}
              </fieldset>
            );
          })}

          {formError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {formError}
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}

