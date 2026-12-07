import Link from 'next/link';
import { Fragment } from 'react';

type PreviewKind = 'form' | 'list' | 'chart' | 'board' | 'cal';

interface ToolCard {
  n: string;
  title: string;
  body: string;
  kind: PreviewKind;
}

interface ToolGroup {
  header: string;
  cards: ToolCard[];
}

const GROUPS: ToolGroup[] = [
  {
    header: 'Post & Reach',
    cards: [
      {
        n: '01',
        title: 'Job Posting',
        body: 'Publish a role with pay range, location and screening questions from one form.',
        kind: 'form',
      },
      {
        n: '02',
        title: 'Company Page',
        body: 'A verified profile with logo, culture notes and every open role in one place.',
        kind: 'list',
      },
      {
        n: '03',
        title: 'Talent Search',
        body: 'Filter your applicant database by skill, stage and availability in seconds.',
        kind: 'list',
      },
    ],
  },
  {
    header: 'Screen & Shortlist',
    cards: [
      {
        n: '04',
        title: 'Screening Questions',
        body: 'Role-specific questions rank applicants before you open a single profile.',
        kind: 'form',
      },
      {
        n: '05',
        title: 'Applicant Pipeline',
        body: 'Move candidates from applied to offer on one board the whole team sees.',
        kind: 'board',
      },
      {
        n: '06',
        title: 'Shortlist Notes',
        body: 'Ratings, comments and interview notes live on the candidate file, not in email.',
        kind: 'list',
      },
    ],
  },
  {
    header: 'Interview & Decide',
    cards: [
      {
        n: '07',
        title: 'Interview Scheduler',
        body: 'Offer slots, collect confirmations, and see every interview on one calendar.',
        kind: 'cal',
      },
      {
        n: '08',
        title: 'Team Feedback',
        body: 'Interviewers score against the same rubric so the decision holds up.',
        kind: 'chart',
      },
      {
        n: '09',
        title: 'Hiring Analytics',
        body: 'Source quality, time-to-hire and stage drop-off on a single dashboard.',
        kind: 'chart',
      },
    ],
  },
];

const IconShield = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden
    className="h-4 w-4"
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 3l7 3v5c0 5-3.4 8.4-7 10-3.6-1.6-7-5-7-10V6l7-3z" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 12l2.5 2.5 4.5-5" />
  </svg>
);

const IconBoard = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden
    className="h-4 w-4"
  >
    <rect x="3" y="4" width="5" height="16" rx="1" />
    <rect x="10" y="4" width="5" height="11" rx="1" />
    <rect x="17" y="4" width="4" height="7" rx="1" />
  </svg>
);

const IconTag = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden
    className="h-4 w-4"
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M3 12V4h8l9 9-8 8-9-9z" />
    <circle cx="7.5" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
  </svg>
);

const IconArrow = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2.4}
    aria-hidden
    className="h-4 w-4"
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);

const TRUST = [
  { label: 'ATS Pipeline', icon: <IconBoard /> },
  { label: 'Verified Employers', icon: <IconShield /> },
  { label: 'Free First Post', icon: <IconTag /> },
];

const LIST_WIDTHS = ['58%', '74%', '46%'];

/** Miniature UI previews that give each card a distinct, product-like face. */
function MiniPreview({ kind }: { kind: PreviewKind }) {
  if (kind === 'form') {
    return (
      <div className="space-y-1.5" aria-hidden>
        <div className="h-1.5 w-16 rounded bg-slate-300" />
        <div className="h-5 rounded bg-white ring-1 ring-slate-200" />
        <div className="h-5 rounded bg-white ring-1 ring-slate-200" />
        <div className="flex justify-end">
          <span className="h-4 w-16 rounded bg-brand-600" />
        </div>
      </div>
    );
  }

  if (kind === 'list') {
    return (
      <div className="space-y-1.5" aria-hidden>
        {LIST_WIDTHS.map((width) => (
          <div
            key={width}
            className="flex items-center gap-1.5 rounded bg-white px-1.5 py-1 ring-1 ring-slate-200"
          >
            <span className="h-3 w-3 shrink-0 rounded-full bg-brand-100" />
            <span className="h-1.5 rounded bg-slate-300" style={{ width }} />
          </div>
        ))}
      </div>
    );
  }

  if (kind === 'board') {
    return (
      <div className="grid grid-cols-3 gap-1.5" aria-hidden>
        {['Applied', 'Screen', 'Offer'].map((label, i) => (
          <div key={label} className="rounded bg-white p-1 ring-1 ring-slate-200">
            <p className="text-[7px] font-bold uppercase tracking-wide text-slate-400">{label}</p>
            <div className="mt-1 space-y-1">
              <span className="block h-3 rounded bg-slate-100" />
              {i < 2 ? <span className="block h-3 rounded bg-slate-100" /> : null}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (kind === 'cal') {
    return (
      <div className="grid grid-cols-7 gap-1" aria-hidden>
        {Array.from({ length: 14 }, (_, i) => (
          <span
            key={i}
            className={`aspect-square rounded-sm ${
              i === 3 || i === 9 || i === 10 ? 'bg-brand-600' : 'bg-white ring-1 ring-slate-200'
            }`}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="flex h-12 items-end gap-1.5" aria-hidden>
      {[45, 70, 55, 85, 60, 95].map((height, i) => (
        <span
          key={height}
          className={`flex-1 rounded-t ${i === 5 ? 'bg-brand-600' : 'bg-glacier'}`}
          style={{ height: `${height}%` }}
        />
      ))}
    </div>
  );
}

/**
 * Numbered tool grid modelled on the reference: dark category bars group
 * three numbered cards each, every card carries a miniature UI preview, and
 * the section closes with an icon trust row plus one big CTA.
 */
export function HiringToolkitGrid() {
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <p className="mx-auto w-fit rounded-full border border-slate-300 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
          Hiring toolkit
        </p>
        <h2 className="mx-auto mt-5 max-w-3xl text-center font-display text-4xl font-extrabold leading-tight text-slate-900 sm:text-5xl">
          Every Hiring Tool, <span className="text-brand-600">One Desk.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-base leading-relaxed text-slate-600 sm:text-lg">
          From the first posting to the final offer, every step lives in one dashboard your
          whole team can open.
        </p>

        <div className="mt-12 space-y-10">
          {GROUPS.map((group, gi) => (
            <div
              key={group.header}
              className="mk-rise"
              style={{ '--mk-delay': `${gi * 80}ms` } as React.CSSProperties}
            >
              <div className="rounded-lg bg-midnight px-6 py-3 text-center">
                <h3 className="font-display text-sm font-bold uppercase tracking-widest text-white sm:text-base">
                  {group.header}
                </h3>
              </div>
              <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.cards.map((card) => (
                  <article
                    key={card.n}
                    className="lift rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
                  >
                    <div className="flex items-center gap-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-midnight font-display text-[11px] font-bold text-white">
                        {card.n}
                      </span>
                      <h4 className="font-display text-sm font-extrabold text-slate-900 sm:text-base">
                        {card.title}
                      </h4>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{card.body}</p>
                    <div className="mt-3 rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                      <MiniPreview kind={card.kind} />
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Big CTA */}
        <div
          className="mk-rise mt-12 flex justify-center"
          style={{ '--mk-delay': '120ms' } as React.CSSProperties}
        >
          <Link href="/register" className="lift btn-primary px-8 py-4 text-base">
            Post Your First Job
            <IconArrow />
          </Link>
        </div>

        {/* Trust row */}
        <div
          className="mk-rise mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 text-sm font-bold text-slate-700"
          style={{ '--mk-delay': '200ms' } as React.CSSProperties}
        >
          {TRUST.map((item, i) => (
            <Fragment key={item.label}>
              <span className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-full border border-slate-200 text-midnight">
                  {item.icon}
                </span>
                {item.label}
              </span>
              {i < TRUST.length - 1 ? (
                <span aria-hidden className="hidden h-6 w-px bg-slate-200 sm:block" />
              ) : null}
            </Fragment>
          ))}
        </div>
      </div>
    </section>
  );
}
