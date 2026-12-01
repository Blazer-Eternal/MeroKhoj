'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { apiGet, apiCollection, ApiRequestError } from '@/services/api-client';
import { endpoints, withQuery } from '@/services/api-endpoints';
import { Field, Select, Button, Badge } from '@/components/ui';
import { ExperienceLevel } from '@/enums';
import { formatMoney, humanize } from '@/utils/format';
import type { JobCategory, Location as GeoLocation } from '@/types';

/** Salary estimate as GET /analytics/salary-estimate returns it. */
interface SalaryEstimate {
  salary_min: number;
  salary_max: number;
  salary_avg: number;
  currency: string;
  sample_size: number;
  /** Filters that survived the widening ladder (empty = global sample). */
  applied_filters: Array<'category' | 'location' | 'experience_level'>;
  histogram: Array<{ from: number; to: number; count: number }>;
}

/**
 * Public salary insights — GET /analytics/salary-estimate (anonymous).
 *
 * The backend widens narrow filters step by step (level → location →
 * category → global) until the sample is usable, so the page always shows a
 * range instead of "no data". `applied_filters` reports which filters the
 * estimate actually honoured; anything requested but missing was dropped
 * for sample size, and the note under the range says so.
 */
export default function SalaryInsightsPage() {
  const [categoryId, setCategoryId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [level, setLevel] = useState('');

  const [estimate, setEstimate] = useState<SalaryEstimate | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [categories, setCategories] = useState<JobCategory[]>([]);
  const [locations, setLocations] = useState<GeoLocation[]>([]);

  // Taxonomy for the filter dropdowns (public endpoints).
  useEffect(() => {
    void (async () => {
      try {
        const [cats, locs] = await Promise.all([
          apiCollection<JobCategory>(endpoints.jobCategories.list, {
            anonymous: true,
            query: { perPage: 200 },
          }),
          apiCollection<GeoLocation>(endpoints.locations.list, {
            anonymous: true,
            query: { perPage: 200 },
          }),
        ]);
        setCategories(cats.data);
        setLocations(locs.data);
      } catch {
        // Filters stay empty; the global estimate still loads.
      }
    })();
  }, []);

  const load = async (next: { categoryId?: string; locationId?: string; level?: string }) => {
    setLoading(true);
    setError('');
    try {
      const res = await apiGet<{ estimate: SalaryEstimate | null }>(
        withQuery(endpoints.analytics.salaryEstimate, {
          category_id: next.categoryId || undefined,
          location_id: next.locationId || undefined,
          experience_level: next.level || undefined,
        }),
        { anonymous: true },
      );
      setEstimate(res.estimate);
    } catch (err) {
      setError(
        err instanceof ApiRequestError ? err.message : 'Could not calculate the estimate.',
      );
      setEstimate(null);
    } finally {
      setLoading(false);
    }
  };

  // Initial fetch (and re-fetch whenever a filter changes).
  useEffect(() => {
    void load({ categoryId, locationId, level });
  }, [categoryId, locationId, level]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void load({ categoryId, locationId, level });
  };

  const dropped = estimate
    ? (['category', 'location', 'experience_level'] as const).filter(
        (filter) =>
          (filter === 'category' ? categoryId : filter === 'location' ? locationId : level) &&
          !estimate.applied_filters.includes(filter),
      )
    : [];

  const peak = estimate
    ? Math.max(1, ...estimate.histogram.map((bucket) => bucket.count))
    : 1;

  return (
    <>
      {/* Branded header band */}
      <div className="border-b border-slate-100 bg-brand-50">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <h1
            className="mk-rise font-display text-3xl font-extrabold text-slate-900 sm:text-4xl"
            style={{ '--mk-delay': '40ms' } as React.CSSProperties}
          >
            What the role <span className="text-brand-600">actually pays</span>
          </h1>
          <p
            className="mk-rise mt-3 max-w-2xl text-lg leading-relaxed text-slate-600"
            style={{ '--mk-delay': '110ms' } as React.CSSProperties}
          >
            A range computed from every published posting on MeroKhoj, not from survey
            guesses. Narrow the field below and the estimate follows — when a filter would
            leave too few postings to be meaningful, it is dropped and we say so.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[320px_1fr]">
          {/* Filters */}
          <form onSubmit={onSubmit} className="card h-fit lg:sticky lg:top-20" noValidate>
            <h2 className="text-lg font-semibold text-slate-900">Narrow the sample</h2>
            <p className="mt-1 text-sm text-slate-500">
              Every filter is optional. Leave them all open for the board-wide range.
            </p>

            <div className="mt-4 space-y-4">
              <Field label="Field" htmlFor="si-category">
                <Select
                  id="si-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  <option value="">Any field</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Location" htmlFor="si-location">
                <Select
                  id="si-location"
                  value={locationId}
                  onChange={(e) => setLocationId(e.target.value)}
                >
                  <option value="">Anywhere</option>
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.name}
                      {loc.city ? ` · ${loc.city}` : ''}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Experience level" htmlFor="si-level">
                <Select
                  id="si-level"
                  value={level}
                  onChange={(e) => setLevel(e.target.value)}
                >
                  <option value="">Any level</option>
                  {Object.values(ExperienceLevel).map((value) => (
                    <option key={value} value={value}>
                      {humanize(value)}
                    </option>
                  ))}
                </Select>
              </Field>

              <Button type="submit" className="w-full" loading={loading}>
                Update estimate
              </Button>
            </div>
          </form>

          {/* Estimate */}
          <div className="space-y-6">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </div>
            )}

            {loading && !estimate ? (
              <div className="card animate-pulse space-y-3" aria-busy="true">
                <div className="h-4 w-40 rounded bg-slate-100" />
                <div className="h-10 w-64 rounded bg-slate-100" />
                <div className="h-4 w-full rounded bg-slate-100" />
              </div>
            ) : estimate ? (
              <>
                {/* Range */}
                <div
                  className="card lift mk-rise"
                  style={{ '--mk-delay': '0ms' } as React.CSSProperties}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-wide text-slate-400">
                      Estimated range
                    </span>
                    <Badge tone="slate">{estimate.currency}</Badge>
                  </div>
                  <p className="mt-2 font-display text-3xl font-extrabold text-slate-900 sm:text-4xl">
                    {formatMoney(estimate.salary_min, estimate.currency)}
                    <span className="mx-2 text-slate-300">–</span>
                    {formatMoney(estimate.salary_max, estimate.currency)}
                  </p>
                  <p className="mt-2 text-sm text-slate-600">
                    Average{' '}
                    <span className="font-semibold text-slate-800">
                      {formatMoney(estimate.salary_avg, estimate.currency)}
                    </span>{' '}
                    across{' '}
                    <span className="font-semibold text-slate-800">
                      {estimate.sample_size}
                    </span>{' '}
                    posting{estimate.sample_size === 1 ? '' : 's'}
                  </p>

                  {dropped.length > 0 && (
                    <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800">
                      Not enough postings matched every filter, so{' '}
                      {dropped.map((filter) => humanize(filter)).join(', ')}{' '}
                      {dropped.length === 1 ? 'was' : 'were'} dropped for this estimate.
                    </p>
                  )}
                </div>

                {/* Histogram — CSS bars, no chart library */}
                <div
                  className="card lift mk-rise"
                  style={{ '--mk-delay': '90ms' } as React.CSSProperties}
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold text-slate-900">
                      How pay is distributed
                    </h2>
                    <span className="text-xs text-slate-400">
                      {estimate.histogram.length} bands
                    </span>
                  </div>

                  <div className="mt-5 flex h-44 items-end gap-2">
                    {estimate.histogram.map((bucket, index) => {
                      const height = Math.max(3, Math.round((bucket.count / peak) * 100));
                      return (
                        <div
                          key={`${bucket.from}-${bucket.to}`}
                          className="group flex min-w-0 flex-1 flex-col items-center justify-end gap-1.5"
                          title={`${formatMoney(bucket.from, estimate.currency)} – ${formatMoney(
                            bucket.to,
                            estimate.currency,
                          )}: ${bucket.count} posting${bucket.count === 1 ? '' : 's'}`}
                        >
                          <span className="text-[11px] font-semibold text-slate-500 opacity-0 transition-opacity group-hover:opacity-100">
                            {bucket.count}
                          </span>
                          <div
                            className="mk-bar w-full rounded-t-md bg-brand-500 group-hover:bg-brand-600"
                            style={{
                              height: `${height}%`,
                              '--mk-delay': `${index * 70}ms`,
                            } as React.CSSProperties}
                          />
                        </div>
                      );
                    })}
                  </div>

                  <div className="mt-2 flex justify-between text-[11px] text-slate-400">
                    <span>{formatMoney(estimate.histogram[0]?.from ?? 0, estimate.currency)}</span>
                    <span>
                      {formatMoney(
                        estimate.histogram[estimate.histogram.length - 1]?.to ?? 0,
                        estimate.currency,
                      )}
                    </span>
                  </div>

                  <p className="mt-4 text-xs leading-relaxed text-slate-500">
                    Each bar is one pay band; its height is how many published postings sit
                    inside. Hover a bar for the exact band and count.
                  </p>
                </div>

                {/* Method note */}
                <div className="rounded-xl bg-slate-50 p-5 text-sm leading-relaxed text-slate-600">
                  <span className="font-semibold text-slate-800">How this is calculated. </span>
                  The range comes from the salary fields on live postings. When a filter
                  would leave fewer than three postings, the estimate widens in a fixed
                  order — drop the level, then the location, then the field — until the
                  sample is large enough to be worth showing. The numbers move as employers
                  publish, so treat them as a floor for negotiation rather than a promise.
                </div>
              </>
            ) : (
              <div className="card text-sm text-slate-500">
                No published postings carry salary data yet, so there is nothing to estimate
                from.
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
