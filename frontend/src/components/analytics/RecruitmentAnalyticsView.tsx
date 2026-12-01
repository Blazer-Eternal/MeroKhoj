'use client';

import { StatusBadge, Badge } from '@/components/ui';
import { formatDate } from '@/utils/format';

/**
 * Shared recruitment analytics view — the payload of GET /analytics/recruitment
 * (company scope) and GET /analytics/platform (board scope) are the same shape,
 * so one renderer serves both dashboards.
 *
 * Every number derives from the append-only status history, so the funnel
 * counts candidates who REACHED a stage, not just where they sit today. Rates
 * are ratios in the 0-1 range and are shown as percentages.
 */

export interface FunnelStage {
  status: string;
  count: number;
  rate_from_previous: number;
  rate_of_total: number;
}

export interface RecruitmentAnalytics {
  scope: 'company' | 'platform';
  company_id: string | null;
  volume: { applications: number; jobs: number; active_jobs: number; hires: number };
  funnel: FunnelStage[];
  conversion: {
    apply_to_review: number;
    review_to_shortlist: number;
    shortlist_to_interview: number;
    interview_to_hire: number;
    overall_hire_rate: number;
  };
  time_to_hire: { count: number; avg_days: number | null; min_days: number | null; max_days: number | null };
  sources: Array<{ source: string; count: number; share: number }>;
  jobs: Array<{
    id: string;
    title: string;
    status: string;
    published_at: string | null;
    applications: number;
    shortlisted: number;
    interviewed: number;
    hired: number;
    hire_rate: number;
  }>;
}

/** 0-1 ratio → "42%". */
const pct = (ratio: number): string => `${Math.round(ratio * 100)}%`;

function StatCard({ label, value, hint, index }: { label: string; value: string | number; hint: string; index: number }) {
  return (
    <div
      className="card lift mk-rise"
      style={{ '--mk-delay': `${index * 70}ms` } as React.CSSProperties}
    >
      <p className="text-2xl font-extrabold text-slate-900">{value}</p>
      <p className="mt-0.5 text-sm font-medium text-slate-600">{label}</p>
      <p className="mt-0.5 text-xs text-slate-400">{hint}</p>
    </div>
  );
}

/** One funnel row: stage badge, bar sized against the previous stage. */
function FunnelRow({ stage, index }: { stage: FunnelStage; index: number }) {
  const width = Math.max(stage.rate_of_total * 100, stage.count > 0 ? 4 : 0);
  return (
    <div
      className="mk-rise flex items-center gap-3"
      style={{ '--mk-delay': `${index * 60}ms` } as React.CSSProperties}
    >
      <div className="w-32 shrink-0">
        <StatusBadge kind="application" value={stage.status} />
      </div>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div
          className="mk-bar h-2.5 rounded-full bg-brand-500"
          style={{ width: `${width}%`, '--mk-delay': `${index * 60}ms` } as React.CSSProperties}
        />
      </div>
      <span className="w-28 shrink-0 text-right text-sm">
        <span className="font-semibold text-slate-800">{stage.count}</span>
        <span className="ml-1.5 text-slate-400">{pct(stage.rate_of_total)}</span>
      </span>
    </div>
  );
}

/** Source mix as a stacked strip plus a legend. */
function SourceStrip({ sources }: { sources: RecruitmentAnalytics['sources'] }) {
  const tones = ['bg-brand-500', 'bg-navy-900', 'bg-teal-500', 'bg-amber-500', 'bg-rose-500', 'bg-slate-400'];
  if (sources.length === 0) {
    return <p className="text-sm text-slate-500">No applications have arrived yet.</p>;
  }
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-slate-100">
        {sources.map((row, index) => (
          <div
            key={row.source}
            className={`${tones[index % tones.length]} h-3`}
            style={{ width: `${Math.max(row.share * 100, 1)}%` }}
            title={`${row.source}: ${row.count} (${pct(row.share)})`}
          />
        ))}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
        {sources.map((row, index) => (
          <li key={row.source} className="flex items-center gap-1.5 text-xs text-slate-600">
            <span className={`h-2.5 w-2.5 rounded-sm ${tones[index % tones.length]}`} aria-hidden />
            <span className="capitalize">{row.source.replace(/_/g, ' ')}</span>
            <span className="font-semibold text-slate-800">{row.count}</span>
            <span className="text-slate-400">{pct(row.share)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RecruitmentAnalyticsView({
  analytics,
  onJobClick,
}: {
  analytics: RecruitmentAnalytics;
  /** Optional per-posting drill-down (employer only; admins get the table as-is). */
  onJobClick?: (jobId: string) => void;
}) {
  const { volume, funnel, conversion, time_to_hire, sources, jobs } = analytics;
  const peak = Math.max(1, ...funnel.map((stage) => stage.count));

  const conversionRows: Array<{ label: string; value: number }> = [
    { label: 'Applied → under review', value: conversion.apply_to_review },
    { label: 'Review → shortlist', value: conversion.review_to_shortlist },
    { label: 'Shortlist → interview', value: conversion.shortlist_to_interview },
    { label: 'Interview → hire', value: conversion.interview_to_hire },
    { label: 'Overall hire rate', value: conversion.overall_hire_rate },
  ];

  return (
    <div className="space-y-6">
      {/* Volume */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Applications" value={volume.applications} hint="Ever received" index={0} />
        <StatCard label="Postings" value={volume.jobs} hint={`${volume.active_jobs} live now`} index={1} />
        <StatCard label="Hires" value={volume.hires} hint="Reached HIRED" index={2} />
        <StatCard
          label="Time to hire"
          value={time_to_hire.avg_days === null ? '—' : `${time_to_hire.avg_days}d`}
          hint={
            time_to_hire.count === 0
              ? 'No completed hires yet'
              : `Range ${time_to_hire.min_days}–${time_to_hire.max_days} days · ${time_to_hire.count} hire${time_to_hire.count === 1 ? '' : 's'}`
          }
          index={3}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* Funnel */}
        <section className="card">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-semibold text-slate-900">Hiring funnel</h2>
            <span className="text-xs text-slate-400">reached each stage</span>
          </div>
          {volume.applications === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No applications yet — the funnel fills as candidates arrive.
            </p>
          ) : (
            <>
              <div className="mt-5 space-y-3">
                {funnel.map((stage, index) => (
                  <FunnelRow key={stage.status} stage={stage} index={index} />
                ))}
              </div>
              <p className="mt-4 text-xs leading-relaxed text-slate-500">
                Bars are sized against the largest stage ({peak}); the percentage is the
                share of all applications that reached the stage. A candidate counts once
                they pass through, even if they later moved on or withdrew.
              </p>
            </>
          )}
        </section>

        {/* Conversion */}
        <section className="card">
          <h2 className="text-lg font-semibold text-slate-900">Conversion</h2>
          <dl className="mt-4 space-y-3">
            {conversionRows.map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3">
                <dt className="text-sm text-slate-600">{row.label}</dt>
                <dd className="text-sm font-semibold text-slate-900">{pct(row.value)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>

      {/* Sources */}
      <section className="card">
        <h2 className="text-lg font-semibold text-slate-900">Where applicants come from</h2>
        <div className="mt-4">
          <SourceStrip sources={sources} />
        </div>
      </section>

      {/* Per-job performance */}
      <section className="card">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900">Posting performance</h2>
          <span className="text-xs text-slate-400">{jobs.length} posting{jobs.length === 1 ? '' : 's'}</span>
        </div>
        {jobs.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No postings to compare yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-left text-xs font-semibold uppercase tracking-wide text-slate-400">
                  <th className="py-2 pr-4">Posting</th>
                  <th className="py-2 pr-4 text-right">Applied</th>
                  <th className="py-2 pr-4 text-right">Shortlisted</th>
                  <th className="py-2 pr-4 text-right">Interviewed</th>
                  <th className="py-2 pr-4 text-right">Hired</th>
                  <th className="py-2 text-right">Hire rate</th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => (
                  <tr key={job.id} className="border-b border-slate-100 last:border-0">
                    <td className="py-2.5 pr-4">
                      {onJobClick ? (
                        <button
                          type="button"
                          className="text-left font-medium text-brand-700 underline-offset-2 hover:underline"
                          onClick={() => onJobClick(job.id)}
                        >
                          {job.title}
                        </button>
                      ) : (
                        <span className="font-medium text-slate-800">{job.title}</span>
                      )}
                      <span className="ml-2 align-middle">
                        <StatusBadge kind="job" value={job.status} />
                      </span>
                      {job.published_at && (
                        <span className="ml-2 text-xs text-slate-400">
                          {formatDate(job.published_at)}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-4 text-right text-slate-700">{job.applications}</td>
                    <td className="py-2.5 pr-4 text-right text-slate-700">{job.shortlisted}</td>
                    <td className="py-2.5 pr-4 text-right text-slate-700">{job.interviewed}</td>
                    <td className="py-2.5 pr-4 text-right font-semibold text-slate-900">{job.hired}</td>
                    <td className="py-2.5 text-right">
                      <Badge tone={job.hire_rate >= 0.1 ? 'green' : 'slate'}>
                        {pct(job.hire_rate)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
