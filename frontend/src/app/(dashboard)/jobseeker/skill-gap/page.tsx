'use client';

/**
 * AI Skill Gap analysis — Phase 2 feature 5.
 *
 * Pick a published job, get the matched/missing report for your profile:
 * summary stats, one bar per skill (current level vs the job's target) and
 * a learning tip for every gap — radar/bar friendly, no chart library.
 * Works without an AI key (tips come from the static library).
 */
import { useState } from 'react';
import Link from 'next/link';
import { apiGet, ApiRequestError } from '@/services/api-client';
import { endpoints, withQuery } from '@/services/api-endpoints';
import { useApiList } from '@/hooks/use-api-list';
import { Button, Field, Select, Badge, Spinner, EmptyState } from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';
import { isAiUnavailable } from '@/features/ai/components/AiOffNotice';
import type { Job, SkillGapItem, SkillGapReport } from '@/types';

/** Compact stat tile used for the report summary row. */
function ReportStat({
  label,
  value,
  hint,
  index = 0,
}: {
  label: string;
  value: string | number;
  hint?: string;
  index?: number;
}) {
  return (
    <div
      className="card lift mk-rise"
      style={{ '--mk-delay': `${index * 60}ms` } as React.CSSProperties}
    >
      <p className="text-2xl font-extrabold text-slate-900">{value}</p>
      <p className="mt-0.5 text-sm text-slate-500">{label}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
    </div>
  );
}

/** One skill row: status badges, current-vs-target bar and the learning tip. */
function GapRow({ item, index }: { item: SkillGapItem; index: number }) {
  const matched = item.status === 'MATCHED';
  const critical = !matched && item.gap >= 30;
  return (
    <li
      className="card lift mk-rise"
      style={{ '--mk-delay': `${Math.min(index, 8) * 60}ms` } as React.CSSProperties}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-900">{item.skill}</span>
          <Badge tone={item.importance === 'REQUIRED' ? 'red' : 'slate'}>
            {item.importance.toLowerCase()}
          </Badge>
          <Badge tone={matched ? 'green' : 'amber'}>
            {matched ? 'matched' : 'missing'}
          </Badge>
          {critical && <Badge tone="red">critical gap</Badge>}
        </div>
        <span className="text-sm font-bold text-slate-700">
          {item.current_level}
          <span className="font-medium text-slate-400"> / {item.target_level}</span>
        </span>
      </div>

      <div className="relative mt-3 h-2.5 rounded-full bg-slate-100">
        <div
          className={`mk-bar h-2.5 rounded-full ${matched ? 'bg-emerald-500' : 'bg-amber-500'}`}
          style={
            {
              width: `${item.current_level}%`,
              '--mk-delay': `${Math.min(index, 8) * 60}ms`,
            } as React.CSSProperties
          }
        />
        <span
          className="absolute -top-1 h-4.5 w-0.5 bg-slate-500"
          style={{ left: `calc(${item.target_level}% - 1px)` }}
          aria-hidden
        />
      </div>
      <div className="mt-1 flex justify-between text-xs text-slate-400">
        <span>Current {item.current_level}</span>
        <span>Target {item.target_level} · gap {item.gap}</span>
      </div>

      <p className="mt-3 flex items-start gap-2 text-sm text-slate-600">
        <span className="mt-0.5 shrink-0 text-brand-500">
          <NavIcon name="bulb" className="h-4 w-4" />
        </span>
        {item.learning_tip}
      </p>
    </li>
  );
}

export default function SkillGapPage() {
  const jobs = useApiList<Job>(endpoints.jobs.search, {
    query: { perPage: 100, status: 'PUBLISHED' },
  });

  const [jobId, setJobId] = useState('');
  const [report, setReport] = useState<SkillGapReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [aiOff, setAiOff] = useState(false);

  const analyse = async () => {
    if (!jobId) {
      setError('Pick a job first.');
      return;
    }
    setError('');
    setAiOff(false);
    setLoading(true);
    try {
      const data = await apiGet<{ report: SkillGapReport }>(
        withQuery(endpoints.ai.skillGap, { job_id: jobId }),
      );
      setReport(data.report);
    } catch (err) {
      setReport(null);
      setAiOff(isAiUnavailable(err));
      setError(
        err instanceof ApiRequestError
          ? err.message
          : 'Could not analyse the skill gap.',
      );
    } finally {
      setLoading(false);
    }
  };

  const criticalCount = report?.critical_gaps.length ?? 0;
  const strengthCount = report?.strengths.length ?? 0;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900">Skill Gap Analysis</h1>
        <p className="mt-1 text-sm text-slate-500">
          Compare your profile against a job&apos;s required and preferred skills, with a
          learning tip for every gap.
        </p>
      </header>

      {/* Job picker */}
      <div className="card space-y-4">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Job" htmlFor="skill-gap-job" hint="Published jobs you can analyse">
            {jobs.loading ? (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-3.5 py-2.5 text-sm text-slate-500">
                <Spinner /> Loading jobs…
              </div>
            ) : (
              <Select
                id="skill-gap-job"
                value={jobId}
                onChange={(e) => setJobId(e.target.value)}
                disabled={jobs.data.length === 0}
              >
                <option value="">
                  {jobs.data.length === 0 ? 'No published jobs yet' : 'Choose a job…'}
                </option>
                {jobs.data.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title}
                    {job.location ? ` · ${job.location}` : ''}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Button onClick={() => void analyse()} loading={loading} disabled={!jobId}>
            Analyse gap
          </Button>
        </div>

        {jobs.error && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {jobs.error}
          </div>
        )}
        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
        {aiOff && (
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
            AI is not enabled on this server yet. The report still works with the built-in
            learning library.
          </div>
        )}
      </div>

      {/* Report */}
      {loading ? (
        <div className="card flex items-center gap-3 text-sm text-slate-500">
          <Spinner /> Computing your skill gap…
        </div>
      ) : !report ? (
        <EmptyState
          icon={<NavIcon name="target" className="h-10 w-10" />}
          title="No analysis yet"
          description="Choose a job above to see matched skills, missing skills and what to learn next."
        />
      ) : (
        <div className="space-y-6">
          {/* Summary */}
          <div>
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">{report.job_title}</h2>
              {typeof report.match_score === 'number' && (
                <Badge tone="blue">{report.match_score}% profile match</Badge>
              )}
              <Link
                href={`/jobs/${report.job_id}`}
                className="text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                View job →
              </Link>
            </div>

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <ReportStat
                label="Total gap"
                value={report.total_gap}
                hint="Sum of all skill gaps"
                index={0}
              />
              <ReportStat
                label="Average gap"
                value={report.average_gap}
                hint="Per skill, 0 to 100"
                index={1}
              />
              <ReportStat
                label="Critical gaps"
                value={criticalCount}
                hint="Missing with gap 30 or more"
                index={2}
              />
              <ReportStat
                label="Strengths"
                value={strengthCount}
                hint="Skills already at target"
                index={3}
              />
            </div>
          </div>

          {!report.ai_configured && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
              Learning tips come from the built-in library. Add an AI key to the backend for
              personalised advice.
            </div>
          )}

          {/* Skill bars */}
          <section>
            <h3 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-400">
              Skills ({report.items.length})
            </h3>
            {report.items.length === 0 ? (
              <div className="card px-6 py-8 text-center text-sm text-slate-500">
                This job lists no skills, so there is nothing to compare yet.
              </div>
            ) : (
              <ul className="space-y-4">
                {report.items.map((item, index) => (
                  <GapRow key={`${item.skill}-${index}`} item={item} index={index} />
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}

