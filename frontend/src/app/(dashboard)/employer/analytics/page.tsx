'use client';

/**
 * Employer recruitment analytics — GET /analytics/recruitment?company_id=…
 * plus a per-posting drill-down on GET /analytics/jobs/:jobId.
 *
 * The funnel, conversion, source mix and posting table come from the shared
 * view (same payload shape as the admin platform page). Clicking a posting
 * title opens the single-job breakdown: volume split by outcome, that job's
 * funnel, its time-to-hire and source mix.
 */
import { useEffect, useState } from 'react';
import { apiGet, ApiRequestError } from '@/services/api-client';
import { endpoints } from '@/services/api-endpoints';
import { Spinner, Modal, Button, StatusBadge, Badge } from '@/components/ui';
import {
  RecruitmentAnalyticsView,
  type RecruitmentAnalytics,
  type FunnelStage,
} from '@/components/analytics/RecruitmentAnalyticsView';
import { useCompany } from '@/hooks/use-company';
import { formatDate } from '@/utils/format';

/** Single-posting analytics as GET /analytics/jobs/:jobId returns it. */
interface JobAnalytics {
  job: {
    id: string;
    title: string;
    status: string;
    published_at: string | null;
    company_id: string;
    vacancies: number;
    application_deadline: string | null;
  };
  volume: { applications: number; in_process: number; hired: number; rejected: number; withdrawn: number };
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
  performance: { applications: number; shortlisted: number; interviewed: number; hired: number; hire_rate: number };
}

const pct = (ratio: number): string => `${Math.round(ratio * 100)}%`;

export default function EmployerAnalyticsPage() {
  const { company, loading: companyLoading, error: companyError } = useCompany();
  const [analytics, setAnalytics] = useState<RecruitmentAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Drill-down modal
  const [jobId, setJobId] = useState<string | null>(null);
  const [jobStats, setJobStats] = useState<JobAnalytics | null>(null);
  const [jobLoading, setJobLoading] = useState(false);
  const [jobError, setJobError] = useState('');

  useEffect(() => {
    if (!company) return;
    let cancelled = false;
    setLoading(true);
    setError('');
    void (async () => {
      try {
        const res = await apiGet<{ analytics: RecruitmentAnalytics }>(
          `${endpoints.analytics.recruitment}?company_id=${company.id}`,
        );
        if (!cancelled) setAnalytics(res.analytics);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof ApiRequestError ? err.message : 'Could not load the analytics.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [company]);

  // Load the drill-down payload whenever a posting is selected.
  useEffect(() => {
    if (!jobId) {
      setJobStats(null);
      setJobError('');
      return;
    }
    let cancelled = false;
    setJobLoading(true);
    setJobError('');
    void (async () => {
      try {
        const res = await apiGet<{ analytics: JobAnalytics }>(
          endpoints.analytics.job(jobId),
        );
        if (!cancelled) setJobStats(res.analytics);
      } catch (err) {
        if (!cancelled) {
          setJobError(
            err instanceof ApiRequestError ? err.message : 'Could not load this posting.',
          );
        }
      } finally {
        if (!cancelled) setJobLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [jobId]);

  if (companyLoading) {
    return (
      <div className="card flex items-center gap-3 text-sm text-slate-500">
        <Spinner /> Loading analytics…
      </div>
    );
  }

  if (companyError) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        {companyError}
      </div>
    );
  }

  if (!company) {
    return (
      <div className="card text-sm text-slate-500">
        Create a company first — analytics start once your company exists.
      </div>
    );
  }

  if (loading) {
    return (
      <div className="card flex items-center gap-3 text-sm text-slate-500">
        <Spinner /> Crunching the pipeline…
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
        {error}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900">
          Recruitment analytics
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Volume, funnel, sources and posting performance for {company.name} — derived from
          application history, so the funnel measures real stage progression.
        </p>
      </div>

      {analytics && (
        <RecruitmentAnalyticsView analytics={analytics} onJobClick={setJobId} />
      )}

      {/* Per-posting drill-down */}
      <Modal
        open={jobId !== null}
        title="Posting breakdown"
        onClose={() => setJobId(null)}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setJobId(null)}>
            Close
          </Button>
        }
      >
        {jobLoading ? (
          <div className="flex items-center gap-3 text-sm text-slate-500">
            <Spinner /> Loading posting…
          </div>
        ) : jobError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {jobError}
          </div>
        ) : jobStats ? (
          <div className="space-y-5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  {jobStats.job.title}
                </h3>
                <StatusBadge kind="job" value={jobStats.job.status} />
              </div>
              <p className="mt-1 text-sm text-slate-500">
                {jobStats.job.vacancies}{' '}
                {jobStats.job.vacancies === 1 ? 'vacancy' : 'vacancies'}
                {jobStats.job.published_at && <> · published {formatDate(jobStats.job.published_at)}</>}
                {jobStats.job.application_deadline && (
                  <> · closes {formatDate(jobStats.job.application_deadline)}</>
                )}
              </p>
            </div>

            {/* Outcome split */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'Applied', value: jobStats.volume.applications },
                { label: 'In process', value: jobStats.volume.in_process },
                { label: 'Hired', value: jobStats.volume.hired },
                { label: 'Rejected', value: jobStats.volume.rejected },
                { label: 'Withdrawn', value: jobStats.volume.withdrawn },
              ].map((cell) => (
                <div key={cell.label} className="rounded-xl border border-slate-200 px-3 py-2.5">
                  <p className="text-xl font-extrabold text-slate-900">{cell.value}</p>
                  <p className="text-xs text-slate-500">{cell.label}</p>
                </div>
              ))}
            </div>

            {/* Funnel */}
            <div>
              <h4 className="text-sm font-semibold text-slate-800">Stage progression</h4>
              <div className="mt-3 space-y-2.5">
                {jobStats.funnel.map((stage) => (
                  <div key={stage.status} className="flex items-center gap-3">
                    <div className="w-28 shrink-0">
                      <StatusBadge kind="application" value={stage.status} />
                    </div>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="mk-bar h-2 rounded-full bg-brand-500"
                        style={{ width: `${Math.max(stage.rate_of_total * 100, stage.count > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                    <span className="w-20 shrink-0 text-right text-sm font-semibold text-slate-700">
                      {stage.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Time to hire + sources */}
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  Time to hire
                </p>
                <p className="mt-1 text-lg font-extrabold text-slate-900">
                  {jobStats.time_to_hire.avg_days === null
                    ? '—'
                    : `${jobStats.time_to_hire.avg_days} days avg`}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {jobStats.time_to_hire.count === 0
                    ? 'No hires on this posting yet'
                    : `${jobStats.time_to_hire.min_days}–${jobStats.time_to_hire.max_days} days across ${jobStats.time_to_hire.count} hire${jobStats.time_to_hire.count === 1 ? '' : 's'}`}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-400">
                  Hire rate
                </p>
                <p className="mt-1 text-lg font-extrabold text-slate-900">
                  {pct(jobStats.performance.hire_rate)}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  {jobStats.performance.hired} of {jobStats.performance.applications} hired ·{' '}
                  {jobStats.performance.shortlisted} shortlisted ·{' '}
                  {jobStats.performance.interviewed} interviewed
                </p>
              </div>
            </div>

            {jobStats.sources.length > 0 && (
              <div>
                <h4 className="text-sm font-semibold text-slate-800">Sources</h4>
                <div className="mt-2 flex flex-wrap gap-2">
                  {jobStats.sources.map((row) => (
                    <Badge key={row.source} tone="slate">
                      <span className="capitalize">{row.source.replace(/_/g, ' ')}</span>
                      {' · '}
                      {row.count} ({pct(row.share)})
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
