'use client';

/**
 * AI Job Description Assistant — Phase 2 feature 3 (employer).
 *
 * Generate a structured draft (overview, responsibilities, qualifications,
 * skills, experience) in one of five tones, review it in editable form,
 * then improve it by changing tone or adjusting length before anything is
 * published. "Create draft job" posts the composed description straight to
 * the job pipeline as a DRAFT for final review on the Jobs page.
 */
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { apiPost } from '@/services/api-client';
import { endpoints } from '@/services/api-endpoints';
import { useCompany } from '@/hooks/use-company';
import { Button, Field, Input, Select, Textarea, Badge, Spinner, EmptyState } from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';
import {
  AiOffNotice,
  aiErrorMessage,
  isAiUnavailable,
} from '@/features/ai/components/AiOffNotice';
import { EmploymentType, ExperienceLevel } from '@/enums';
import { JD_TONES, type JobDescriptionDraft, type JdTone } from '@/types';

const TONE_LABELS: Record<JdTone, string> = {
  NEUTRAL: 'Neutral',
  FORMAL: 'Formal',
  FUNNY: 'Funny',
  ACADEMIC: 'Academic',
  EXCITING: 'Exciting',
};

/** Compose the plain-text description the job pipeline stores. */
const composeDescription = (draft: JobDescriptionDraft): string => {
  const sections: string[] = [draft.overview.trim()];
  if (draft.responsibilities.length > 0) {
    sections.push(`Responsibilities:\n${draft.responsibilities.map((r) => `- ${r}`).join('\n')}`);
  }
  if (draft.required_qualifications.length > 0) {
    sections.push(
      `Required qualifications:\n${draft.required_qualifications.map((q) => `- ${q}`).join('\n')}`,
    );
  }
  if (draft.required_skills.length > 0) {
    sections.push(`Required skills: ${draft.required_skills.join(', ')}`);
  }
  if (draft.experience_requirements.trim()) {
    sections.push(`Experience: ${draft.experience_requirements.trim()}`);
  }
  return sections.filter(Boolean).join('\n\n');
};

const splitLines = (value: string): string[] =>
  value
    .split('\n')
    .map((line) => line.replace(/^[-•]\s*/, '').trim())
    .filter(Boolean);

const splitCommas = (value: string): string[] =>
  value
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);

export default function JdAssistantPage() {
  const { company, loading: companyLoading } = useCompany();

  // ---- input form --------------------------------------------------------
  const [title, setTitle] = useState('');
  const [requirements, setRequirements] = useState('');
  const [skillsInput, setSkillsInput] = useState('');
  const [employmentType, setEmploymentType] = useState<string>(EmploymentType.FULL_TIME);
  const [experienceLevel, setExperienceLevel] = useState<string>('');
  const [location, setLocation] = useState('');

  // ---- draft + editable mirror -------------------------------------------
  const [tone, setTone] = useState<JdTone>('NEUTRAL');
  const [draft, setDraft] = useState<JobDescriptionDraft | null>(null);
  const [editOverview, setEditOverview] = useState('');
  const [editResponsibilities, setEditResponsibilities] = useState('');
  const [editQualifications, setEditQualifications] = useState('');
  const [editSkills, setEditSkills] = useState('');
  const [editExperience, setEditExperience] = useState('');

  const [busy, setBusy] = useState<'generate' | 'improve' | 'create' | ''>('');
  const [error, setError] = useState('');
  const [aiOff, setAiOff] = useState(false);
  const [notice, setNotice] = useState('');

  const loadDraft = (next: JobDescriptionDraft) => {
    setDraft(next);
    setTone(next.tone);
    setEditOverview(next.overview);
    setEditResponsibilities(next.responsibilities.join('\n'));
    setEditQualifications(next.required_qualifications.join('\n'));
    setEditSkills(next.required_skills.join(', '));
    setEditExperience(next.experience_requirements);
  };

  /** Current edits as a draft object (what improve/create operate on). */
  const currentDraft = (): JobDescriptionDraft => ({
    tone,
    overview: editOverview,
    responsibilities: splitLines(editResponsibilities),
    required_qualifications: splitLines(editQualifications),
    required_skills: splitCommas(editSkills),
    experience_requirements: editExperience,
  });

  const onGenerate = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setAiOff(false);
    setNotice('');

    if (title.trim().length < 2) {
      setError('Enter the job title first.');
      return;
    }

    setBusy('generate');
    try {
      const data = await apiPost<{ draft: JobDescriptionDraft }>(endpoints.ai.jdGenerate, {
        title: title.trim(),
        requirements: requirements.trim() || undefined,
        skills: splitCommas(skillsInput),
        employment_type: employmentType,
        experience_level: experienceLevel || undefined,
        location: location.trim() || undefined,
        tone,
      });
      loadDraft(data.draft);
    } catch (err) {
      setAiOff(isAiUnavailable(err));
      setError(aiErrorMessage(err, 'Could not generate the description.'));
    } finally {
      setBusy('');
    }
  };

  const onImprove = async (
    action: 'CHANGE_TONE' | 'ADJUST_LENGTH',
    options: { tone?: JdTone; length?: 'SHORTER' | 'LONGER' } = {},
  ) => {
    if (!draft) return;
    setError('');
    setAiOff(false);
    setNotice('');

    setBusy('improve');
    try {
      const data = await apiPost<{ draft: JobDescriptionDraft }>(endpoints.ai.jdImprove, {
        draft: currentDraft(),
        action,
        tone: options.tone,
        length: options.length,
      });
      loadDraft(data.draft);
    } catch (err) {
      setAiOff(isAiUnavailable(err));
      setError(aiErrorMessage(err, 'Could not improve the description.'));
    } finally {
      setBusy('');
    }
  };

  const composed = draft ? composeDescription(currentDraft()) : '';

  const copyDescription = async () => {
    try {
      await navigator.clipboard.writeText(composed);
      setNotice('Description copied to the clipboard.');
    } catch {
      setNotice('Clipboard unavailable, select the text to copy it manually.');
    }
  };

  const onCreateDraft = async () => {
    if (!company || !draft) return;
    setError('');
    setAiOff(false);
    setNotice('');

    if (title.trim().length < 3) {
      setError('The job title must be at least 3 characters.');
      return;
    }
    if (composed.length < 20) {
      setError('The description is too short to save.');
      return;
    }

    setBusy('create');
    try {
      await apiPost(endpoints.jobs.create, {
        company_id: company.id,
        title: title.trim(),
        description: composed,
        employment_type: employmentType,
        experience_level: experienceLevel || null,
        salary_min: null,
        salary_max: null,
        salary_currency: 'NPR',
        vacancies: 1,
        location: location.trim() || null,
        application_deadline: null,
      });
      setNotice('Draft job created. Open the Jobs page to review and publish it.');
    } catch (err) {
      setError(aiErrorMessage(err, 'Could not create the job draft.'));
    } finally {
      setBusy('');
    }
  };

  if (companyLoading) {
    return (
      <div className="card flex items-center gap-3 text-sm text-slate-500">
        <Spinner /> Loading your company…
      </div>
    );
  }

  if (!company) {
    return (
      <div className="space-y-6">
        <header>
          <h1 className="text-xl font-bold text-slate-900">JD Assistant</h1>
        </header>
        <EmptyState
          icon={<NavIcon name="bulb" className="h-10 w-10" />}
          title="No company yet"
          description="Job descriptions belong to a company. Create yours on the company page first."
          action={
            <Link href="/employer/company" className="btn-primary">
              Go to company
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900">JD Assistant</h1>
        <p className="mt-1 text-sm text-slate-500">
          Draft a job description with AI, review every section, adjust the tone or length,
          then save it as a draft job.
        </p>
      </header>

      {aiOff && <AiOffNotice />}
      {error && !aiOff && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,400px)_1fr]">
        {/* -------- input form -------- */}
        <form onSubmit={onGenerate} className="card h-fit space-y-4">
          <div>
            <h2 className="font-semibold text-slate-900">1. Role inputs</h2>
            <p className="mt-1 text-sm text-slate-500">
              The more context you give, the tighter the draft.
            </p>
          </div>

          <Field label="Job title" required htmlFor="jd-title">
            <Input
              id="jd-title"
              placeholder="e.g. Senior Frontend Developer"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </Field>

          <Field
            label="Requirements notes"
            htmlFor="jd-req"
            hint="Free text: must-haves, years, tools"
          >
            <Textarea
              id="jd-req"
              rows={4}
              placeholder="React, 4+ years, TypeScript, e-commerce experience"
              value={requirements}
              onChange={(e) => setRequirements(e.target.value)}
            />
          </Field>

          <Field
            label="Skills"
            htmlFor="jd-skills"
            hint="Comma separated, e.g. React, TypeScript, Node"
          >
            <Input
              id="jd-skills"
              placeholder="React, TypeScript, Node"
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
            />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Employment type" htmlFor="jd-employment">
              <Select
                id="jd-employment"
                value={employmentType}
                onChange={(e) => setEmploymentType(e.target.value)}
              >
                {Object.values(EmploymentType).map((value) => (
                  <option key={value} value={value}>
                    {value.replace(/_/g, ' ').toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Experience level" htmlFor="jd-level">
              <Select
                id="jd-level"
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
              >
                <option value="">Not specified</option>
                {Object.values(ExperienceLevel).map((value) => (
                  <option key={value} value={value}>
                    {value.toLowerCase()}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <Field label="Location" htmlFor="jd-location">
            <Input
              id="jd-location"
              placeholder="e.g. Kathmandu or Remote"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            />
          </Field>

          <Field label="Tone" htmlFor="jd-tone">
            <Select id="jd-tone" value={tone} onChange={(e) => setTone(e.target.value as JdTone)}>
              {JD_TONES.map((value) => (
                <option key={value} value={value}>
                  {TONE_LABELS[value]}
                </option>
              ))}
            </Select>
          </Field>

          <Button type="submit" loading={busy === 'generate'} className="w-full">
            {busy === 'generate' ? 'Generating…' : draft ? 'Regenerate draft' : 'Generate draft'}
          </Button>
        </form>

        {/* -------- draft review -------- */}
        <div>
          {!draft ? (
            <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
              <span className="mb-3 text-slate-300">
                <NavIcon name="document" className="h-10 w-10" />
              </span>
              <h2 className="font-semibold text-slate-800">No draft yet</h2>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Fill the role inputs and generate a structured description. Nothing is saved
                until you create the draft job yourself.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Tone + length actions */}
              <div className="card space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">2. Review and refine</h2>
                  <Badge tone="blue">{TONE_LABELS[draft.tone]} tone</Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    Tone:
                  </span>
                  {JD_TONES.map((value) => (
                    <button
                      key={value}
                      type="button"
                      disabled={busy !== '' || value === tone}
                      onClick={() => void onImprove('CHANGE_TONE', { tone: value })}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition-colors disabled:cursor-not-allowed ${
                        value === tone
                          ? 'bg-brand-600 text-white ring-brand-600'
                          : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50 disabled:opacity-50'
                      }`}
                    >
                      {TONE_LABELS[value]}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-slate-400">
                    Length:
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy !== ''}
                    loading={busy === 'improve'}
                    onClick={() => void onImprove('ADJUST_LENGTH', { length: 'SHORTER' })}
                  >
                    Make shorter
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busy !== ''}
                    loading={busy === 'improve'}
                    onClick={() => void onImprove('ADJUST_LENGTH', { length: 'LONGER' })}
                  >
                    Make longer
                  </Button>
                </div>
              </div>

              {/* Editable sections */}
              <div className="card space-y-4">
                <Field label="Overview" htmlFor="jd-overview">
                  <Textarea
                    id="jd-overview"
                    rows={4}
                    value={editOverview}
                    onChange={(e) => setEditOverview(e.target.value)}
                  />
                </Field>

                <Field
                  label="Responsibilities"
                  htmlFor="jd-resp"
                  hint="One per line"
                >
                  <Textarea
                    id="jd-resp"
                    rows={6}
                    value={editResponsibilities}
                    onChange={(e) => setEditResponsibilities(e.target.value)}
                  />
                </Field>

                <Field
                  label="Required qualifications"
                  htmlFor="jd-quals"
                  hint="One per line"
                >
                  <Textarea
                    id="jd-quals"
                    rows={5}
                    value={editQualifications}
                    onChange={(e) => setEditQualifications(e.target.value)}
                  />
                </Field>

                <Field label="Required skills" htmlFor="jd-draft-skills" hint="Comma separated">
                  <Input
                    id="jd-draft-skills"
                    value={editSkills}
                    onChange={(e) => setEditSkills(e.target.value)}
                  />
                </Field>

                <Field label="Experience requirements" htmlFor="jd-exp">
                  <Textarea
                    id="jd-exp"
                    rows={3}
                    value={editExperience}
                    onChange={(e) => setEditExperience(e.target.value)}
                  />
                </Field>
              </div>

              {/* Save actions */}
              <div className="card flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-500">
                  Saves as a draft on the Jobs page, where you add salary and publish.
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => void copyDescription()}>
                    Copy description
                  </Button>
                  <Button
                    loading={busy === 'create'}
                    disabled={busy !== ''}
                    onClick={() => void onCreateDraft()}
                  >
                    Create draft job
                  </Button>
                </div>
              </div>

              <Link
                href="/employer/jobs"
                className="inline-block text-sm font-semibold text-brand-600 hover:text-brand-700"
              >
                Open the Jobs page →
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
