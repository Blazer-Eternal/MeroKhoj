'use client';

/**
 * Admin platform analytics — GET /analytics/platform (board-wide scope).
 *
 * Same payload shape as the employer page, rendered by the same shared view:
 * whole-board volume, funnel, conversion, source mix and the per-posting
 * performance table across every company. The posting table is read-only here
 * (admins do not manage individual jobs), so no drill-down is wired.
 */
import { useEffect, useState } from 'react';
import { apiGet, ApiRequestError } from '@/services/api-client';
import { endpoints } from '@/services/api-endpoints';
import { Spinner } from '@/components/ui';
import {
  RecruitmentAnalyticsView,
  type RecruitmentAnalytics,
} from '@/components/analytics/RecruitmentAnalyticsView';

export default function AdminAnalyticsPage() {
  const [analytics, setAnalytics] = useState<RecruitmentAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await apiGet<{ analytics: RecruitmentAnalytics }>(
          endpoints.analytics.platform,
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
  }, []);

  if (loading) {
    return (
      <div className="card flex items-center gap-3 text-sm text-slate-500">
        <Spinner /> Loading platform analytics…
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
          Platform analytics
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Whole-board hiring activity across every company — volume, funnel, conversion,
          applicant sources and the performance table for all {analytics?.jobs.length ?? 0}{' '}
          postings.
        </p>
      </div>

      {analytics && <RecruitmentAnalyticsView analytics={analytics} />}
    </div>
  );
}
