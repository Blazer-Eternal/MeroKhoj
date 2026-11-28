'use client';

/**
 * Employer job postings — create drafts, edit them (including the required
 * skills list), move them through the workflow and keep the board tidy.
 *
 *   GET    /companies/:id/jobs?status=&perPage=  company-scoped, any status
 *   POST   /jobs                                 create (always starts DRAFT)
 *   PATCH  /jobs/:id                             edit fields (title locked once published)
 *   GET    /jobs/:id/skills                      current skills + importance
 *   PUT    /jobs/:id/skills                      replace the skills list
 *   GET    /jobs/:id/questions                   screening questions (options embedded)
 *   POST   /jobs/:id/questions                   add a question (locked once applied)
 *   DELETE /questions/:id                        remove a question
 *   PATCH  /jobs/:id/status                      workflow transitions
 *   DELETE /jobs/:id                             drafts only
 *
 * Publishing requires a VERIFIED company, so an unverified account gets the
 * backend conflict message in the modal instead of a silent failure.
 */
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { useCompany } from '@/hooks/use-company';
import { useApiList } from '@/hooks/use-api-list';
import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  ApiRequestError,
} from '@/services/api-client';
import { endpoints, withQuery } from '@/services/api-endpoints';
import {
  Button,
  Badge,
  StatusBadge,
  Spinner,
  EmptyState,
  Field,
  Input,
  Select,
  Textarea,
  Modal,
} from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';
import {
  EmploymentType,
  ExperienceLevel,
  JobSkillImportance,
  JobStatus,
  QuestionType,
} from '@/enums';
import { formatDate, humanize } from '@/utils/format';
import type { Job, Skill } from '@/types';

/** One selectable option on a choice-type screening question. */
interface QuestionOption {
  id: string;
  question_id: string;
  option_text: string;
  position: number;
}

/** A screening question as GET /jobs/:id/questions returns it (options embedded). */
interface ScreeningQuestion {
  id: string;
  job_id: string;
  question_text: string;
  question_type: QuestionType;
  is_required: boolean;
  position: number;
  options: QuestionOption[];
}

/** Choice types need an option list; the others must not have one. */
const CHOICE_TYPES: QuestionType[] = [
  QuestionType.SINGLE_CHOICE,
  QuestionType.MULTI_CHOICE,
];

/** Mirrors JOB_STATUS_TRANSITIONS from the backend job workflow. */
const NEXT_JOB_STATUSES: Record<JobStatus, JobStatus[]> = {
  [JobStatus.DRAFT]: [JobStatus.PENDING_REVIEW, JobStatus.CANCELLED],
  [JobStatus.PENDING_REVIEW]: [JobStatus.PUBLISHED, JobStatus.CANCELLED],
  [JobStatus.PUBLISHED]: [JobStatus.PAUSED, JobStatus.CLOSED, JobStatus.CANCELLED],
  [JobStatus.PAUSED]: [JobStatus.PUBLISHED, JobStatus.CLOSED, JobStatus.CANCELLED],
  [JobStatus.CLOSED]: [],
  [JobStatus.CANCELLED]: [],
};

const TABS: Array<JobStatus | 'ALL'> = [
  'ALL',
  JobStatus.PUBLISHED,
  JobStatus.PENDING_REVIEW,
  JobStatus.DRAFT,
  JobStatus.PAUSED,
  JobStatus.CLOSED,
  JobStatus.CANCELLED,
];

interface JobForm {
  title: string;
  description: string;
  employment_type: string;
  experience_level: string;
  salary_min: string;
  salary_max: string;
  location: string;
  vacancies: string;
  application_deadline: string;
}

const EMPTY_JOB_FORM: JobForm = {
  title: '',
  description: '',
  employment_type: EmploymentType.FULL_TIME,
  experience_level: '',
  salary_min: '',
  salary_max: '',
  location: '',
  vacancies: '1',
  application_deadline: '',
};

export default function EmployerJobsPage() {
  const { company, loading: companyLoading, error: companyError } = useCompany();
  const companyId = company?.id ?? null;

  const [status, setStatus] = useState<JobStatus | 'ALL'>('ALL');
  const jobs = useApiList<Job>(
    companyId
      ? withQuery(endpoints.companies.jobs(companyId), {
          status: status === 'ALL' ? undefined : status,
          perPage: 100,
        })
      : null,
  );

  // Create modal
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState<JobForm>(EMPTY_JOB_FORM);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  // Edit modal (fields + required-skills list)
  const [editTarget, setEditTarget] = useState<Job | null>(null);
  const [editForm, setEditForm] = useState<JobForm>(EMPTY_JOB_FORM);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const [editSkills, setEditSkills] = useState<
    Array<{ skill_id: string; name: string; importance: JobSkillImportance }>
  >([]);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [skillQuery, setSkillQuery] = useState('');
  const [skillHits, setSkillHits] = useState<Skill[]>([]);
  const [skillSearching, setSkillSearching] = useState(false);
  const [skillError, setSkillError] = useState('');

  // Screening questions modal
  const [questionsTarget, setQuestionsTarget] = useState<Job | null>(null);
  const [jobQuestions, setJobQuestions] = useState<ScreeningQuestion[]>([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionsError, setQuestionsError] = useState('');
  const [qText, setQText] = useState('');
  const [qType, setQType] = useState<QuestionType>(QuestionType.TEXT);
  const [qRequired, setQRequired] = useState(true);
  const [qOptions, setQOptions] = useState('');
  const [addingQuestion, setAddingQuestion] = useState(false);
  const [addError, setAddError] = useState('');
  const [deletingQuestionId, setDeletingQuestionId] = useState<string | null>(null);
  const [deleteQuestionError, setDeleteQuestionError] = useState('');

  // Status modal
  const [statusTarget, setStatusTarget] = useState<Job | null>(null);
  const [nextStatus, setNextStatus] = useState<JobStatus>(JobStatus.PENDING_REVIEW);
  const [statusSaving, setStatusSaving] = useState(false);
  const [statusError, setStatusError] = useState('');

  // Delete modal
  const [deleteTarget, setDeleteTarget] = useState<Job | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const openCreate = () => {
    setForm(EMPTY_JOB_FORM);
    setCreateError('');
    setCreateOpen(true);
  };

  const submitCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!companyId) return;
    const checked = validateJobForm(form, false);
    if ('error' in checked) {
      setCreateError(checked.error);
      return;
    }

    setCreating(true);
    setCreateError('');
    try {
      await apiPost(endpoints.jobs.create, {
        company_id: companyId,
        ...checked.payload,
        salary_currency: 'NPR',
      });
      setCreateOpen(false);
      setMsg({
        ok: true,
        text: 'Draft created. Send it to review when the description is ready.',
      });
      jobs.refetch();
    } catch (err) {
      setCreateError(err instanceof ApiRequestError ? err.message : 'Could not create the job.');
    } finally {
      setCreating(false);
    }
  };

  /**
   * Validate the shared job form. Returns the payload on success, or the
   * message to show. `published` drops the title (locked by the backend).
   */
  const validateJobForm = (
    source: JobForm,
    published: boolean,
  ): { payload: Record<string, unknown> } | { error: string } => {
    const title = source.title.trim();
    const description = source.description.trim();
    if (!published && title.length < 3) {
      return { error: 'Title must be at least 3 characters.' };
    }
    if (description.length < 20) {
      return { error: 'Description must be at least 20 characters.' };
    }
    const salaryMin = source.salary_min.trim() ? Number(source.salary_min) : null;
    const salaryMax = source.salary_max.trim() ? Number(source.salary_max) : null;
    if (salaryMin !== null && !Number.isFinite(salaryMin)) {
      return { error: 'Minimum salary must be a number.' };
    }
    if (salaryMax !== null && !Number.isFinite(salaryMax)) {
      return { error: 'Maximum salary must be a number.' };
    }
    if (salaryMin !== null && salaryMax !== null && salaryMax < salaryMin) {
      return { error: 'Maximum salary must be greater than or equal to the minimum.' };
    }
    const vacancies = Number(source.vacancies || '1');
    if (!Number.isInteger(vacancies) || vacancies < 1) {
      return { error: 'Vacancies must be a whole number of at least 1.' };
    }
    const payload: Record<string, unknown> = {
      description,
      employment_type: source.employment_type,
      experience_level: source.experience_level || null,
      salary_min: salaryMin,
      salary_max: salaryMax,
      vacancies,
      location: source.location.trim() || null,
      application_deadline: source.application_deadline || null,
    };
    if (!published) payload.title = title;
    return { payload };
  };

  /** Open the editor prefilled with the job and its current skills. */
  const openEdit = async (job: Job) => {
    setEditTarget(job);
    setEditForm({
      title: job.title,
      description: job.description,
      employment_type: job.employment_type,
      experience_level: job.experience_level ?? '',
      salary_min: job.salary_min === null ? '' : String(job.salary_min),
      salary_max: job.salary_max === null ? '' : String(job.salary_max),
      location: job.location ?? '',
      vacancies: String(job.vacancies),
      application_deadline: job.application_deadline
        ? job.application_deadline.slice(0, 10)
        : '',
    });
    setEditError('');
    setSkillQuery('');
    setSkillHits([]);
    setSkillError('');
    setEditSkills([]);
    setSkillsLoading(true);
    try {
      const res = await apiGet<{ skills: Array<{ skill_id: string; importance: JobSkillImportance; skill?: { name: string } }> }>(
        endpoints.jobs.skills(job.id),
      );
      setEditSkills(
        (res.skills ?? []).map((row) => ({
          skill_id: row.skill_id,
          name: row.skill?.name ?? row.skill_id,
          importance: row.importance,
        })),
      );
    } catch {
      setEditError('Could not load the current skills. You can still edit the job fields.');
    } finally {
      setSkillsLoading(false);
    }
  };

  /** Search the skill catalog for the picker. */
  const searchSkills = async () => {
    const term = skillQuery.trim();
    if (term.length < 2) {
      setSkillError('Type at least 2 characters to search skills.');
      return;
    }
    setSkillSearching(true);
    setSkillError('');
    try {
      const res = await apiGet<{ skills: Skill[] }>(
        withQuery(endpoints.skills.search, { q: term, limit: 10 }),
      );
      setSkillHits(res.skills ?? []);
    } catch (err) {
      setSkillError(err instanceof ApiRequestError ? err.message : 'Skill search failed.');
    } finally {
      setSkillSearching(false);
    }
  };

  const addSkill = (skill: Skill) => {
    if (editSkills.some((row) => row.skill_id === skill.id)) return;
    setEditSkills((prev) => [
      ...prev,
      { skill_id: skill.id, name: skill.name, importance: JobSkillImportance.REQUIRED },
    ]);
    setSkillHits((prev) => prev.filter((row) => row.id !== skill.id));
    setSkillQuery('');
  };

  const removeSkill = (skillId: string) => {
    setEditSkills((prev) => prev.filter((row) => row.skill_id !== skillId));
  };

  const toggleImportance = (skillId: string) => {
    setEditSkills((prev) =>
      prev.map((row) =>
        row.skill_id === skillId
          ? {
              ...row,
              importance:
                row.importance === JobSkillImportance.REQUIRED
                  ? JobSkillImportance.PREFERRED
                  : JobSkillImportance.REQUIRED,
            }
          : row,
      ),
    );
  };

  /** PATCH the job fields, then PUT the (whole) skills list. */
  const submitEdit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    const published = editTarget.status === JobStatus.PUBLISHED;
    const checked = validateJobForm(editForm, published);
    if ('error' in checked) {
      setEditError(checked.error);
      return;
    }
    setSavingEdit(true);
    setEditError('');
    try {
      await apiPatch(endpoints.jobs.byId(editTarget.id), checked.payload);
      await apiPut(endpoints.jobs.setSkills(editTarget.id), {
        skills: editSkills.map((row) => ({ skill_id: row.skill_id, importance: row.importance })),
      });
      setEditTarget(null);
      setMsg({ ok: true, text: 'Job updated.' });
      jobs.refetch();
    } catch (err) {
      setEditError(err instanceof ApiRequestError ? err.message : 'Could not update the job.');
    } finally {
      setSavingEdit(false);
    }
  };

  /** Load a job's screening questions into the builder modal. */
  const openQuestions = async (job: Job) => {
    setQuestionsTarget(job);
    setJobQuestions([]);
    setQuestionsError('');
    setQText('');
    setQType(QuestionType.TEXT);
    setQRequired(true);
    setQOptions('');
    setAddError('');
    setDeleteQuestionError('');
    setQuestionsLoading(true);
    try {
      const res = await apiGet<{ questions: ScreeningQuestion[] }>(
        endpoints.jobs.questions(job.id),
      );
      setJobQuestions(res.questions ?? []);
    } catch (err) {
      setQuestionsError(
        err instanceof ApiRequestError ? err.message : 'Could not load screening questions.',
      );
    } finally {
      setQuestionsLoading(false);
    }
  };

  /** Add one screening question (choice types carry an option list). */
  const submitAddQuestion = async (e: FormEvent) => {
    e.preventDefault();
    if (!questionsTarget) return;
    const text = qText.trim();
    if (!text) {
      setAddError('Write the question first.');
      return;
    }
    const isChoice = CHOICE_TYPES.includes(qType);
    const options = qOptions
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    if (isChoice && options.length === 0) {
      setAddError('Choice questions need at least one option (one per line).');
      return;
    }
    setAddingQuestion(true);
    setAddError('');
    try {
      const created = await apiPost<{ question: ScreeningQuestion }>(
        endpoints.jobs.questions(questionsTarget.id),
        {
          question_text: text,
          question_type: qType,
          is_required: qRequired,
          ...(isChoice ? { options } : {}),
        },
      );
      setJobQuestions((prev) =>
        [...prev, created.question].sort((a, b) => a.position - b.position),
      );
      setQText('');
      setQOptions('');
      setQRequired(true);
    } catch (err) {
      setAddError(err instanceof ApiRequestError ? err.message : 'Could not add the question.');
    } finally {
      setAddingQuestion(false);
    }
  };

  /** Remove a question (the backend locks this once applications exist). */
  const submitDeleteQuestion = async (questionId: string) => {
    setDeletingQuestionId(questionId);
    setDeleteQuestionError('');
    try {
      await apiDelete(endpoints.jobs.question(questionId));
      setJobQuestions((prev) => prev.filter((row) => row.id !== questionId));
    } catch (err) {
      setDeleteQuestionError(
        err instanceof ApiRequestError ? err.message : 'Could not delete the question.',
      );
    } finally {
      setDeletingQuestionId(null);
    }
  };

  const openStatus = (job: Job) => {
    const options = NEXT_JOB_STATUSES[job.status];
    setStatusTarget(job);
    setNextStatus(options[0] ?? JobStatus.CANCELLED);
    setStatusError('');
  };

  const submitStatus = async (e: FormEvent) => {
    e.preventDefault();
    if (!statusTarget) return;
    if (nextStatus === statusTarget.status) {
      setStatusError('Pick a different status.');
      return;
    }
    setStatusSaving(true);
    setStatusError('');
    try {
      await apiPatch(endpoints.jobs.status(statusTarget.id), { status: nextStatus });
      setStatusTarget(null);
      setMsg({ ok: true, text: `Job moved to ${humanize(nextStatus)}.` });
      jobs.refetch();
    } catch (err) {
      setStatusError(err instanceof ApiRequestError ? err.message : 'Could not change the status.');
    } finally {
      setStatusSaving(false);
    }
  };

  const submitDelete = async (e: FormEvent) => {
    e.preventDefault();
    if (!deleteTarget) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await apiDelete(endpoints.jobs.byId(deleteTarget.id));
      setDeleteTarget(null);
      setMsg({ ok: true, text: 'Draft deleted.' });
      jobs.refetch();
    } catch (err) {
      setDeleteError(err instanceof ApiRequestError ? err.message : 'Could not delete the job.');
    } finally {
      setDeleting(false);
    }
  };

  if (companyLoading) {
    return (
      <div className="card flex items-center gap-3 text-sm text-slate-500">
        <Spinner /> Loading jobs…
      </div>
    );
  }

  const header = (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Jobs</h1>
        <p className="mt-1 text-sm text-slate-500">
          {company
            ? `${jobs.data.length} posting${jobs.data.length === 1 ? '' : 's'} for ${company.name}.`
            : 'Create a company to start posting jobs.'}
        </p>
      </div>
      {company && <Button onClick={openCreate}>New job</Button>}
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
          icon={<NavIcon name="briefcase" className="h-10 w-10" />}
          title="No company yet"
          description="Jobs belong to a company profile. Create yours on the company page first."
        />
      </div>
    );
  }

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

      {/* Status tabs */}
      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatus(tab)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold transition-colors ${
              status === tab
                ? 'bg-brand-600 text-white shadow-sm'
                : 'bg-white text-slate-600 ring-1 ring-inset ring-slate-200 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            {tab === 'ALL' ? 'All' : humanize(tab)}
          </button>
        ))}
      </div>

      {jobs.loading ? (
        <div className="card flex items-center gap-3 text-sm text-slate-500">
          <Spinner /> Loading jobs…
        </div>
      ) : jobs.error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {jobs.error}
        </div>
      ) : jobs.data.length === 0 ? (
        <EmptyState
          icon={<NavIcon name="briefcase" className="h-10 w-10" />}
          title={status === 'ALL' ? 'No jobs yet' : `No ${humanize(status).toLowerCase()} jobs`}
          description={
            status === 'ALL'
              ? 'Create a draft, send it to review and it goes live once approved.'
              : 'Jobs move into this status as you and the moderators act on them.'
          }
          action={
            status === 'ALL' ? (
              <Button onClick={openCreate}>Create a job</Button>
            ) : (
              <Button variant="secondary" onClick={() => setStatus('ALL')}>
                Show all jobs
              </Button>
            )
          }
        />
      ) : (
        <ul className="space-y-4">
          {jobs.data.map((job, index) => {
            const options = NEXT_JOB_STATUSES[job.status];
            return (
              <li
                key={job.id}
                className="card lift mk-rise"
                style={{ '--mk-delay': `${Math.min(index, 8) * 60}ms` } as React.CSSProperties}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-slate-900">{job.title}</p>
                      <StatusBadge kind="job" value={job.status} />
                      <Badge tone="slate">{humanize(job.employment_type)}</Badge>
                    </div>
                    <p className="mt-1 text-sm text-slate-500">
                      {job.location ?? 'Remote'} · {job.vacancies} open{' '}
                      {job.vacancies === 1 ? 'vacancy' : 'vacancies'}
                      {job.experience_level ? ` · ${humanize(job.experience_level)} level` : ''}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {job.published_at
                        ? `Published ${formatDate(job.published_at)}`
                        : `Created ${formatDate(job.created_at)}`}
                      {job.application_deadline
                        ? ` · deadline ${formatDate(job.application_deadline)}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <Link href={`/jobs/${job.id}`} className="btn-secondary px-3 py-1.5 text-xs">
                      View
                    </Link>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={
                        job.status === JobStatus.CLOSED || job.status === JobStatus.CANCELLED
                      }
                      title={
                        job.status === JobStatus.CLOSED || job.status === JobStatus.CANCELLED
                          ? 'A closed or cancelled job can no longer be edited'
                          : 'Edit job details and required skills'
                      }
                      onClick={() => void openEdit(job)}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      title="Screening questions applicants answer before you review them"
                      onClick={() => void openQuestions(job)}
                    >
                      Questions
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={options.length === 0}
                      title={
                        options.length > 0
                          ? 'Change job status'
                          : 'This job is in a terminal state'
                      }
                      onClick={() => openStatus(job)}
                    >
                      Change status
                    </Button>
                    {job.status === JobStatus.DRAFT && (
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          setDeleteError('');
                          setDeleteTarget(job);
                        }}
                      >
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Create modal */}
      <Modal
        open={createOpen}
        title="Create a job"
        onClose={() => setCreateOpen(false)}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={creating}>
              Cancel
            </Button>
            <Button type="submit" form="job-create-form" loading={creating}>
              Save draft
            </Button>
          </>
        }
      >
        <form id="job-create-form" onSubmit={submitCreate} className="space-y-4" noValidate>
          <p className="text-sm text-slate-600">
            New jobs start as a draft. Send it to review from the status menu when you are
            ready to publish.
          </p>
          <Field label="Title" required htmlFor="j-title">
            <Input
              id="j-title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="Senior Frontend Engineer"
            />
          </Field>
          <Field
            label="Description"
            required
            hint="At least 20 characters. Duties, stack and what a good week looks like."
            htmlFor="j-desc"
          >
            <Textarea
              id="j-desc"
              rows={6}
              maxLength={20000}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Employment type" required htmlFor="j-type">
              <Select
                id="j-type"
                value={form.employment_type}
                onChange={(e) => setForm({ ...form, employment_type: e.target.value })}
              >
                {Object.values(EmploymentType).map((value) => (
                  <option key={value} value={value}>
                    {humanize(value)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Experience level" htmlFor="j-level">
              <Select
                id="j-level"
                value={form.experience_level}
                onChange={(e) => setForm({ ...form, experience_level: e.target.value })}
              >
                <option value="">Not set</option>
                {Object.values(ExperienceLevel).map((value) => (
                  <option key={value} value={value}>
                    {humanize(value)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Minimum salary" htmlFor="j-min">
              <Input
                id="j-min"
                type="number"
                min={0}
                placeholder="40000"
                value={form.salary_min}
                onChange={(e) => setForm({ ...form, salary_min: e.target.value })}
              />
            </Field>
            <Field label="Maximum salary" htmlFor="j-max">
              <Input
                id="j-max"
                type="number"
                min={0}
                placeholder="70000"
                value={form.salary_max}
                onChange={(e) => setForm({ ...form, salary_max: e.target.value })}
              />
            </Field>
            <Field label="Location" htmlFor="j-loc">
              <Input
                id="j-loc"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                placeholder="Kathmandu or Remote"
              />
            </Field>
            <Field label="Vacancies" required htmlFor="j-vac">
              <Input
                id="j-vac"
                type="number"
                min={1}
                step={1}
                value={form.vacancies}
                onChange={(e) => setForm({ ...form, vacancies: e.target.value })}
              />
            </Field>
            <Field label="Application deadline" hint="Optional." htmlFor="j-deadline">
              <Input
                id="j-deadline"
                type="date"
                value={form.application_deadline}
                onChange={(e) => setForm({ ...form, application_deadline: e.target.value })}
              />
            </Field>
          </div>
          {createError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {createError}
            </div>
          )}
        </form>
      </Modal>

      {/* Edit modal (fields + skills) */}
      <Modal
        open={editTarget !== null}
        title="Edit job"
        onClose={() => setEditTarget(null)}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditTarget(null)} disabled={savingEdit}>
              Cancel
            </Button>
            <Button type="submit" form="job-edit-form" loading={savingEdit}>
              Save changes
            </Button>
          </>
        }
      >
        <form id="job-edit-form" onSubmit={submitEdit} className="space-y-4" noValidate>
          {editTarget?.status === JobStatus.PUBLISHED && (
            <p className="text-sm text-slate-600">
              This job is live, so the title is locked. Everything else, including the
              required skills, can still change.
            </p>
          )}
          <Field
            label="Title"
            required={editTarget?.status !== JobStatus.PUBLISHED}
            htmlFor="je-title"
          >
            <Input
              id="je-title"
              value={editForm.title}
              disabled={editTarget?.status === JobStatus.PUBLISHED}
              onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
              placeholder="Senior Frontend Engineer"
            />
          </Field>
          <Field
            label="Description"
            required
            hint="At least 20 characters. Duties, stack and what a good week looks like."
            htmlFor="je-desc"
          >
            <Textarea
              id="je-desc"
              rows={6}
              maxLength={20000}
              value={editForm.description}
              onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
            />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Employment type" required htmlFor="je-type">
              <Select
                id="je-type"
                value={editForm.employment_type}
                onChange={(e) => setEditForm({ ...editForm, employment_type: e.target.value })}
              >
                {Object.values(EmploymentType).map((value) => (
                  <option key={value} value={value}>
                    {humanize(value)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Experience level" htmlFor="je-level">
              <Select
                id="je-level"
                value={editForm.experience_level}
                onChange={(e) => setEditForm({ ...editForm, experience_level: e.target.value })}
              >
                <option value="">Not set</option>
                {Object.values(ExperienceLevel).map((value) => (
                  <option key={value} value={value}>
                    {humanize(value)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Minimum salary" htmlFor="je-min">
              <Input
                id="je-min"
                type="number"
                min={0}
                placeholder="40000"
                value={editForm.salary_min}
                onChange={(e) => setEditForm({ ...editForm, salary_min: e.target.value })}
              />
            </Field>
            <Field label="Maximum salary" htmlFor="je-max">
              <Input
                id="je-max"
                type="number"
                min={0}
                placeholder="70000"
                value={editForm.salary_max}
                onChange={(e) => setEditForm({ ...editForm, salary_max: e.target.value })}
              />
            </Field>
            <Field label="Location" htmlFor="je-loc">
              <Input
                id="je-loc"
                value={editForm.location}
                onChange={(e) => setEditForm({ ...editForm, location: e.target.value })}
                placeholder="Kathmandu or Remote"
              />
            </Field>
            <Field label="Vacancies" required htmlFor="je-vac">
              <Input
                id="je-vac"
                type="number"
                min={1}
                step={1}
                value={editForm.vacancies}
                onChange={(e) => setEditForm({ ...editForm, vacancies: e.target.value })}
              />
            </Field>
            <Field label="Application deadline" hint="Optional." htmlFor="je-deadline">
              <Input
                id="je-deadline"
                type="date"
                value={editForm.application_deadline}
                onChange={(e) =>
                  setEditForm({ ...editForm, application_deadline: e.target.value })
                }
              />
            </Field>
          </div>

          {/* Required skills */}
          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-sm font-semibold text-slate-800">Required skills</h3>
            <p className="mt-0.5 text-xs text-slate-400">
              Used by the match score and semantic search. Click a skill to flip it between
              required and preferred.
            </p>
            {skillsLoading ? (
              <div className="mt-3 flex items-center gap-2 text-sm text-slate-500">
                <Spinner /> Loading skills…
              </div>
            ) : editSkills.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No skills yet. Search the catalog below to add some.
              </p>
            ) : (
              <ul className="mt-3 flex flex-wrap gap-2">
                {editSkills.map((row) => (
                  <li key={row.skill_id}>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-3 pr-1.5 text-sm text-slate-700 ring-1 ring-inset ring-slate-200">
                      {row.name}
                      <button
                        type="button"
                        onClick={() => toggleImportance(row.skill_id)}
                        title="Toggle required / preferred"
                      >
                        <Badge tone={row.importance === JobSkillImportance.REQUIRED ? 'blue' : 'amber'}>
                          {row.importance === JobSkillImportance.REQUIRED ? 'Required' : 'Preferred'}
                        </Badge>
                      </button>
                      <button
                        type="button"
                        onClick={() => removeSkill(row.skill_id)}
                        aria-label={`Remove ${row.name}`}
                        className="rounded-full p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                      >
                        <NavIcon name="close" className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-3 flex items-end gap-2">
              <div className="flex-1">
                <Field label="Add a skill" htmlFor="je-skill">
                  <Input
                    id="je-skill"
                    value={skillQuery}
                    onChange={(e) => setSkillQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void searchSkills();
                      }
                    }}
                    placeholder="React, SQL, Figma…"
                  />
                </Field>
              </div>
              <Button
                variant="secondary"
                loading={skillSearching}
                onClick={() => void searchSkills()}
              >
                Search
              </Button>
            </div>
            {skillError && (
              <p className="mt-2 text-xs font-medium text-red-600">{skillError}</p>
            )}
            {skillHits.length > 0 && (
              <ul className="mt-2 space-y-1">
                {skillHits.map((skill) => (
                  <li
                    key={skill.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 px-3 py-2"
                  >
                    <span className="text-sm text-slate-700">{skill.name}</span>
                    <Button size="sm" variant="secondary" onClick={() => addSkill(skill)}>
                      Add
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {editError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {editError}
            </div>
          )}
        </form>
      </Modal>

      {/* Screening questions builder */}
      <Modal
        open={questionsTarget !== null}
        title="Screening questions"
        onClose={() => setQuestionsTarget(null)}
        size="lg"
        footer={
          <Button variant="secondary" onClick={() => setQuestionsTarget(null)}>
            Close
          </Button>
        }
      >
        <div className="space-y-4">
          <div>
            <p className="text-sm text-slate-600">
              <span className="font-semibold text-slate-800">{questionsTarget?.title}</span>{' '}
              asks these before you review an application.
            </p>
            <p className="mt-0.5 text-xs text-slate-400">
              Questions lock once the first application arrives, so existing answers stay
              coherent.
            </p>
          </div>

          {questionsLoading ? (
            <div className="flex items-center gap-3 text-sm text-slate-500">
              <Spinner /> Loading questions…
            </div>
          ) : questionsError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {questionsError}
            </div>
          ) : jobQuestions.length === 0 ? (
            <p className="text-sm text-slate-500">
              No screening questions yet. Add the first one below.
            </p>
          ) : (
            <ol className="space-y-2">
              {jobQuestions.map((question, index) => (
                <li
                  key={question.id}
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 px-4 py-3"
                  style={{ '--mk-delay': `${Math.min(index, 8) * 60}ms` } as React.CSSProperties}
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold text-slate-800">
                        {question.question_text}
                      </span>
                      <Badge tone="slate">{humanize(question.question_type)}</Badge>
                      {question.is_required ? (
                        <Badge tone="red">Required</Badge>
                      ) : (
                        <Badge tone="amber">Optional</Badge>
                      )}
                    </div>
                    {question.options.length > 0 && (
                      <ul className="mt-1.5 flex flex-wrap gap-1.5">
                        {question.options.map((option) => (
                          <li key={option.id}>
                            <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                              {option.option_text}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={deletingQuestionId === question.id}
                    onClick={() => void submitDeleteQuestion(question.id)}
                  >
                    Remove
                  </Button>
                </li>
              ))}
            </ol>
          )}

          {deleteQuestionError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {deleteQuestionError}
            </div>
          )}

          {/* Add question */}
          <form
            id="job-question-form"
            onSubmit={submitAddQuestion}
            className="space-y-3 border-t border-slate-100 pt-4"
            noValidate
          >
            <h3 className="text-sm font-semibold text-slate-800">Add a question</h3>
            <Field label="Question" required htmlFor="jq-text">
              <Input
                id="jq-text"
                value={qText}
                maxLength={2000}
                onChange={(e) => setQText(e.target.value)}
                placeholder="How many years of React experience do you have?"
              />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Answer type" required htmlFor="jq-type">
                <Select
                  id="jq-type"
                  value={qType}
                  onChange={(e) => setQType(e.target.value as QuestionType)}
                >
                  {Object.values(QuestionType).map((value) => (
                    <option key={value} value={value}>
                      {humanize(value)}
                    </option>
                  ))}
                </Select>
              </Field>
              <label className="flex h-full items-center gap-2 self-end pb-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={qRequired}
                  onChange={(e) => setQRequired(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                Candidate must answer
              </label>
            </div>
            {CHOICE_TYPES.includes(qType) && (
              <Field
                label="Options"
                required
                hint="One option per line. Order is preserved on the form."
                htmlFor="jq-options"
              >
                <Textarea
                  id="jq-options"
                  rows={3}
                  value={qOptions}
                  onChange={(e) => setQOptions(e.target.value)}
                  placeholder={'Fully remote\nHybrid (2 days in office)'}
                />
              </Field>
            )}
            {addError && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {addError}
              </div>
            )}
            <Button type="submit" loading={addingQuestion}>
              Add question
            </Button>
          </form>
        </div>
      </Modal>

      {/* Status modal */}
      <Modal
        open={statusTarget !== null}
        title="Change job status"
        onClose={() => setStatusTarget(null)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setStatusTarget(null)} disabled={statusSaving}>
              Cancel
            </Button>
            <Button type="submit" form="job-status-form" loading={statusSaving}>
              Save status
            </Button>
          </>
        }
      >
        <form id="job-status-form" onSubmit={submitStatus} className="space-y-4" noValidate>
          {statusTarget && (
            <p className="text-sm text-slate-600">
              <span className="font-semibold text-slate-800">{statusTarget.title}</span> is
              currently {humanize(statusTarget.status)}.
            </p>
          )}
          {statusTarget && (
            <Field label="New status" required htmlFor="js-status">
              <Select
                id="js-status"
                value={nextStatus}
                onChange={(e) => {
                  setNextStatus(e.target.value as JobStatus);
                  setStatusError('');
                }}
              >
                {NEXT_JOB_STATUSES[statusTarget.status].map((value) => (
                  <option key={value} value={value}>
                    {humanize(value)}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <p className="text-xs text-slate-400">
            Publishing sends the job to moderation and needs a verified company.
          </p>
          {statusError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {statusError}
            </div>
          )}
        </form>
      </Modal>

      {/* Delete confirmation */}
      <Modal
        open={deleteTarget !== null}
        title="Delete draft"
        onClose={() => setDeleteTarget(null)}
        size="sm"
        footer={
          <>
            <Button variant="secondary" onClick={() => setDeleteTarget(null)} disabled={deleting}>
              Keep draft
            </Button>
            <Button variant="danger" type="submit" form="job-delete-form" loading={deleting}>
              Delete draft
            </Button>
          </>
        }
      >
        <form id="job-delete-form" onSubmit={submitDelete} className="space-y-3">
          <p className="text-sm text-slate-600">
            <span className="font-semibold text-slate-800">{deleteTarget?.title}</span> will be
            removed permanently. Only drafts can be deleted; close published jobs instead.
          </p>
          {deleteError && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {deleteError}
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
