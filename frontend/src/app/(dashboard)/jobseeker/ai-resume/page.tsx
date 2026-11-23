'use client';

/**
 * AI Resume — Phase 2 feature 1 + 2.
 *
 * Parse tab: upload a PDF/DOC/DOCX (or paste text), review the structured
 * payload the AI extracted, then merge it into the profile (fill-only-empty
 * by default; "overwrite" replaces existing fields).
 *
 * Improve tab: paste resume text, get typed, actionable suggestions
 * (area / original / suggestion / reason) with one-click copy.
 */
import { useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { apiPost, apiUpload } from '@/services/api-client';
import { endpoints } from '@/services/api-endpoints';
import { Button, Field, Textarea, Badge } from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';
import {
  AiOffNotice,
  aiErrorMessage,
  isAiUnavailable,
} from '@/features/ai/components/AiOffNotice';
import type {
  ApplyResumeResult,
  ParsedResume,
  ResumeImprovementArea,
  ResumeSuggestion,
} from '@/types';

type Tab = 'parse' | 'improve';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

const IMPROVE_AREAS: Array<{ value: ResumeImprovementArea; label: string }> = [
  { value: 'summary', label: 'Summary' },
  { value: 'experience', label: 'Experience' },
  { value: 'skills', label: 'Skills' },
  { value: 'grammar', label: 'Grammar' },
  { value: 'formatting', label: 'Formatting' },
];

const FIELD_LABELS: Record<string, string> = {
  headline: 'Headline',
  professional_summary: 'Summary',
  city: 'City',
  country: 'Country',
  phone: 'Phone',
  first_name: 'First name',
  last_name: 'Last name',
  email: 'Email',
};

/** Section heading used inside the parsed-payload preview. */
function PreviewSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-slate-100 pt-4 first:border-t-0 first:pt-0">
      <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-400">{title}</h3>
      {children}
    </section>
  );
}

export default function AiResumePage() {
  const [tab, setTab] = useState<Tab>('parse');

  // ---- parse state -------------------------------------------------------
  const [mode, setMode] = useState<'file' | 'text'>('file');
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<ParsedResume | null>(null);
  const [parseError, setParseError] = useState('');
  const [parseAiOff, setParseAiOff] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // ---- apply state -------------------------------------------------------
  const [overwrite, setOverwrite] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyResult, setApplyResult] = useState<ApplyResumeResult | null>(null);
  const [applyError, setApplyError] = useState('');

  // ---- improve state -----------------------------------------------------
  const [improveText, setImproveText] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [areas, setAreas] = useState<ResumeImprovementArea[]>([]);
  const [improving, setImproving] = useState(false);
  const [suggestions, setSuggestions] = useState<ResumeSuggestion[] | null>(null);
  const [improveError, setImproveError] = useState('');
  const [improveAiOff, setImproveAiOff] = useState(false);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  const resetParse = () => {
    setParsed(null);
    setParseError('');
    setParseAiOff(false);
    setApplyResult(null);
    setApplyError('');
    setFile(null);
    setText('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const onParse = async (e: FormEvent) => {
    e.preventDefault();
    setParseError('');
    setParseAiOff(false);
    setApplyResult(null);
    setApplyError('');

    if (mode === 'file') {
      if (!file) {
        setParseError('Choose a resume file first.');
        return;
      }
      if (file.size > MAX_UPLOAD_BYTES) {
        setParseError('The file exceeds the 10 MB limit.');
        return;
      }
    } else if (text.trim().length < 20) {
      setParseError('Paste at least 20 characters of resume text.');
      return;
    }

    setParsing(true);
    try {
      const data =
        mode === 'file'
          ? await apiUpload<{ parsed: ParsedResume }>(endpoints.ai.parseResumeFile, file!)
          : await apiPost<{ parsed: ParsedResume }>(endpoints.ai.parseResume, {
              text: text.trim(),
            });
      setParsed(data.parsed);
    } catch (err) {
      setParseAiOff(isAiUnavailable(err));
      setParseError(aiErrorMessage(err, 'Could not parse the resume.'));
    } finally {
      setParsing(false);
    }
  };

  const onApply = async () => {
    if (!parsed) return;
    setApplying(true);
    setApplyError('');
    try {
      const data = await apiPost<{ applied: ApplyResumeResult }>(endpoints.ai.applyResume, {
        parsed,
        overwrite,
      });
      setApplyResult(data.applied);
    } catch (err) {
      setApplyError(aiErrorMessage(err, 'Could not apply the parsed resume.'));
    } finally {
      setApplying(false);
    }
  };

  const toggleArea = (area: ResumeImprovementArea) => {
    setAreas((current) =>
      current.includes(area) ? current.filter((a) => a !== area) : [...current, area],
    );
  };

  const onImprove = async (e: FormEvent) => {
    e.preventDefault();
    setImproveError('');
    setImproveAiOff(false);
    setSuggestions(null);

    if (improveText.trim().length < 20) {
      setImproveError('Paste at least 20 characters of resume text.');
      return;
    }

    setImproving(true);
    try {
      const data = await apiPost<{ suggestions: ResumeSuggestion[] }>(
        endpoints.ai.improveResume,
        {
          text: improveText.trim(),
          areas: areas.length > 0 ? areas : undefined,
          target_role: targetRole.trim() || undefined,
        },
      );
      setSuggestions(data.suggestions);
    } catch (err) {
      setImproveAiOff(isAiUnavailable(err));
      setImproveError(aiErrorMessage(err, 'Could not analyse the resume.'));
    } finally {
      setImproving(false);
    }
  };

  const copySuggestion = async (value: string, index: number) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedIndex(index);
      window.setTimeout(() => setCopiedIndex(null), 1600);
    } catch {
      // Clipboard unavailable (http context) — the text stays selectable.
    }
  };

  const tabButton = (value: Tab, label: string) => (
    <button
      type="button"
      onClick={() => setTab(value)}
      className={`rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${
        tab === value ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-100'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900">AI Resume</h1>
        <p className="mt-1 text-sm text-slate-500">
          Parse a CV into your profile, or get concrete improvements on the text.
        </p>
      </header>

      <div className="flex gap-1 rounded-xl border border-slate-200 bg-white p-1 w-fit">
        {tabButton('parse', 'Parse and apply')}
        {tabButton('improve', 'Improve')}
      </div>

      {tab === 'parse' ? (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
          {/* Input card */}
          <form onSubmit={onParse} className="card h-fit space-y-4">
            <div>
              <h2 className="font-semibold text-slate-900">1. Provide your resume</h2>
              <p className="mt-1 text-sm text-slate-500">
                Upload the document or paste its text.
              </p>
            </div>

            <div className="flex gap-1 rounded-lg bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => setMode('file')}
                className={`flex-1 rounded-md px-3 py-2 text-sm font-semibold transition-colors ${
                  mode === 'file' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Upload file
              </button>
              <button
                type="button"
                onClick={() => setMode('text')}
                className={`flex-1 rounded-md px-3 py-2 text-sm font-semibold transition-colors ${
                  mode === 'text' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
                }`}
              >
                Paste text
              </button>
            </div>

            {mode === 'file' ? (
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-brand-700 hover:file:bg-brand-100"
                />
                <p className="mt-2 text-xs text-slate-400">PDF, DOC or DOCX, max 10 MB.</p>
              </div>
            ) : (
              <Field label="Resume text" htmlFor="ai-resume-text">
                <Textarea
                  id="ai-resume-text"
                  rows={10}
                  placeholder={'Jane Doe\nFrontend Engineer\n...'}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                />
              </Field>
            )}

            {parseAiOff && <AiOffNotice />}
            {parseError && !parseAiOff && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {parseError}
              </div>
            )}

            <Button type="submit" loading={parsing} className="w-full">
              {parsing ? 'Reading resume…' : 'Parse resume'}
            </Button>
          </form>

          {/* Result card */}
          <div className="space-y-4">
            {!parsed ? (
              <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
                <span className="mb-3 text-slate-300">
                  <NavIcon name="scan" className="h-10 w-10" />
                </span>
                <h2 className="font-semibold text-slate-800">Nothing parsed yet</h2>
                <p className="mt-1 max-w-sm text-sm text-slate-500">
                  The parser extracts contact details, education, experience, skills and
                  certifications, then lets you review everything before it touches your profile.
                </p>
              </div>
            ) : (
              <div className="card space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-semibold text-slate-900">2. Review the extraction</h2>
                  <Button variant="secondary" size="sm" onClick={resetParse}>
                    Start over
                  </Button>
                </div>

                <div className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <PreviewSection title="Contact">
                    <div className="grid gap-2 sm:grid-cols-2">
                      <p className="text-sm text-slate-700">
                        <span className="text-slate-400">Name: </span>
                        {parsed.name ?? 'not found'}
                      </p>
                      <p className="text-sm text-slate-700">
                        <span className="text-slate-400">Email: </span>
                        {parsed.email ?? 'not found'}
                      </p>
                      <p className="text-sm text-slate-700">
                        <span className="text-slate-400">Phone: </span>
                        {parsed.phone ?? 'not found'}
                      </p>
                      <p className="text-sm text-slate-700">
                        <span className="text-slate-400">Location: </span>
                        {[parsed.city, parsed.country].filter(Boolean).join(', ') || 'not found'}
                      </p>
                    </div>
                  </PreviewSection>

                  {parsed.headline && (
                    <PreviewSection title="Headline">
                      <p className="text-sm font-medium text-slate-800">{parsed.headline}</p>
                    </PreviewSection>
                  )}

                  {parsed.summary && (
                    <PreviewSection title="Summary">
                      <p className="text-sm leading-relaxed text-slate-600">{parsed.summary}</p>
                    </PreviewSection>
                  )}

                  {parsed.education.length > 0 && (
                    <PreviewSection title={`Education (${parsed.education.length})`}>
                      <ul className="space-y-2">
                        {parsed.education.map((entry, i) => (
                          <li key={`${entry.institution}-${i}`} className="text-sm text-slate-700">
                            <span className="font-medium">{entry.degree}</span>
                            {entry.field_of_study ? ` in ${entry.field_of_study}` : ''}
                            {' · '}
                            {entry.institution}
                            {(entry.start_date || entry.end_date) && (
                              <span className="text-slate-400">
                                {' '}
                                ({[entry.start_date, entry.end_date ?? 'present']
                                  .filter(Boolean)
                                  .join(' – ')})
                              </span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </PreviewSection>
                  )}

                  {parsed.experience.length > 0 && (
                    <PreviewSection title={`Experience (${parsed.experience.length})`}>
                      <ul className="space-y-2">
                        {parsed.experience.map((entry, i) => (
                          <li key={`${entry.company_name}-${i}`} className="text-sm text-slate-700">
                            <span className="font-medium">{entry.job_title}</span> at{' '}
                            {entry.company_name}
                            <span className="text-slate-400">
                              {' '}
                              (
                              {[entry.start_date, entry.is_current ? 'present' : entry.end_date]
                                .filter(Boolean)
                                .join(' – ')}
                              )
                            </span>
                            {entry.description && (
                              <p className="mt-0.5 text-slate-500">{entry.description}</p>
                            )}
                          </li>
                        ))}
                      </ul>
                    </PreviewSection>
                  )}

                  {parsed.skills.length > 0 && (
                    <PreviewSection title={`Skills (${parsed.skills.length})`}>
                      <div className="flex flex-wrap gap-1.5">
                        {parsed.skills.map((skill) => (
                          <Badge key={skill} tone="blue">
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    </PreviewSection>
                  )}

                  {parsed.certifications.length > 0 && (
                    <PreviewSection title={`Certifications (${parsed.certifications.length})`}>
                      <div className="flex flex-wrap gap-1.5">
                        {parsed.certifications.map((cert) => (
                          <Badge key={cert} tone="teal">
                            {cert}
                          </Badge>
                        ))}
                      </div>
                    </PreviewSection>
                  )}
                </div>

                {/* Apply controls */}
                <div className="space-y-3">
                  <label className="flex items-start gap-2 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={overwrite}
                      onChange={(e) => setOverwrite(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-brand-600"
                    />
                    <span>
                      Overwrite fields that already have a value
                      <span className="block text-xs text-slate-400">
                        Off fills empty fields only, so nothing you saved is lost.
                      </span>
                    </span>
                  </label>

                  {applyError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                      {applyError}
                    </div>
                  )}

                  {applyResult ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                      <p className="font-semibold">Applied to your profile.</p>
                      <ul className="mt-1.5 list-inside list-disc space-y-0.5">
                        {applyResult.profile_fields_updated.length > 0 && (
                          <li>
                            Fields filled:{' '}
                            {applyResult.profile_fields_updated
                              .map((f) => FIELD_LABELS[f] ?? f)
                              .join(', ')}
                          </li>
                        )}
                        {applyResult.skills_added.length > 0 && (
                          <li>Skills added: {applyResult.skills_added.join(', ')}</li>
                        )}
                        {applyResult.skills_unmatched.length > 0 && (
                          <li>
                            Skills not in the catalogue (skipped):{' '}
                            {applyResult.skills_unmatched.join(', ')}
                          </li>
                        )}
                        {applyResult.educations_added > 0 && (
                          <li>
                            Education entries added: {applyResult.educations_added}
                          </li>
                        )}
                        {applyResult.experiences_added > 0 && (
                          <li>
                            Experience entries added: {applyResult.experiences_added}
                          </li>
                        )}
                        {applyResult.profile_fields_updated.length === 0 &&
                          applyResult.skills_added.length === 0 &&
                          applyResult.educations_added === 0 &&
                          applyResult.experiences_added === 0 && (
                            <li>Nothing new to add, your profile already matches.</li>
                          )}
                      </ul>
                      <Link
                        href="/jobseeker/profile"
                        className="mt-2 inline-block font-semibold text-emerald-700 underline"
                      >
                        Open profile
                      </Link>
                    </div>
                  ) : (
                    <div className="flex flex-wrap gap-2">
                      <Button onClick={() => void onApply()} loading={applying}>
                        Apply to profile
                      </Button>
                      <Link href="/jobseeker/profile" className="btn-secondary">
                        View profile
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        /* ---------------- improve tab ---------------- */
        <div className="grid gap-6 lg:grid-cols-[minmax(0,420px)_1fr]">
          <form onSubmit={onImprove} className="card h-fit space-y-4">
            <div>
              <h2 className="font-semibold text-slate-900">Resume text</h2>
              <p className="mt-1 text-sm text-slate-500">
                Paste the content you want reviewed.
              </p>
            </div>

            <Field label="Text" htmlFor="ai-improve-text">
              <Textarea
                id="ai-improve-text"
                rows={12}
                placeholder="Paste your resume text here…"
                value={improveText}
                onChange={(e) => setImproveText(e.target.value)}
              />
            </Field>

            <Field label="Target role (optional)" htmlFor="ai-improve-role">
              <input
                id="ai-improve-role"
                className="input"
                placeholder="e.g. Frontend Developer"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
              />
            </Field>

            <div>
              <p className="mb-1.5 text-sm font-medium text-slate-700">Focus areas</p>
              <div className="flex flex-wrap gap-2">
                {IMPROVE_AREAS.map((area) => {
                  const active = areas.includes(area.value);
                  return (
                    <button
                      key={area.value}
                      type="button"
                      onClick={() => toggleArea(area.value)}
                      className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 transition-colors ${
                        active
                          ? 'bg-brand-600 text-white ring-brand-600'
                          : 'bg-white text-slate-600 ring-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {area.label}
                    </button>
                  );
                })}
              </div>
              <p className="mt-1.5 text-xs text-slate-400">
                None selected means the whole resume is reviewed.
              </p>
            </div>

            {improveAiOff && <AiOffNotice />}
            {improveError && !improveAiOff && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                {improveError}
              </div>
            )}

            <Button type="submit" loading={improving} className="w-full">
              {improving ? 'Analysing…' : 'Get suggestions'}
            </Button>
          </form>

          <div>
            {suggestions === null ? (
              <div className="card flex flex-col items-center justify-center px-6 py-14 text-center">
                <span className="mb-3 text-slate-300">
                  <NavIcon name="bulb" className="h-10 w-10" />
                </span>
                <h2 className="font-semibold text-slate-800">No suggestions yet</h2>
                <p className="mt-1 max-w-sm text-sm text-slate-500">
                  Each suggestion shows the original excerpt, the improved version and the
                  reason behind the change.
                </p>
              </div>
            ) : suggestions.length === 0 ? (
              <div className="card px-6 py-10 text-center text-sm text-slate-500">
                Nothing to improve found. The text already reads well.
              </div>
            ) : (
              <ul className="space-y-4">
                {suggestions.map((suggestion, index) => (
                  <li
                    key={`${suggestion.area}-${index}`}
                    className="card lift mk-rise"
                    style={{ '--mk-delay': `${Math.min(index, 8) * 60}ms` } as React.CSSProperties}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Badge tone="blue">{suggestion.area}</Badge>
                        <span className="text-sm font-medium text-slate-500">
                          {suggestion.reason}
                        </span>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => void copySuggestion(suggestion.suggestion, index)}
                      >
                        {copiedIndex === index ? 'Copied' : 'Copy'}
                      </Button>
                    </div>

                    {suggestion.original && (
                      <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500 line-through decoration-red-300">
                        {suggestion.original}
                      </p>
                    )}
                    <p className="mt-2 rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                      {suggestion.suggestion}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
