'use client';

/**
 * AI Interview Preparation — Phase 2 feature 6.
 *
 * Left column: generate a practice set for a role (3-10 questions) and pick
 * from past sessions. Right column: answer each question and get scored
 * feedback with a four-axis breakdown, strengths, improvements and one
 * insight. Sessions persist server-side, so history survives reloads.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { apiGet, apiPost } from '@/services/api-client';
import { endpoints } from '@/services/api-endpoints';
import { useApiList } from '@/hooks/use-api-list';
import { Button, Field, Input, Select, Textarea, Badge, Spinner, EmptyState } from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';
import {
  AiOffNotice,
  aiErrorMessage,
  isAiUnavailable,
} from '@/features/ai/components/AiOffNotice';
import type {
  AnswerFeedback,
  PracticeQuestion,
  PracticeSession,
} from '@/types';
import { formatDate } from '@/utils/format';

/** Four-axis score breakdown bar. */
function BreakdownRow({ label, value, index }: { label: string; value: number; index: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="w-28 shrink-0 text-xs font-semibold uppercase tracking-wide text-slate-400">
        {label}
      </span>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div
          className="mk-bar h-2 rounded-full bg-brand-500"
          style={{ width: `${value}%`, '--mk-delay': `${index * 80}ms` } as React.CSSProperties}
        />
      </div>
      <span className="w-8 text-right text-sm font-semibold text-slate-700">{value}</span>
    </div>
  );
}

/** Feedback card under a scored answer. */
function FeedbackCard({ feedback }: { feedback: AnswerFeedback }) {
  return (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
      <div className="flex items-center gap-4">
        <div
          className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-xl font-extrabold ${
            feedback.score >= 70
              ? 'bg-emerald-100 text-emerald-700'
              : feedback.score >= 40
                ? 'bg-amber-100 text-amber-700'
                : 'bg-red-100 text-red-700'
          }`}
        >
          {feedback.score}
        </div>
        <div className="space-y-1.5 flex-1">
          <BreakdownRow label="Relevance" value={feedback.breakdown.relevance} index={0} />
          <BreakdownRow label="Structure" value={feedback.breakdown.structure} index={1} />
          <BreakdownRow label="Specificity" value={feedback.breakdown.specificity} index={2} />
          <BreakdownRow label="Communication" value={feedback.breakdown.communication} index={3} />
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {feedback.strengths.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-emerald-600">
              What worked
            </p>
            <ul className="space-y-1">
              {feedback.strengths.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                  <span className="mt-0.5 text-emerald-500">✓</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}
        {feedback.improvements.length > 0 && (
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-wide text-amber-600">
              Improve
            </p>
            <ul className="space-y-1">
              {feedback.improvements.map((item, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                  <span className="mt-0.5 text-amber-500">•</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {feedback.insight && (
        <p className="mt-3 rounded-lg border border-brand-100 bg-brand-50 px-3 py-2 text-sm text-brand-800">
          <span className="font-semibold">Next step: </span>
          {feedback.insight}
        </p>
      )}
    </div>
  );
}

export default function InterviewPrepPage() {
  // ---- create form -------------------------------------------------------
  const [jobTitle, setJobTitle] = useState('');
  const [industry, setIndustry] = useState('');
  const [skills, setSkills] = useState('');
  const [questionCount, setQuestionCount] = useState('5');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [createAiOff, setCreateAiOff] = useState(false);

  // ---- sessions ----------------------------------------------------------
  const sessions = useApiList<PracticeSession>(endpoints.ai.interviewSessions);
  const [active, setActive] = useState<PracticeSession | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);

  // ---- answering ---------------------------------------------------------
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [answeringId, setAnsweringId] = useState('');
  const [answerError, setAnswerError] = useState('');
  const [answerAiOff, setAnswerAiOff] = useState(false);

  // Open the newest session automatically once history arrives.
  useEffect(() => {
    if (!active && sessions.data.length > 0 && sessions.data[0].id) {
      void openSession(sessions.data[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessions.data]);

  const openSession = async (id: string) => {
    setLoadingSession(true);
    setAnswerError('');
    setAnswerAiOff(false);
    try {
      const data = await apiGet<{ session: PracticeSession }>(
        endpoints.ai.interviewSession(id),
      );
      setActive(data.session);
      setDrafts({});
    } catch (err) {
      setAnswerError(aiErrorMessage(err, 'Could not load the session.'));
    } finally {
      setLoadingSession(false);
    }
  };

  const onCreate = async (e: FormEvent) => {
    e.preventDefault();
    setCreateError('');
    setCreateAiOff(false);

    if (jobTitle.trim().length < 2) {
      setCreateError('Enter the job title you are practising for.');
      return;
    }

    setCreating(true);
    try {
      const data = await apiPost<{ session: PracticeSession }>(
        endpoints.ai.interviewSessions,
        {
          job_title: jobTitle.trim(),
          industry: industry.trim() || undefined,
          skills: skills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          question_count: Number(questionCount),
        },
      );
      setActive(data.session);
      setDrafts({});
      sessions.refetch();
    } catch (err) {
      setCreateAiOff(isAiUnavailable(err));
      setCreateError(aiErrorMessage(err, 'Could not generate questions.'));
    } finally {
      setCreating(false);
    }
  };

  const submitAnswer = async (question: PracticeQuestion) => {
    if (!active?.id || !question.id) return;
    const answer = (drafts[question.id] ?? '').trim();
    if (answer.length < 10) {
      setAnswerError('Write at least 10 characters before scoring.');
      return;
    }

    setAnsweringId(question.id);
    setAnswerError('');
    setAnswerAiOff(false);
    try {
      const data = await apiPost<{ feedback: AnswerFeedback }>(
        endpoints.ai.interviewAnswer(active.id, question.id),
        { answer },
      );
      setActive({
        ...active,
        questions: active.questions.map((q) =>
          q.id === question.id
            ? { ...q, answer, score: data.feedback.score, feedback: data.feedback }
            : q,
        ),
      });
      setDrafts((current) => {
        const next = { ...current };
        delete next[question.id!];
        return next;
      });
    } catch (err) {
      setAnswerAiOff(isAiUnavailable(err));
      setAnswerError(aiErrorMessage(err, 'Could not score the answer.'));
    } finally {
      setAnsweringId('');
    }
  };

  const answeredCount = active?.questions.filter((q) => q.score !== null && q.score !== undefined)
    .length ?? 0;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900">Interview Prep</h1>
        <p className="mt-1 text-sm text-slate-500">
          Generate practice questions for a role, answer them, and get scored feedback on
          every response.
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
        {/* -------- left: create + history -------- */}
        <div className="space-y-6">
          <form onSubmit={onCreate} className="card space-y-4">
            <div>
              <h2 className="font-semibold text-slate-900">New practice set</h2>
              <p className="mt-1 text-sm text-slate-500">
                Questions are tailored to the role, industry and skills you enter.
              </p>
            </div>

            <Field label="Job title" required htmlFor="prep-title">
              <Input
                id="prep-title"
                placeholder="e.g. Frontend Developer"
                value={jobTitle}
                onChange={(e) => setJobTitle(e.target.value)}
              />
            </Field>
            <Field label="Industry (optional)" htmlFor="prep-industry">
              <Input
                id="prep-industry"
                placeholder="e.g. Software"
                value={industry}
                onChange={(e) => setIndustry(e.target.value)}
              />
            </Field>
            <Field
              label="Key skills (optional)"
              htmlFor="prep-skills"
              hint="Comma separated, e.g. React, TypeScript"
            >
              <Input
                id="prep-skills"
                placeholder="React, TypeScript"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
              />
            </Field>
            <Field label="Questions" htmlFor="prep-count">
              <Select
                id="prep-count"
                value={questionCount}
                onChange={(e) => setQuestionCount(e.target.value)}
              >
                {['3', '4', '5', '6', '7', '8', '9', '10'].map((n) => (
                  <option key={n} value={n}>
                    {n} questions
                  </option>
                ))}
              </Select>
            </Field>

            {createAiOff && <AiOffNotice />}
            {createError && !createAiOff && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {createError}
              </div>
            )}

            <Button type="submit" loading={creating} className="w-full">
              {creating ? 'Generating questions…' : 'Generate questions'}
            </Button>
          </form>

          <section className="card">
            <h2 className="mb-3 font-semibold text-slate-900">Past sessions</h2>
            {sessions.loading ? (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Spinner /> Loading…
              </div>
            ) : sessions.error ? (
              <p className="text-sm text-red-600">{sessions.error}</p>
            ) : sessions.data.length === 0 ? (
              <p className="text-sm text-slate-500">No sessions yet.</p>
            ) : (
              <ul className="space-y-2">
                {sessions.data.map((session) => (
                  <li key={session.id}>
                    <button
                      type="button"
                      onClick={() => session.id && void openSession(session.id)}
                      className={`w-full rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        active?.id === session.id
                          ? 'border-brand-300 bg-brand-50'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <span className="block truncate text-sm font-semibold text-slate-800">
                        {session.job_title}
                      </span>
                      <span className="mt-0.5 block text-xs text-slate-400">
                        {session.question_count} questions
                        {session.created_at ? ` · ${formatDate(session.created_at)}` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        {/* -------- right: active session -------- */}
        <div>
          {loadingSession ? (
            <div className="card flex items-center gap-3 text-sm text-slate-500">
              <Spinner /> Loading session…
            </div>
          ) : !active ? (
            <EmptyState
              icon={<NavIcon name="mic" className="h-10 w-10" />}
              title="No practice set open"
              description="Generate a set on the left to start answering questions and see your scores."
            />
          ) : (
            <div className="space-y-4">
              <div className="card flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-semibold text-slate-900">{active.job_title}</h2>
                  <p className="mt-0.5 text-sm text-slate-500">
                    {active.industry ? `${active.industry} · ` : ''}
                    {answeredCount} of {active.questions.length} answered
                  </p>
                  {active.skills.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {active.skills.map((skill) => (
                        <Badge key={skill} tone="blue">
                          {skill}
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-2xl font-extrabold text-slate-900">
                    {answeredCount > 0
                      ? Math.round(
                          active.questions
                            .filter((q) => typeof q.score === 'number')
                            .reduce((sum, q) => sum + (q.score ?? 0), 0) / answeredCount,
                        )
                      : '–'}
                  </p>
                  <p className="text-xs text-slate-400">average score</p>
                </div>
              </div>

              {answerAiOff && <AiOffNotice />}
              {answerError && !answerAiOff && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {answerError}
                </div>
              )}

              <ul className="space-y-4">
                {active.questions.map((question, index) => {
                  const answered =
                    typeof question.score === 'number' && question.feedback !== null;
                  return (
                    <li
                      key={question.id ?? index}
                      className="card lift mk-rise"
                      style={
                        { '--mk-delay': `${Math.min(index, 8) * 60}ms` } as React.CSSProperties
                      }
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
                          {index + 1}
                        </span>
                        <Badge tone="slate">{question.category}</Badge>
                        {typeof question.score === 'number' && (
                          <Badge tone={question.score >= 70 ? 'green' : 'amber'}>
                            {question.score}/100
                          </Badge>
                        )}
                      </div>
                      <p className="mt-2 text-sm font-medium leading-relaxed text-slate-800">
                        {question.question}
                      </p>

                      {answered ? (
                        <>
                          <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                            {question.answer}
                          </p>
                          {question.feedback && <FeedbackCard feedback={question.feedback} />}
                        </>
                      ) : (
                        <div className="mt-3 space-y-3">
                          <Textarea
                            rows={4}
                            placeholder="Type your answer…"
                            aria-label={`Answer for question ${index + 1}`}
                            value={drafts[question.id ?? ''] ?? ''}
                            onChange={(e) =>
                              setDrafts((current) => ({
                                ...current,
                                [question.id ?? String(index)]: e.target.value,
                              }))
                            }
                          />
                          <div className="flex justify-end">
                            <Button
                              size="sm"
                              loading={answeringId === question.id}
                              onClick={() => void submitAnswer(question)}
                            >
                              Score my answer
                            </Button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
