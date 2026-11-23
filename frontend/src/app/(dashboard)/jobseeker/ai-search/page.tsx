'use client';

/**
 * AI Job Search — Phase 2 feature 7 (natural-language search).
 *
 * One free-text box; the backend parses intent (level, salary floor, remote,
 * recency) out of the sentence and ranks published jobs. With an AI key the
 * ranking is semantic (cosine over embeddings); without one it degrades to
 * keyword overlap and the mode badge says so honestly.
 */
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { apiGet } from '@/services/api-client';
import { endpoints, withQuery } from '@/services/api-endpoints';
import { useApiList } from '@/hooks/use-api-list';
import { Button, Field, Badge, Spinner, EmptyState } from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';
import { aiErrorMessage } from '@/features/ai/components/AiOffNotice';
import type { Job, SemanticSearchResult } from '@/types';

const EXAMPLE_QUERIES = [
  'senior frontend developer in Kathmandu',
  'backend node developer last 30 days',
  'entry level marketing job in Kathmandu',
];

/** Human label for an intent filter, or null when it was not used. */
const intentChips = (intent: SemanticSearchResult['intent']): string[] => {
  const chips: string[] = [];
  if (intent.remote_only) chips.push('Remote only');
  if (intent.employment_type) chips.push(intent.employment_type.replace(/_/g, ' ').toLowerCase());
  if (intent.experience_level) chips.push(intent.experience_level.toLowerCase());
  if (intent.salary_min) chips.push(`Salary from ${intent.salary_min.toLocaleString()}`);
  if (intent.posted_within_days) chips.push(`Posted in the last ${intent.posted_within_days} days`);
  for (const keyword of intent.keywords) chips.push(keyword);
  return chips;
};

export default function AiSearchPage() {
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<SemanticSearchResult | null>(null);
  const [searched, setSearched] = useState(false);

  // Published board, joined client-side so matches can show titles.
  const jobs = useApiList<Job>(endpoints.jobs.search, {
    query: { perPage: 100, status: 'PUBLISHED' },
  });
  const jobById = useMemo(() => {
    const map = new Map<string, Job>();
    for (const job of jobs.data) map.set(job.id, job);
    return map;
  }, [jobs.data]);

  // The tab may be opened from a shared link carrying the query.
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get('q');
    if (initial) {
      setQuery(initial);
      void runSearch(initial);
    }
  }, []);

  const runSearch = async (value: string) => {
    const trimmed = value.trim();
    if (trimmed.length < 2) {
      setError('Describe the job you want in a few words.');
      return;
    }
    setError('');
    setSearching(true);
    try {
      const data = await apiGet<SemanticSearchResult>(
        withQuery(endpoints.ai.semanticSearch, { q: trimmed, limit: 20 }),
      );
      setResult(data);
      setSearched(true);
    } catch (err) {
      setResult(null);
      setSearched(true);
      setError(aiErrorMessage(err, 'Search failed. Please try again.'));
    } finally {
      setSearching(false);
    }
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void runSearch(query);
  };

  const chips = result ? intentChips(result.intent) : [];

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900">AI Job Search</h1>
        <p className="mt-1 text-sm text-slate-500">
          Describe the job you want in plain language. Filters like level, salary and
          recency are read out of the sentence for you.
        </p>
      </header>

      {/* Search box */}
      <form onSubmit={onSubmit} className="card space-y-4">
        <Field label="What are you looking for?" htmlFor="ai-search-q">
          <textarea
            id="ai-search-q"
            rows={3}
            className="input resize-none"
            placeholder="e.g. senior frontend developer in Kathmandu"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </Field>

        <div className="flex flex-wrap items-center gap-2">
          <Button type="submit" loading={searching}>
            {searching ? 'Searching…' : 'Search jobs'}
          </Button>
          <span className="text-xs text-slate-400">Try:</span>
          {EXAMPLE_QUERIES.map((example) => (
            <button
              key={example}
              type="button"
              onClick={() => {
                setQuery(example);
                void runSearch(example);
              }}
              disabled={searching}
              className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-500 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700 disabled:opacity-60"
            >
              {example}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}
      </form>

      {/* Results */}
      {searching ? (
        <div className="card flex items-center gap-3 text-sm text-slate-500">
          <Spinner /> Ranking published jobs…
        </div>
      ) : !searched ? (
        <EmptyState
          icon={<NavIcon name="search" className="h-10 w-10" />}
          title="Search with a sentence"
          description="Results show a match score for every job and a short explanation of why it matches your query."
        />
      ) : !result || result.matches.length === 0 ? (
        <div className="card px-6 py-10 text-center">
          <p className="font-semibold text-slate-800">No matching jobs found</p>
          <p className="mt-1 text-sm text-slate-500">
            Try fewer filters or different keywords.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Mode + parsed intent */}
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={result.mode === 'SEMANTIC' ? 'blue' : 'slate'}>
              {result.mode === 'SEMANTIC' ? 'Semantic ranking' : 'Keyword ranking'}
            </Badge>
            <span className="text-sm text-slate-500">
              {result.matches.length} match{result.matches.length === 1 ? '' : 'es'}
            </span>
          </div>

          {result.mode === 'KEYWORD' && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">
              AI ranking is not enabled on this server yet, so matches are scored by keyword
              overlap. Adding an AI key switches this to meaning-based ranking.
            </div>
          )}

          {chips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs font-bold uppercase tracking-wide text-slate-400">
                Read from your query:
              </span>
              {chips.map((chip) => (
                <Badge key={chip} tone="teal">
                  {chip}
                </Badge>
              ))}
            </div>
          )}

          {/* Match list */}
          <ul className="space-y-4">
            {result.matches.map((match, index) => {
              const job = jobById.get(match.job_id);
              return (
                <li
                  key={match.job_id}
                  className="card lift mk-rise"
                  style={{ '--mk-delay': `${Math.min(index, 8) * 60}ms` } as React.CSSProperties}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      {job ? (
                        <Link
                          href={`/jobs/${job.id}`}
                          className="font-semibold text-slate-900 hover:text-brand-600"
                        >
                          {job.title}
                        </Link>
                      ) : (
                        <span className="font-semibold text-slate-900">Job listing</span>
                      )}
                      <p className="mt-0.5 text-sm text-slate-500">
                        {job?.company?.name ?? 'Company'}
                        {(job?.location ?? job?.job_location?.city) &&
                          ` · ${job?.location ?? job?.job_location?.city}`}
                      </p>

                      <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
                        <span className="font-semibold text-slate-700">Why this match: </span>
                        {match.why}
                      </p>
                    </div>

                    <div className="w-20 shrink-0 text-right">
                      <p className="text-2xl font-extrabold text-brand-600">
                        {match.match_score}
                        <span className="text-sm font-bold text-slate-400">%</span>
                      </p>
                      <p className="text-xs text-slate-400">match</p>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="mk-bar h-1.5 rounded-full bg-brand-500"
                          style={
                            {
                              width: `${match.match_score}%`,
                              '--mk-delay': `${Math.min(index, 8) * 60}ms`,
                            } as React.CSSProperties
                          }
                        />
                      </div>
                      <Link
                        href={`/jobs/${match.job_id}`}
                        className="mt-2 inline-block text-xs font-semibold text-brand-600 hover:text-brand-700"
                      >
                        View job →
                      </Link>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
