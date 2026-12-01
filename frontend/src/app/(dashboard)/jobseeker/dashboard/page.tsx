'use client';

/**
 * Jobseeker dashboard — welcome banner, stat cards, recommended jobs and
 * the application tracker (reference design #2).
 *
 * One aggregate call carries the counters and profile progress:
 *   - counters/profile → GET /dashboard/jobseeker (single round trip)
 * The applications list stays separate because the tracker needs the full
 * status breakdown, and the ranked feed stays separate because the
 * aggregate's job list is just "latest published", not profile-fit ranked:
 *   - applications     → GET /applications/mine
 *   - recommended      → GET /jobs/recommended (ranked by profile fit,
 *                        applied jobs excluded; falls back to the published
 *                        board if the endpoint errors)
 */
import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '@/context/auth-context';
import { useApiList } from '@/hooks/use-api-list';
import { apiGet, apiPost, ApiRequestError } from '@/services/api-client';
import { endpoints } from '@/services/api-endpoints';
import { Spinner, StatusBadge, EmptyState } from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';
import { displayName, formatDate, timeAgo } from '@/utils/format';
import { ApplicationStatus } from '@/enums';
import type { Application, Job, JobseekerDashboard } from '@/types';

const STATUSES_IN_TRACKER: ApplicationStatus[] = [
  ApplicationStatus.APPLIED,
  ApplicationStatus.UNDER_REVIEW,
  ApplicationStatus.SHORTLISTED,
  ApplicationStatus.INTERVIEW,
  ApplicationStatus.SELECTED,
  ApplicationStatus.HIRED,
];

function StatCard({
  label,
  value,
  icon,
  href,
  hint,
  index = 0,
}: {
  label: string;
  value: number | string;
  icon: ReactNode;
  href?: string;
  hint?: string;
  /** Position in the card row — drives the mount stagger (mk-rise). */
  index?: number;
}) {
  const body = (
    <div
      className="card lift mk-rise flex items-center gap-4"
      style={{ '--mk-delay': `${index * 70}ms` } as React.CSSProperties}
    >
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-2xl font-extrabold text-slate-900">{value}</p>
        <p className="truncate text-sm text-slate-500">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-slate-400">{hint}</p>}
      </div>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

/** Compact tracker row for a single application status. */
function TrackerRow({
  status,
  count,
  total,
}: {
  status: ApplicationStatus;
  count: number;
  total: number;
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <div className="w-28 shrink-0">
        <StatusBadge kind="application" value={status} />
      </div>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
        <div
          className="mk-bar h-2 rounded-full bg-brand-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-8 text-right text-sm font-semibold text-slate-700">{count}</span>
    </div>
  );
}

/** Inline apply-less job row used in "recommended". */
function ApplyButton({ jobId }: { jobId: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const apply = async () => {
    setBusy(true);
    setMsg('');
    try {
      await apiPost(endpoints.jobs.apply(jobId), {});
      setMsg('✓ Applied');
    } catch (err) {
      setMsg(err instanceof ApiRequestError ? err.message : 'Failed');
    } finally {
      setBusy(false);
    }
  };

  if (msg === '✓ Applied') {
    return (
      <span className="text-xs font-semibold text-emerald-600">✓ Applied</span>
    );
  }
  return (
    <button
      type="button"
      onClick={() => void apply()}
      disabled={busy}
      className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-60"
    >
      {busy ? '…' : 'Apply'}
      {msg && msg !== '✓ Applied' ? `: ${msg}` : ''}
    </button>
  );
}

export default function JobseekerDashboardPage() {
  const { user } = useAuth();

  const applications = useApiList<Application>(endpoints.applications.mine, {
    query: { perPage: 100 },
  });
  const recommended = useApiList<Job>(endpoints.jobs.recommended, {
    query: { perPage: 6 },
  });
  // If the ranked feed fails (e.g. profile incomplete), show the plain board.
  const board = useApiList<Job>(recommended.error ? endpoints.jobs.search : null, {
    query: { perPage: 6, status: 'PUBLISHED' },
  });
  const jobs = recommended.error ? board : recommended;

  // Counters + profile progress — one aggregate round trip.
  const [dash, setDash] = useState<JobseekerDashboard | null>(null);
  useEffect(() => {
    let cancelled = false;
    void apiGet<{ dashboard: JobseekerDashboard }>(endpoints.dashboard.jobseeker)
      .then((r) => {
        if (!cancelled) setDash(r.dashboard);
      })
      .catch(() => {
        // Counters degrade to "—" ; the rest of the page still works.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const tracker = useMemo(() => {
    const counts = new Map<ApplicationStatus, number>();
    for (const app of applications.data) {
      counts.set(app.status, (counts.get(app.status) ?? 0) + 1);
    }
    return counts;
  }, [applications.data]);

  const activeCount = applications.data.filter(
    (a) => a.status !== ApplicationStatus.WITHDRAWN && a.status !== ApplicationStatus.REJECTED,
  ).length;

  const firstName = user ? displayName(user).split(' ')[0] : 'there';
  const today = formatDate(new Date());

  const loading = applications.loading || jobs.loading || dash === null;

  return (
    <div className="space-y-6">
      {/* Welcome banner */}
      <section className="rounded-2xl bg-gradient-to-r from-brand-700 via-brand-600 to-brand-500 p-6 text-white sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p
              className="mk-rise text-sm font-semibold text-brand-100"
              style={{ '--mk-delay': '40ms' } as React.CSSProperties}
            >
              {today}
            </p>
            <h1
              className="mk-rise mt-1 text-2xl font-extrabold sm:text-3xl"
              style={{ '--mk-delay': '100ms' } as React.CSSProperties}
            >
              Welcome back, {firstName}
            </h1>
            <p
              className="mk-rise mt-2 max-w-xl text-sm text-brand-100"
              style={{ '--mk-delay': '170ms' } as React.CSSProperties}
            >
              You have{' '}
              <span className="font-bold text-white">{activeCount} active application
              {activeCount === 1 ? '' : 's'}</span>{' '}
              and{' '}
              <span className="font-bold text-white">{dash?.stats.savedJobs ?? '—'} saved job
              {(dash?.stats.savedJobs ?? 0) === 1 ? '' : 's'}</span>
              {dash && dash.stats.unreadNotifications > 0 ? (
                <>
                  {' '}· <span className="font-bold text-white">{dash.stats.unreadNotifications} unread notification{dash.stats.unreadNotifications === 1 ? '' : 's'}</span>
                </>
              ) : null}
              . Keep the search going.
            </p>
          </div>
          <div
            className="mk-rise flex flex-wrap gap-2"
            style={{ '--mk-delay': '240ms' } as React.CSSProperties}
          >
            <Link
              href="/jobs"
              className="rounded-lg bg-white px-4 py-2.5 text-sm font-bold text-brand-700 hover:bg-brand-50"
            >
              Browse jobs
            </Link>
            <Link
              href="/jobseeker/profile"
              className="rounded-lg border border-white/40 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10"
            >
              Complete profile
            </Link>
          </div>
        </div>
      </section>

      {/* Stat cards */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Applications"
          value={applications.data.length}
          icon={<NavIcon name="envelope" className="h-5 w-5" />}
          href="/jobseeker/applications"
          hint={`${activeCount} active`}
          index={0}
        />
        <StatCard
          label="Saved jobs"
          value={dash ? dash.stats.savedJobs : '—'}
          icon={<NavIcon name="bookmark" className="h-5 w-5" />}
          href="/jobseeker/saved-jobs"
          index={1}
        />
        <StatCard
          label="Job alerts"
          value={dash ? dash.stats.activeAlerts : '—'}
          icon={<NavIcon name="bell" className="h-5 w-5" />}
          href="/jobseeker/job-alerts"
          index={2}
        />
        <StatCard
          label="Unread notifications"
          value={dash ? dash.stats.unreadNotifications : '—'}
          icon={<NavIcon name="speaker" className="h-5 w-5" />}
          href="/jobseeker/notifications"
          index={3}
        />
      </section>

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        {/* Recommended jobs */}
        <section>
          <div className="mb-4 flex items-end justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Recommended for you</h2>
              <p className="text-sm text-slate-500">Ranked by your skills, headline and location</p>
            </div>
            <Link href="/jobs" className="text-sm font-semibold text-brand-600 hover:text-brand-700">
              View all →
            </Link>
          </div>

          {jobs.loading ? (
            <div className="card flex items-center gap-3 text-sm text-slate-500">
              <Spinner /> Loading jobs…
            </div>
          ) : jobs.error ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-4 text-sm text-amber-800">
              {jobs.error}
            </div>
          ) : jobs.data.length === 0 ? (
            <EmptyState
              title="No recommendations yet"
              description="Add skills to your profile and matching roles will appear here."
            />
          ) : (
            <div className="space-y-3">
              {jobs.data.map((job, index) => (
                <article
                  key={job.id}
                  className="lift mk-rise rounded-xl border border-slate-200 bg-white p-4"
                  style={{ '--mk-delay': `${200 + Math.min(index, 5) * 70}ms` } as React.CSSProperties}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link
                        href={`/jobs/${job.id}`}
                        className="font-semibold text-slate-900 hover:text-brand-600"
                      >
                        {job.title}
                      </Link>
                      <p className="mt-0.5 text-sm text-slate-500">
                        {job.location ?? 'Remote'} ·{' '}
                        {job.employment_type.replace(/_/g, ' ').toLowerCase()}
                      </p>
                      <p className="mt-1 text-xs text-slate-400">
                        Posted {timeAgo(job.published_at ?? job.created_at)}
                      </p>
                    </div>
                    <ApplyButton jobId={job.id} />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* Application tracker */}
        <aside className="h-fit space-y-6">
          <section
            className="card lift mk-rise"
            style={{ '--mk-delay': '240ms' } as React.CSSProperties}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Application tracker</h2>
              <Link
                href="/jobseeker/applications"
                className="text-xs font-semibold text-brand-600 hover:text-brand-700"
              >
                Details →
              </Link>
            </div>

            {applications.loading ? (
              <div className="flex items-center gap-2 text-sm text-slate-500">
                <Spinner /> Loading…
              </div>
            ) : applications.error ? (
              <p className="text-sm text-red-600">{applications.error}</p>
            ) : applications.data.length === 0 ? (
              <div className="text-center">
                <p className="text-sm text-slate-500">No applications yet.</p>
                <Link href="/jobs" className="btn-primary mt-3 inline-flex text-sm">
                  Find your first job
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {STATUSES_IN_TRACKER.map((status) => (
                  <TrackerRow
                    key={status}
                    status={status}
                    count={tracker.get(status) ?? 0}
                    total={applications.data.length}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Recent activity */}
          <section
            className="card lift mk-rise"
            style={{ '--mk-delay': '310ms' } as React.CSSProperties}
          >
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">Recent applications</h2>
            </div>
            {applications.data.length === 0 ? (
              <p className="text-sm text-slate-500">Nothing here yet.</p>
            ) : (
              <ul className="space-y-3">
                {applications.data.slice(0, 5).map((app) => (
                  <li key={app.id} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/jobs/${app.job_id}`}
                        className="block truncate text-sm font-medium text-slate-800 hover:text-brand-600"
                      >
                        {app.job?.title ?? 'Job'}
                      </Link>
                      <p className="text-xs text-slate-400">
                        {app.applied_at ? timeAgo(app.applied_at) : ''}
                      </p>
                    </div>
                    <StatusBadge kind="application" value={app.status} />
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Profile completeness — real completion score from the aggregate */}
          <section
            className="card lift mk-rise bg-brand-50"
            style={{ '--mk-delay': '380ms' } as React.CSSProperties}
          >
            <div className="flex items-start gap-3">
              <span className="text-brand-600">
                <NavIcon name="bulb" className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-semibold text-brand-900">Stand out to employers</p>
                  {dash && (
                    <span className="text-sm font-extrabold text-brand-700">
                      {dash.profile.completion}%
                    </span>
                  )}
                </div>
                {dash && (
                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-brand-100">
                    <div
                      className="mk-bar h-2 rounded-full bg-brand-600"
                      style={{ width: `${dash.profile.completion}%` }}
                    />
                  </div>
                )}
                <p className="mt-2 text-sm text-brand-800">
                  {dash && dash.profile.completion >= 100
                    ? 'Your profile is complete. Keep your resume current to stay visible.'
                    : 'Add your education, experience and a default resume. Profiles with complete details get more interviews.'}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link href="/jobseeker/education" className="btn-secondary bg-white text-xs">
                    Education{dash ? ` · ${dash.profile.educations}` : ''}
                  </Link>
                  <Link href="/jobseeker/experience" className="btn-secondary bg-white text-xs">
                    Experience{dash ? ` · ${dash.profile.experiences}` : ''}
                  </Link>
                  <Link href="/jobseeker/resumes" className="btn-secondary bg-white text-xs">
                    Resumes{dash ? ` · ${dash.profile.resumes}` : ''}
                  </Link>
                </div>
              </div>
            </div>
          </section>
        </aside>
      </div>

      {loading && applications.data.length === 0 && (
        <div className="flex items-center justify-center py-6">
          <Spinner />
        </div>
      )}
    </div>
  );
}
