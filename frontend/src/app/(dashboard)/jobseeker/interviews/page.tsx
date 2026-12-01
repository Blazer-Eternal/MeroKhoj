'use client';

/**
 * Interviews — real list from GET /interviews (scoped server-side to this
 * jobseeker's applications). Upcoming first, then the past record.
 *
 * The applicant may answer an invitation: SCHEDULED/RESCHEDULED → CONFIRMED
 * or CANCELLED via PATCH /interviews/:id/status (backend allows the
 * interviewee the same transitions as the employer for their own talks).
 */
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useApiList } from '@/hooks/use-api-list';
import { apiPatch, ApiRequestError } from '@/services/api-client';
import { endpoints } from '@/services/api-endpoints';
import { StatusBadge, Spinner, EmptyState, Badge } from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';
import { InterviewStatus, InterviewType } from '@/enums';
import type { Interview } from '@/types';

const TYPE_LABELS: Record<string, string> = {
  [InterviewType.PHONE]: 'Phone',
  [InterviewType.VIDEO]: 'Video call',
  [InterviewType.IN_PERSON]: 'In person',
  [InterviewType.TECHNICAL]: 'Technical',
  [InterviewType.HR]: 'HR',
  [InterviewType.FINAL]: 'Final round',
};

const UPCOMING: InterviewStatus[] = [
  InterviewStatus.SCHEDULED,
  InterviewStatus.CONFIRMED,
  InterviewStatus.RESCHEDULED,
];

const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

/** Statuses where the invitee may still answer (confirm or decline). */
const RESPONDABLE: InterviewStatus[] = [
  InterviewStatus.SCHEDULED,
  InterviewStatus.RESCHEDULED,
];

function InterviewRow({
  interview,
  onRespond,
  busy,
}: {
  interview: Interview;
  onRespond: (interview: Interview, next: InterviewStatus) => void;
  busy: boolean;
}) {
  const job = interview.application?.job;
  const respondable = RESPONDABLE.includes(interview.status);

  return (
    <li className="flex flex-wrap items-start justify-between gap-3 py-4">
      <div className="min-w-0">
        {job ? (
          <Link
            href={`/jobs/${job.id}`}
            className="font-semibold text-slate-900 hover:text-brand-600"
          >
            {job.title}
          </Link>
        ) : (
          <p className="font-semibold text-slate-900">Interview</p>
        )}
        <p className="mt-1 text-sm text-slate-600">{formatWhen(interview.scheduled_at)}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Badge tone="slate">{TYPE_LABELS[interview.interview_type] ?? interview.interview_type}</Badge>
          {interview.duration_minutes ? (
            <span className="text-xs text-slate-400">{interview.duration_minutes} min</span>
          ) : null}
          {interview.meeting_url ? (
            <a
              href={interview.meeting_url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-brand-600 hover:underline"
            >
              Join link
            </a>
          ) : null}
          {interview.location && (
            <span className="truncate text-xs text-slate-500">{interview.location}</span>
          )}
        </div>
        {interview.notes && (
          <p className="mt-2 max-w-2xl text-sm text-slate-500">{interview.notes}</p>
        )}
      </div>
      <div className="flex flex-col items-end gap-2">
        <StatusBadge kind="interview" value={interview.status} />
        {respondable && (
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => onRespond(interview, InterviewStatus.CONFIRMED)}
              className="rounded-lg bg-brand-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-700 disabled:opacity-60"
            >
              Confirm
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => onRespond(interview, InterviewStatus.CANCELLED)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
            >
              Decline
            </button>
          </div>
        )}
      </div>
    </li>
  );
}

export default function InterviewsPage() {
  const interviews = useApiList<Interview>(endpoints.interviews.list, {
    query: { perPage: 100 },
  });
  const [busyId, setBusyId] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  /** Confirm or decline an invitation (PATCH /interviews/:id/status). */
  const respond = async (interview: Interview, next: InterviewStatus) => {
    setBusyId(interview.id);
    setMsg(null);
    try {
      await apiPatch(endpoints.interviews.status(interview.id), { status: next });
      setMsg({
        ok: true,
        text:
          next === InterviewStatus.CONFIRMED
            ? 'Interview confirmed. See you there.'
            : 'Interview declined. The employer has been notified.',
      });
      interviews.refetch();
    } catch (err) {
      setMsg({
        ok: false,
        text: err instanceof ApiRequestError ? err.message : 'Could not update the interview.',
      });
    } finally {
      setBusyId('');
    }
  };

  const { upcoming, past } = useMemo(() => {
    const now = Date.now();
    const up: Interview[] = [];
    const done: Interview[] = [];
    for (const item of interviews.data) {
      const isUpcoming =
        UPCOMING.includes(item.status) && new Date(item.scheduled_at).getTime() >= now;
      (isUpcoming ? up : done).push(item);
    }
    up.sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at));
    done.sort((a, b) => b.scheduled_at.localeCompare(a.scheduled_at));
    return { upcoming: up, past: done };
  }, [interviews.data]);

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-xl font-bold text-slate-900">Interviews</h1>
        <p className="mt-1 text-sm text-slate-500">
          Every scheduled conversation with an employer, in one place.
        </p>
      </header>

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

      {interviews.loading ? (
        <div className="card flex items-center gap-2 text-sm text-slate-500">
          <Spinner /> Loading interviews…
        </div>
      ) : interviews.error ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {interviews.error}
        </div>
      ) : interviews.data.length === 0 ? (
        <EmptyState
          icon={<NavIcon name="calendar" className="h-10 w-10" />}
          title="No interviews scheduled"
          description="When an employer moves you forward, the invitation appears here."
          action={
            <Link href="/jobs" className="btn-primary">
              Keep applying
            </Link>
          }
        />
      ) : (
        <>
          {upcoming.length > 0 && (
            <section
              className="card lift mk-rise"
              style={{ '--mk-delay': '0ms' } as React.CSSProperties}
            >
              <h2 className="mb-2 text-lg font-bold text-slate-900">Upcoming</h2>
              <ul className="divide-y divide-slate-100">
                {upcoming.map((interview) => (
                  <InterviewRow
                    key={interview.id}
                    interview={interview}
                    onRespond={(row, next) => void respond(row, next)}
                    busy={busyId === interview.id}
                  />
                ))}
              </ul>
            </section>
          )}

          {past.length > 0 && (
            <section
              className="card lift mk-rise"
              style={{ '--mk-delay': '90ms' } as React.CSSProperties}
            >
              <h2 className="mb-2 text-lg font-bold text-slate-900">Past</h2>
              <ul className="divide-y divide-slate-100">
                {past.map((interview) => (
                  <InterviewRow
                    key={interview.id}
                    interview={interview}
                    onRespond={(row, next) => void respond(row, next)}
                    busy={busyId === interview.id}
                  />
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
