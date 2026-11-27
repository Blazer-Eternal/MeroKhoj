'use client';

/**
 * Talent rosters: company-owned shortlists of jobseeker profiles.
 *
 *   GET    /companies/:id/rosters          list this company's rosters
 *   POST   /companies/:id/rosters          { name, description? }
 *   DELETE /rosters/:id                    remove a roster
 *   GET    /companies/:id/candidates       ranked talent search
 *                                           (?q,&skills,&location,&min_experience,&sort)
 *   GET    /rosters/:rosterId/members      { members } (labelled with name/headline)
 *   POST   /rosters/:rosterId/members      { jobseeker_id, notes? }
 *   PATCH  /rosters/:rosterId/members/:jobseekerId  { notes }
 *   DELETE /rosters/:rosterId/members/:jobseekerId
 *
 * A roster member is keyed by the jobseeker PROFILE id (jobseeker_profiles.id),
 * not the account id used everywhere else. The add flow therefore searches the
 * ranked candidate pool and posts the row's profile_id directly, so no ids
 * are ever typed by hand.
 */
import { useState, type FormEvent } from 'react';
import { useCompany } from '@/hooks/use-company';
import { useApiList } from '@/hooks/use-api-list';
import {
  apiDelete,
  apiList,
  apiPost,
  ApiRequestError,
} from '@/services/api-client';
import { endpoints } from '@/services/api-endpoints';
import {
  Button,
  Badge,
  Spinner,
  EmptyState,
  Field,
  Input,
  Select,
  Textarea,
  Modal,
} from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';
import { formatDate } from '@/utils/format';
import type { TalentRoster } from '@/types';

/** Roster member row, labelled server-side with the profile's display data. */
interface RosterMemberRow {
  id?: string;
  roster_id: string;
  jobseeker_id: string;
  added_by?: string | null;
  notes: string | null;
  name: string | null;
  headline: string | null;
  profile_photo_url: string | null;
}

/** One ranked candidate from GET /companies/:id/candidates. */
interface CandidateRow {
  user_id: string;
  profile_id: string;
  name: string;
  email: string;
  headline: string | null;
  city: string | null;
  profile_photo_url: string | null;
  years_experience: number;
  skills: string[];
  matched_skills: string[];
  education_level: number | null;
  relevance_score: number;
  breakdown: { skills: number; keywords: number; location: number; experience: number };
  profile_updated_at: string | null;
}

type CandidateSort = 'relevance' | 'experience' | 'recent';

const shortId = (id: string): string => `${id.slice(0, 8)}…${id.slice(-4)}`;

/** Ordinal education level (see parseEducationLevel) as a short label. */
const educationLabel = (level: number | null): string | null => {
  const labels: Record<number, string> = {
    1: 'Certificate',
    2: 'Diploma',
    3: "Bachelor's",
    4: "Master's",
    5: 'Doctorate',
  };
  return level === null ? null : (labels[level] ?? null);
};

export default function TalentRosterPage() {
  const { company, loading: companyLoading, error: companyError } = useCompany();
  const companyId = company?.id ?? null;

  const rosters = useApiList<TalentRoster>(
    companyId ? endpoints.companies.rosters(companyId) : null,
  );
  const [selected, setSelected] = useState<string | null>(null);
  const members = useApiList<RosterMemberRow>(
    selected ? endpoints.rosters.members(selected) : null,
  );

  // Create roster
  const [createOpen, setCreateOpen] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // Add member: ranked candidate search
  const [addOpen, setAddOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [skills, setSkills] = useState('');
  const [location, setLocation] = useState('');
  const [minExp, setMinExp] = useState('');
  const [sort, setSort] = useState<CandidateSort>('relevance');
  const [results, setResults] = useState<CandidateRow[]>([]);
  const [total, setTotal] = useState(0);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [notes, setNotes] = useState('');
  const [addingId, setAddingId] = useState<string | null>(null);
  const [addError, setAddError] = useState('');

  // Remove confirmations
  const [removeMemberId, setRemoveMemberId] = useState<string | null>(null);
  const [removeMemberBusy, setRemoveMemberBusy] = useState(false);
  const [removeMemberError, setRemoveMemberError] = useState('');

  const [removeRoster, setRemoveRoster] = useState<TalentRoster | null>(null);
  const [removeRosterBusy, setRemoveRosterBusy] = useState(false);
  const [removeRosterError, setRemoveRosterError] = useState('');

  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const openCreate = () => {
    setName('');
    setDescription('');
    setCreateError('');
    setCreateOpen(true);
  };

  const submitCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    const rosterName = name.trim();
    if (!rosterName) {
      setCreateError('Give the roster a name.');
      return;
    }
    setCreating(true);
    setCreateError('');
    try {
      await apiPost(endpoints.companies.rosters(companyId), {
        name: rosterName,
        description: description.trim() || null,
      });
      setCreateOpen(false);
      setMsg({ ok: true, text: 'Roster created.' });
      rosters.refetch();
    } catch (err) {
      setCreateError(err instanceof ApiRequestError ? err.message : 'Could not create the roster.');
    } finally {
      setCreating(false);
    }
  };

  /** Run one ranked candidate search (empty filters = top of the pool). */
  const runSearch = async (overrides: Partial<Record<string, string>> = {}) => {
    if (!companyId) return;
    const draft = {
      q: query,
      skills,
      location,
      min_experience: minExp,
      sort,
      ...overrides,
    };
    setSearching(true);
    setSearchError('');
    try {
      const res = await apiList<CandidateRow>(endpoints.companies.candidates(companyId), {
        query: {
          q: draft.q.trim() || undefined,
          skills: draft.skills.trim() || undefined,
          location: draft.location.trim() || undefined,
          min_experience: draft.min_experience.trim() || undefined,
          sort: draft.sort,
          perPage: 12,
        },
      });
      setResults(res.data);
      setTotal(Number(res.meta.total ?? res.data.length));
      setSearched(true);
    } catch (err) {
      setSearchError(
        err instanceof ApiRequestError ? err.message : 'Could not search candidates.',
      );
      setResults([]);
      setTotal(0);
    } finally {
      setSearching(false);
    }
  };

  const openAdd = () => {
    setQuery('');
    setSkills('');
    setLocation('');
    setMinExp('');
    setSort('relevance');
    setNotes('');
    setAddError('');
    setSearchError('');
    setResults([]);
    setTotal(0);
    setSearched(false);
    setAddOpen(true);
    void runSearch({
      q: '',
      skills: '',
      location: '',
      min_experience: '',
      sort: 'relevance',
    });
  };

  const submitSearch = (e: FormEvent) => {
    e.preventDefault();
    void runSearch();
  };

  /** Add a ranked candidate by their profile id. */
  const submitAdd = async (row: CandidateRow) => {
    if (!selected) return;
    setAddingId(row.profile_id);
    setAddError('');
    try {
      await apiPost(endpoints.rosters.members(selected), {
        jobseeker_id: row.profile_id,
        notes: notes.trim() || null,
      });
      setMsg({ ok: true, text: `${row.name} was added to the roster.` });
      setNotes('');
      members.refetch();
    } catch (err) {
      setAddError(err instanceof ApiRequestError ? err.message : 'Could not add the candidate.');
    } finally {
      setAddingId(null);
    }
  };

  const submitRemoveMember = async () => {
    if (!selected || !removeMemberId) return;
    setRemoveMemberBusy(true);
    setRemoveMemberError('');
    try {
      await apiDelete(endpoints.rosters.member(selected, removeMemberId));
      setRemoveMemberId(null);
      setMsg({ ok: true, text: 'Candidate removed from the roster.' });
      members.refetch();
    } catch (err) {
      setRemoveMemberError(
        err instanceof ApiRequestError ? err.message : 'Could not remove the candidate.',
      );
    } finally {
      setRemoveMemberBusy(false);
    }
  };

  const submitRemoveRoster = async () => {
    if (!removeRoster) return;
    setRemoveRosterBusy(true);
    setRemoveRosterError('');
    try {
      await apiDelete(endpoints.rosters.byId(removeRoster.id));
      if (selected === removeRoster.id) setSelected(null);
      setRemoveRoster(null);
      setMsg({ ok: true, text: 'Roster deleted.' });
      rosters.refetch();
    } catch (err) {
      setRemoveRosterError(
        err instanceof ApiRequestError ? err.message : 'Could not delete the roster.',
      );
    } finally {
      setRemoveRosterBusy(false);
    }
  };

  if (companyLoading) {
    return (
      <div className="card flex items-center gap-3 text-sm text-slate-500">
        <Spinner /> Loading rosters…
      </div>
    );
  }

  const header = (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Talent roster</h1>
        <p className="mt-1 text-sm text-slate-500">
          {company
            ? `Keep promising candidates close, ${company.name}.`
            : 'Create a company to build rosters.'}
        </p>
      </div>
      {company && <Button onClick={openCreate}>New roster</Button>}
    </header>
  );

  if (companyError) {
    return (
      <div className="space-y-6">
        {header}
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {companyError}
        </div>
      </div>
    );
  }

  if (!company) {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState
          icon={<NavIcon name="users" className="h-10 w-10" />}
          title="No company yet"
          description="Rosters belong to a company profile. Create yours first."
        />
      </div>
    );
  }

  const selectedRoster = rosters.data.find((row) => row.id === selected) ?? null;
  const memberIds = new Set(members.data.map((member) => member.jobseeker_id));

  return (
    <div className="space-y-6">
      {header}

      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-sm ${
            msg.ok
              ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
              : 'border-red-200 bg-red-50 text-red-700'
          }`}
        >
          {msg.text}
        </div>
      )}

      {rosters.loading ? (
        <div className="card flex items-center gap-3 text-sm text-slate-500">
          <Spinner /> Loading rosters…
        </div>
      ) : rosters.error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {rosters.error}
        </div>
      ) : rosters.data.length === 0 ? (
        <EmptyState
          icon={<NavIcon name="users" className="h-10 w-10" />}
          title="No rosters yet"
          description="Group candidates by skill, seniority or the role you keep hiring for."
          action={<Button onClick={openCreate}>Create a roster</Button>}
        />
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {rosters.data.map((roster, index) => (
            <li
              key={roster.id}
              style={{ '--mk-delay': `${Math.min(index, 8) * 60}ms` } as React.CSSProperties}
            >
              <button
                type="button"
                onClick={() => setSelected(roster.id)}
                className={`card lift mk-rise flex h-full w-full flex-col items-start gap-2 text-left ${
                  selected === roster.id
                    ? 'ring-2 ring-brand-500'
                    : 'ring-1 ring-transparent hover:bg-slate-50'
                }`}
              >
                <span className="flex w-full items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900">{roster.name}</span>
                  {selected === roster.id && <Badge tone="blue">Open</Badge>}
                </span>
                <span className="line-clamp-2 text-sm text-slate-500">
                  {roster.description || 'No description'}
                </span>
                <span className="mt-auto text-xs text-slate-400">
                  Created {formatDate(roster.created_at)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Selected roster detail */}
      {selectedRoster && (
        <section
          className="card lift mk-rise"
          style={{ '--mk-delay': '60ms' } as React.CSSProperties}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-slate-900">{selectedRoster.name}</h2>
              <p className="text-sm text-slate-500">
                {members.data.length} candidate{members.data.length === 1 ? '' : 's'} on this
                roster
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={openAdd}>
                Add candidate
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSelected(null)}
              >
                Close roster
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setRemoveRosterError('');
                  setRemoveRoster(selectedRoster);
                }}
              >
                Delete roster
              </Button>
            </div>
          </div>

          <div className="mt-4 border-t border-slate-100 pt-4">
            {members.loading ? (
              <div className="flex items-center gap-3 text-sm text-slate-500">
                <Spinner /> Loading candidates…
              </div>
            ) : members.error ? (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
                {members.error}
              </div>
            ) : members.data.length === 0 ? (
              <p className="text-sm text-slate-500">
                No candidates on this roster yet. Search the talent pool to start the
                shortlist.
              </p>
            ) : (
              <ul className="space-y-3">
                {members.data.map((member, index) => (
                  <li
                    key={member.jobseeker_id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3"
                    style={{ '--mk-delay': `${Math.min(index, 8) * 60}ms` } as React.CSSProperties}
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      {member.profile_photo_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={member.profile_photo_url}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-full object-cover"
                        />
                      ) : (
                        <span
                          aria-hidden
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-sm font-bold text-brand-700"
                        >
                          {(member.name ?? '?').charAt(0).toUpperCase()}
                        </span>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900">
                          {member.name ?? shortId(member.jobseeker_id)}
                        </p>
                        {member.headline && (
                          <p className="mt-0.5 truncate text-sm text-slate-600">
                            {member.headline}
                          </p>
                        )}
                        <p className="mt-0.5 text-sm text-slate-600">
                          {member.notes || 'No notes for this candidate.'}
                        </p>
                        {member.added_by && (
                          <p className="mt-1 text-xs text-slate-400">
                            Added by {shortId(member.added_by)}
                          </p>
                        )}
                      </div>
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setRemoveMemberError('');
                        setRemoveMemberId(member.jobseeker_id);
                      }}
                    >
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}

      {/* Create roster */}
      <Modal
        open={createOpen}
        title="New roster"
        onClose={() => setCreateOpen(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button type="submit" form="roster-create-form" loading={creating}>
              Create roster
            </Button>
          </>
        }
      >
        <form id="roster-create-form" onSubmit={submitCreate} className="space-y-4" noValidate>
          <Field label="Roster name" required htmlFor="r-name">
            <Input
              id="r-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Frontend shortlist"
            />
          </Field>
          <Field label="Description" hint="Optional." htmlFor="r-desc">
            <Textarea
              id="r-desc"
              rows={3}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </Field>
          {createError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {createError}
            </div>
          )}
        </form>
      </Modal>

      {/* Add member: ranked candidate search */}
      <Modal
        open={addOpen}
        title="Add candidate to roster"
        onClose={() => setAddOpen(false)}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setAddOpen(false)}>
            Close
          </Button>
        }
      >
        <div className="space-y-4">
          <form onSubmit={submitSearch} className="grid gap-3 sm:grid-cols-2" noValidate>
            <div className="sm:col-span-2">
              <Field label="Search" htmlFor="cs-q">
                <Input
                  id="cs-q"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Name, headline or skill"
                />
              </Field>
            </div>
            <Field
              label="Skills"
              hint="Comma-separated. A candidate must hold all of them."
              htmlFor="cs-skills"
            >
              <Input
                id="cs-skills"
                value={skills}
                onChange={(e) => setSkills(e.target.value)}
                placeholder="react, typescript"
              />
            </Field>
            <Field label="Location" hint="Exact city match." htmlFor="cs-loc">
              <Input
                id="cs-loc"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
                placeholder="Kathmandu"
              />
            </Field>
            <Field label="Minimum experience" hint="Years." htmlFor="cs-exp">
              <Input
                id="cs-exp"
                type="number"
                min={0}
                max={50}
                value={minExp}
                onChange={(e) => setMinExp(e.target.value)}
                placeholder="3"
              />
            </Field>
            <Field label="Sort by" htmlFor="cs-sort">
              <Select
                id="cs-sort"
                value={sort}
                onChange={(e) => setSort(e.target.value as CandidateSort)}
              >
                <option value="relevance">Relevance</option>
                <option value="experience">Experience</option>
                <option value="recent">Recently updated</option>
              </Select>
            </Field>
            <div className="flex items-center gap-3 sm:col-span-2">
              <Button type="submit" variant="secondary" loading={searching}>
                Search candidates
              </Button>
              {searched && !searching && (
                <span className="text-xs text-slate-400">
                  {total} match{total === 1 ? '' : 'es'}
                </span>
              )}
            </div>
          </form>

          <Field
            label="Notes"
            hint="Optional. Attached to the next candidate you add."
            htmlFor="cs-notes"
          >
            <Textarea
              id="cs-notes"
              rows={2}
              maxLength={2000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Field>

          {searchError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {searchError}
            </div>
          )}
          {addError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {addError}
            </div>
          )}

          <div className="max-h-[24rem] overflow-y-auto rounded-xl border border-slate-100">
            {searching ? (
              <div className="flex items-center gap-3 px-4 py-6 text-sm text-slate-500">
                <Spinner /> Searching the talent pool…
              </div>
            ) : results.length === 0 ? (
              <p className="px-4 py-6 text-sm text-slate-500">
                {searched
                  ? 'No candidates match these filters. Widen the search and try again.'
                  : 'Run a search to see ranked candidates.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {results.map((row, index) => {
                  const matched = new Set(
                    row.matched_skills.map((skill) => skill.toLowerCase()),
                  );
                  const onRoster =
                    memberIds.has(row.profile_id) || addingId === row.profile_id;
                  const education = educationLabel(row.education_level);
                  return (
                    <li
                      key={row.profile_id}
                      className="flex flex-wrap items-start gap-3 px-4 py-3"
                      style={
                        { '--mk-delay': `${Math.min(index, 8) * 40}ms` } as React.CSSProperties
                      }
                    >
                      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                        <div className="flex flex-wrap items-baseline gap-x-2">
                          <span className="text-sm font-bold text-slate-900">{row.name}</span>
                          <span className="text-xs text-slate-400">{row.email}</span>
                        </div>
                        {row.headline && (
                          <p className="text-sm text-slate-600">{row.headline}</p>
                        )}
                        <p className="text-xs text-slate-400">
                          {[row.city, `${row.years_experience} yr experience`, education]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                        {row.skills.length > 0 && (
                          <ul className="flex flex-wrap gap-1.5">
                            {row.skills.map((skill) => (
                              <li key={skill}>
                                <Badge tone={matched.has(skill.toLowerCase()) ? 'green' : 'slate'}>
                                  {skill}
                                </Badge>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                      <div className="w-20 shrink-0 text-right">
                        <p className="text-xs text-slate-400">Fit score</p>
                        <p className="text-sm font-bold text-slate-900">
                          {row.relevance_score}
                        </p>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="mk-bar h-full rounded-full bg-brand-500"
                            style={
                              {
                                width: `${row.relevance_score}%`,
                                '--mk-delay': `${Math.min(index, 8) * 40}ms`,
                              } as React.CSSProperties
                            }
                          />
                        </div>
                      </div>
                      <div className="shrink-0">
                        <Button
                          size="sm"
                          variant={onRoster ? 'secondary' : 'primary'}
                          disabled={onRoster}
                          loading={addingId === row.profile_id}
                          onClick={() => void submitAdd(row)}
                        >
                          {onRoster ? 'On roster' : 'Add'}
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </Modal>

      {/* Remove member */}
      <Modal
        open={removeMemberId !== null}
        title="Remove candidate"
        onClose={() => setRemoveMemberId(null)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoveMemberId(null)} disabled={removeMemberBusy}>
              Keep candidate
            </Button>
            <Button
              variant="danger"
              type="submit"
              form="roster-member-remove-form"
              loading={removeMemberBusy}
            >
              Remove candidate
            </Button>
          </>
        }
      >
        <form
          id="roster-member-remove-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submitRemoveMember();
          }}
          className="space-y-3"
        >
          <p className="text-sm text-slate-600">
            This candidate will be removed from{' '}
            <span className="font-semibold text-slate-800">{selectedRoster?.name}</span>. They
            stay in the pipeline if they already applied.
          </p>
          {removeMemberError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {removeMemberError}
            </div>
          )}
        </form>
      </Modal>

      {/* Delete roster */}
      <Modal
        open={removeRoster !== null}
        title="Delete roster"
        onClose={() => setRemoveRoster(null)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setRemoveRoster(null)} disabled={removeRosterBusy}>
              Keep roster
            </Button>
            <Button
              variant="danger"
              type="submit"
              form="roster-remove-form"
              loading={removeRosterBusy}
            >
              Delete roster
            </Button>
          </>
        }
      >
        <form
          id="roster-remove-form"
          onSubmit={(e) => {
            e.preventDefault();
            void submitRemoveRoster();
          }}
          className="space-y-3"
        >
          <p className="text-sm text-slate-600">
            <span className="font-semibold text-slate-800">{removeRoster?.name}</span> and its{' '}
            {members.data.length} member{members.data.length === 1 ? '' : 's'} will be removed.
          </p>
          {removeRosterError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {removeRosterError}
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
