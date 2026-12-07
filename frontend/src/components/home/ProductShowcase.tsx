import Link from 'next/link';
import { Fragment } from 'react';

interface Callout {
  label: string;
  icon: React.ReactNode;
  dashed?: boolean;
}

const IconGrid = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden
    className="h-4 w-4"
  >
    <rect x="3" y="3" width="7" height="7" rx="1" />
    <rect x="14" y="3" width="7" height="7" rx="1" />
    <rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="14" y="14" width="7" height="7" rx="1" />
  </svg>
);

const IconSearch = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden
    className="h-4 w-4"
  >
    <circle cx="11" cy="11" r="7" />
    <path strokeLinecap="round" d="M20 20l-3.6-3.6" />
  </svg>
);

const IconBell = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden
    className="h-4 w-4"
  >
    <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
    <path strokeLinecap="round" d="M13.7 21a2 2 0 01-3.4 0" />
  </svg>
);

const IconCheck = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden
    className="h-4 w-4"
  >
    <circle cx="12" cy="12" r="9" />
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.5 12.5l2.5 2.5 4.5-5" />
  </svg>
);

const IconUser = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    aria-hidden
    className="h-4 w-4"
  >
    <circle cx="12" cy="8" r="4" />
    <path strokeLinecap="round" d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" />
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

const LEFT_CALLOUTS: Callout[] = [
  { label: 'Live Job Board', icon: <IconGrid />, dashed: true },
  { label: 'Smart Search', icon: <IconSearch /> },
  { label: 'Job Alerts', icon: <IconBell /> },
];

const RIGHT_CALLOUTS: Callout[] = [
  { label: 'Application Tracker', icon: <IconCheck /> },
  { label: 'Profile Builder', icon: <IconUser /> },
];

const TRUST = [
  { label: 'Verified Employers', icon: <IconCheck /> },
  { label: '1-Click Apply', icon: <IconUser /> },
  { label: 'Daily Job Alerts', icon: <IconBell /> },
];

const SIDEBAR = ['Search', 'Alerts', 'Applications', 'Saved', 'Profile'];

const STATS = [
  { label: 'New', value: '48' },
  { label: 'Applied', value: '12' },
  { label: 'Interviews', value: '3' },
  { label: 'Saved', value: '27' },
];

const ROWS = [
  { title: 'Frontend Engineer', sub: 'Himalayan Tech · Kathmandu', tag: 'Full-time' },
  { title: 'Product Designer', sub: 'Everest Labs · Remote', tag: 'Remote' },
  { title: 'Data Analyst', sub: 'Kaski Analytics · Pokhara', tag: 'Full-time' },
];

const Pill = ({ callout, mirror }: { callout: Callout; mirror?: boolean }) => {
  const body = (
    <span
      className={`flex shrink-0 items-center gap-2.5 rounded-full border bg-white px-4 py-2.5 shadow-sm ${
        callout.dashed ? 'border-dashed border-slate-400' : 'border-slate-200'
      }`}
    >
      {callout.dashed ? null : (
        <span className="grid h-8 w-8 place-items-center rounded-full bg-midnight text-white">
          {callout.icon}
        </span>
      )}
      <span className="whitespace-nowrap font-display text-sm font-bold text-slate-800">
        {callout.label}
      </span>
    </span>
  );

  return (
    <span className="flex items-center gap-3">
      {mirror ? <span aria-hidden className="h-px flex-1 border-t border-dashed border-slate-400" /> : null}
      {body}
      {mirror ? null : <span aria-hidden className="h-px flex-1 border-t border-dashed border-slate-400" />}
    </span>
  );
};

/**
 * Product showcase modelled on the reference: a centred laptop mockup of the
 * live job board, feature callouts joined by dashed connectors, one big CTA,
 * and an icon trust row. Callouts collapse into a chip row on small screens
 * so nothing floats over content.
 */
export function ProductShowcase() {
  return (
    <section className="bg-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:py-20">
        <p className="mx-auto w-fit rounded-full border border-slate-300 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
          All in one
        </p>
        <h2 className="mx-auto mt-5 max-w-3xl text-center font-display text-4xl font-extrabold leading-tight text-slate-900 sm:text-5xl">
          One Account. <span className="text-brand-600">Every Opportunity.</span>
        </h2>
        <p className="mx-auto mt-4 max-w-2xl text-center text-base leading-relaxed text-slate-600 sm:text-lg">
          Search live listings, track every application, and keep your profile ready for the
          next move.
        </p>

        {/* Mobile chips replace the floating callouts */}
        <div className="mt-8 flex flex-wrap justify-center gap-2.5 lg:hidden">
          {[...LEFT_CALLOUTS, ...RIGHT_CALLOUTS].map((callout) => (
            <span
              key={callout.label}
              className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm"
            >
              <span className="text-midnight">{callout.icon}</span>
              {callout.label}
            </span>
          ))}
        </div>

        <div className="mt-10 grid items-center gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.3fr)_minmax(0,1fr)] lg:gap-8">
          {/* Left callouts */}
          <div className="hidden self-stretch py-8 lg:flex lg:flex-col lg:justify-between lg:gap-8">
            {LEFT_CALLOUTS.map((callout) => (
              <Pill key={callout.label} callout={callout} />
            ))}
          </div>

          {/* Laptop mockup */}
          <div className="relative pb-3">
            <div className="overflow-hidden rounded-xl border-[3px] border-slate-800 bg-white shadow-2xl">
              {/* Browser chrome */}
              <div className="flex items-center gap-2 border-b border-slate-200 bg-slate-100 px-3 py-2">
                <span className="h-2.5 w-2.5 rounded-full bg-red-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                <span className="ml-2 flex-1 truncate rounded bg-white px-2 py-0.5 text-[10px] text-slate-500 ring-1 ring-slate-200">
                  merokhoj.com/jobs
                </span>
              </div>

              <div className="flex min-h-[280px] sm:min-h-[340px]">
                {/* Sidebar */}
                <nav className="hidden w-36 shrink-0 bg-midnight px-3 py-4 sm:block" aria-hidden>
                  <p className="px-2 font-display text-[10px] font-bold uppercase tracking-widest text-glacier/70">
                    MeroKhoj
                  </p>
                  <ul className="mt-3 space-y-1">
                    {SIDEBAR.map((item, i) => (
                      <li
                        key={item}
                        className={`flex items-center gap-2 rounded px-2 py-1.5 text-[11px] font-semibold ${
                          i === 0 ? 'bg-white/10 text-white' : 'text-glacier/80'
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-glacier" />
                        {item}
                      </li>
                    ))}
                  </ul>
                </nav>

                {/* Main panel */}
                <div className="flex-1 p-3 sm:p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                        Good morning
                      </p>
                      <h3 className="font-display text-sm font-extrabold text-slate-900 sm:text-base">
                        Aarav
                      </h3>
                    </div>
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-700">
                      A
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {STATS.map((stat) => (
                      <div
                        key={stat.label}
                        className="rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2"
                      >
                        <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                          {stat.label}
                        </p>
                        <p className="font-display text-lg font-extrabold leading-tight text-slate-900">
                          {stat.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 space-y-2">
                    {ROWS.map((row) => (
                      <div
                        key={row.title}
                        className="flex items-center gap-2 rounded-lg border border-slate-100 px-2.5 py-2"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-bold text-slate-900">
                            {row.title}
                          </p>
                          <p className="truncate text-[9px] text-slate-500">{row.sub}</p>
                        </div>
                        <span className="hidden shrink-0 rounded bg-brand-50 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-brand-700 sm:block">
                          {row.tag}
                        </span>
                        <span className="shrink-0 rounded bg-brand-600 px-1.5 py-0.5 text-[9px] font-bold text-white">
                          Apply
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
            {/* Laptop base */}
            <div
              aria-hidden
              className="absolute bottom-0 left-1/2 h-3 w-[104%] -translate-x-1/2 rounded-b-lg bg-slate-400"
            />
          </div>

          {/* Right callouts */}
          <div className="hidden self-stretch py-8 lg:flex lg:flex-col lg:justify-between lg:gap-8">
            {RIGHT_CALLOUTS.map((callout) => (
              <Pill key={callout.label} callout={callout} mirror />
            ))}
          </div>
        </div>

        {/* Big CTA */}
        <div className="mk-rise mt-12 flex justify-center" style={{ '--mk-delay': '120ms' } as React.CSSProperties}>
          <Link href="/jobs" className="lift btn-primary px-8 py-4 text-base">
            Explore Live Jobs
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
