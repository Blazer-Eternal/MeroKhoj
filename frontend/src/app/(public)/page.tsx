import Link from 'next/link';
import { serverList } from '@/services/server-api';
import { TopJobsTabs } from '@/components/home/TopJobsTabs';
import { TopEmployersStrip } from '@/components/home/TopEmployersStrip';
import { EverythingYouNeed } from '@/components/home/EverythingYouNeed';
import { ProductShowcase } from '@/components/home/ProductShowcase';
import { AppDownloadBand } from '@/components/home/AppDownloadBand';
import { CountUp } from '@/components/home/CountUp';
import { CategoryTiles } from '@/components/home/CategoryTiles';
import { LatestOpenings } from '@/components/home/LatestOpenings';
import { Hero3D } from '@/components/hero3d/Hero3D';
import TextType from '@/components/TextType';
import InfiniteSpiral from '@/components/InfiniteSpiral';
import RippleDistortion from '@/components/RippleDistortion';
import type { Company, Job, JobCategory, Location } from '@/types';
import { EMPLOYMENT_TYPE_LABELS } from '@/lib/constants';
import { formatSalaryRange, timeAgo } from '@/utils/format';

export const dynamic = 'force-dynamic';

const HERO_CHIPS = [
  { label: 'All Jobs', href: '/jobs' },
  { label: 'Jobs by Function', href: '/job-categories' },
  { label: 'Jobs by Title', href: '/jobs' },
  { label: 'Jobs by Industry', href: '/job-categories#industries' },
  { label: 'Jobs by Location', href: '/job-categories#locations' },
];

/** Rotating typed lines: trending searches under the beat 1 chips. */
const TRENDING_SEARCHES = [
  'React developer in Kathmandu',
  'Work from home jobs',
  'Banking and finance roles',
  'Medical jobs in Pokhara',
];

/** Rotating typed lines under the beat 2 counters. */
const HIRING_NOW = [
  'Frontend Engineer · Kathmandu',
  'Staff Nurse · Pokhara',
  'Data Analyst · Remote',
  'Store Manager · Butwal',
];

/** Rotating typed lines in the ripple band. */
const ORG_BOARD_LINES = [
  'Frontend roles at Himalayan Digital',
  'Nursing roles at Everest Health Network',
  'Finance roles at Sagarmatha Finance',
  'Field roles at Karnali Telecom',
];

/** Employer logos circling in the InfiniteSpiral band. */
const SPIRAL_LOGOS = [
  { src: '/logos/himalayan-digital.svg', alt: 'Himalayan Digital', label: 'Himalayan Digital', href: '/companies' },
  { src: '/logos/everest-health-network.svg', alt: 'Everest Health Network', label: 'Everest Health Network', href: '/companies' },
  { src: '/logos/sagarmatha-finance.svg', alt: 'Sagarmatha Finance', label: 'Sagarmatha Finance', href: '/companies' },
  { src: '/logos/karnali-telecom.svg', alt: 'Karnali Telecom', label: 'Karnali Telecom', href: '/companies' },
  { src: '/logos/merokhoj-labs.svg', alt: 'MeroKhoj Labs', label: 'MeroKhoj Labs', href: '/companies' },
  { src: '/logos/annapurna-retail.svg', alt: 'Annapurna Retail', label: 'Annapurna Retail', href: '/companies' },
  { src: '/logos/bindu-edutech.svg', alt: 'Bindu EduTech', label: 'Bindu EduTech', href: '/companies' },
  { src: '/logos/terai-traders.svg', alt: 'Terai Traders', label: 'Terai Traders', href: '/companies' },
];

const SearchIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden className="h-5 w-5">
    <circle cx="11" cy="11" r="7" />
    <path strokeLinecap="round" d="M20 20l-3.5-3.5" />
  </svg>
);

/** Platform counter, dressed for the navy story backdrop. */
function HeroStat({
  label,
  value,
  children,
}: {
  label: string;
  value: number;
  children: React.ReactNode;
}) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/10 text-glacier ring-1 ring-white/20">
        {children}
      </span>
      <div>
        <p className="font-display text-3xl font-extrabold leading-none text-white">
          <CountUp value={value} />
        </p>
        <p className="mt-1.5 text-sm font-medium text-glacier/80">{label}</p>
      </div>
    </div>
  );
}

async function getHomeData() {
  const [jobsRes, companiesRes, categoriesRes, locationsRes] = await Promise.allSettled([
    serverList<Job>('/jobs', { perPage: 48 }),
    serverList<Company>('/companies', { perPage: 100 }),
    serverList<JobCategory>('/job-categories', { perPage: 100 }),
    serverList<Location>('/locations', { perPage: 100 }),
  ]);

  const jobs = jobsRes.status === 'fulfilled' ? jobsRes.value.data : [];
  const companies = companiesRes.status === 'fulfilled' ? companiesRes.value.data : [];
  const categories = categoriesRes.status === 'fulfilled' ? categoriesRes.value.data : [];
  const locations = locationsRes.status === 'fulfilled' ? locationsRes.value.data : [];

  const jobsTotal = Number(jobsRes.status === 'fulfilled' ? jobsRes.value.meta.total ?? jobs.length : jobs.length);
  const companiesTotal = Number(
    companiesRes.status === 'fulfilled' ? companiesRes.value.meta.total ?? companies.length : companies.length,
  );

  return {
    jobs,
    companies,
    categories,
    locations,
    jobsTotal,
    companiesTotal,
    failed: jobsRes.status === 'rejected',
  };
}

export default async function HomePage() {
  const { jobs, companies, categories, locations, jobsTotal, companiesTotal, failed } =
    await getHomeData();

  const companyById = new Map(companies.map((company) => [company.id, company]));
  const categoryCounts = new Map<string, number>();
  for (const job of jobs) {
    if (job.category_id) {
      categoryCounts.set(job.category_id, (categoryCounts.get(job.category_id) ?? 0) + 1);
    }
  }

  const [firstJob, secondJob] = jobs;
  const firstCompany = firstJob ? (firstJob.company ?? companyById.get(firstJob.company_id)) : undefined;
  const secondCompany = secondJob ? (secondJob.company ?? companyById.get(secondJob.company_id)) : undefined;

  const latest = [...jobs]
    .sort((a, b) => Date.parse(b.published_at ?? b.created_at) - Date.parse(a.published_at ?? a.created_at))
    .slice(0, 8);

  const featuredCategories = [...categories]
    .sort((a, b) => (categoryCounts.get(b.id) ?? 0) - (categoryCounts.get(a.id) ?? 0))
    .slice(0, 12);

  return (
    <div className="relative overflow-x-clip">
      {/* Six one-viewport beats behind the fixed compass scene. */}
      <Hero3D>
        {/* Beat 1 — the search. pt-16 keeps the copy tight under the header
            on phones so the chip row clears the dial by 30px+. */}
        <section className="flex min-h-[85vh] flex-col justify-start overflow-hidden px-4 pt-16 sm:px-6 lg:justify-center lg:pt-0">
          <div className="mx-auto w-full max-w-7xl">
            <div className="max-w-xl">
              <h1
                className="mk-rise font-display text-4xl font-extrabold leading-[1.1] text-white sm:text-5xl"
                style={{ '--mk-delay': '40ms' } as React.CSSProperties}
              >
                Find the job that fits <span className="text-glacier">your life</span>
              </h1>
              <p
                className="mk-rise mt-3 max-w-xl text-base leading-relaxed text-glacier/90 sm:text-lg"
                style={{ '--mk-delay': '120ms' } as React.CSSProperties}
              >
                Search verified openings across Nepal, save the ones worth coming back to, and
                follow every application from submitted to offer.
              </p>

              <form
                action="/jobs"
                method="GET"
                className="mk-rise mt-6 flex max-w-2xl gap-2 rounded-xl bg-white p-2 shadow-lg ring-1 ring-slate-900/5"
                style={{ '--mk-delay': '200ms' } as React.CSSProperties}
              >
                <input
                  type="search"
                  name="q"
                  placeholder="Search by title, skill, or organization"
                  aria-label="Search jobs"
                  className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-glacier focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex items-center justify-center gap-2 rounded-lg bg-racing px-6 py-3 font-display text-sm font-bold text-white shadow-sm shadow-racing/30 transition-colors hover:bg-racing-deep"
                >
                  <SearchIcon />
                  Search Job
                </button>
              </form>

              <div
                className="mk-rise mt-4 flex flex-nowrap gap-2.5 overflow-x-auto pb-1 [scrollbar-width:none] sm:flex-wrap sm:pb-0 [&::-webkit-scrollbar]:hidden"
                style={{ '--mk-delay': '280ms' } as React.CSSProperties}
              >
                {HERO_CHIPS.map((chip) => (
                  <Link
                    key={chip.label}
                    href={chip.href}
                    className="whitespace-nowrap rounded-full bg-white/10 px-4 py-2 text-sm font-semibold text-glacier ring-1 ring-white/20 transition-colors hover:bg-white/20"
                  >
                    {chip.label}
                  </Link>
                ))}
              </div>

              {/* Trending searches, typed live. Desktop only: phones keep the
                  validated chip-row clearance above the dial. */}
              <div
                className="mk-rise mt-7 hidden max-w-xl lg:block"
                style={{ '--mk-delay': '360ms' } as React.CSSProperties}
              >
                <p className="text-xs font-bold uppercase tracking-wider text-glacier/80">
                  Trending now
                </p>
                <TextType
                  text={TRENDING_SEARCHES}
                  as="p"
                  className="mt-1.5 min-h-[1.75rem] font-display text-base font-bold text-white"
                  typingSpeed={48}
                  deletingSpeed={26}
                  pauseDuration={2200}
                  initialDelay={600}
                  typeEffect="fade"
                  startOnVisible
                  cursorStyle="bar"
                  cursorColor="#8BB9D9"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Beat 2 — the live board */}
        <section className="flex min-h-[85vh] flex-col justify-start overflow-hidden px-4 pt-24 sm:px-6 lg:justify-center lg:pt-0">
          <div className="mx-auto w-full max-w-7xl">
            <div className="ml-auto max-w-lg">
              <p
                className="mk-rise text-xs font-bold uppercase tracking-wider text-glacier"
                style={{ '--mk-delay': '40ms' } as React.CSSProperties}
              >
                Live on MeroKhoj
              </p>
              <div
                className="mk-rise mt-7 flex flex-wrap gap-x-10 gap-y-6"
                style={{ '--mk-delay': '120ms' } as React.CSSProperties}
              >
                <HeroStat label="Live Jobs" value={jobsTotal}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden className="h-5 w-5">
                    <rect x="3" y="7" width="18" height="13" rx="2" />
                    <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  </svg>
                </HeroStat>
                <HeroStat label="Organizations" value={companiesTotal}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden className="h-5 w-5">
                    <path d="M3 21h18M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M15 21V9h4a2 2 0 0 1 2 2v10" />
                    <path d="M9 7h2M9 11h2M9 15h2" />
                  </svg>
                </HeroStat>
                <HeroStat label="Locations" value={locations.length}>
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden className="h-5 w-5">
                    <path d="M12 21s-7-5.2-7-11a7 7 0 1 1 14 0c0 5.8-7 11-7 11z" />
                    <circle cx="12" cy="10" r="2.5" />
                  </svg>
                </HeroStat>
              </div>
              <p
                className="mk-rise mt-7 max-w-md text-sm leading-relaxed text-glacier/75"
                style={{ '--mk-delay': '200ms' } as React.CSSProperties}
              >
                Updated the moment employers publish, so what you see is open right now.
              </p>

              {/* Hiring-now lines, typed live to fill the open space under
                  the counters. Reserved height keeps the column still. */}
              <div
                className="mk-rise mt-7 max-w-md"
                style={{ '--mk-delay': '280ms' } as React.CSSProperties}
              >
                <p className="text-xs font-bold uppercase tracking-wider text-glacier/80">
                  Hiring right now
                </p>
                <TextType
                  text={HIRING_NOW}
                  as="p"
                  className="mt-1.5 min-h-[2rem] font-display text-lg font-bold leading-snug text-white sm:text-xl"
                  typingSpeed={46}
                  deletingSpeed={24}
                  pauseDuration={2200}
                  initialDelay={500}
                  typeEffect="blur"
                  startOnVisible
                  cursorStyle="bar"
                  cursorColor="#8BB9D9"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Beat 3 — exploded: what the board is made of */}
        <section className="flex min-h-[85vh] flex-col justify-start overflow-hidden px-4 pt-28 sm:px-6">
          <div className="mx-auto w-full max-w-7xl">
            <div className="max-w-lg">
              <h2
                className="mk-rise font-display text-3xl font-extrabold leading-tight text-white sm:text-4xl"
                style={{ '--mk-delay': '40ms' } as React.CSSProperties}
              >
                Every part works for you
              </h2>
              <p
                className="mk-rise mt-3 text-base leading-relaxed text-glacier/85"
                style={{ '--mk-delay': '120ms' } as React.CSSProperties}
              >
                Verified listings, one-click applications, and every detail you need before you
                apply.
              </p>

              {/* SEWN brand copy, typed live: each compass letter with its
                  direction, then the tagline. min-height holds the two-line
                  mobile height so cycling lines never shift the layout. */}
              <div
                className="mk-rise mt-8"
                style={{ '--mk-delay': '200ms' } as React.CSSProperties}
              >
                <p className="text-xs font-bold uppercase tracking-wider text-glacier">
                  Every letter points somewhere
                </p>
                <TextType
                  text={[
                    'S: Skills. South is where your strengths point.',
                    'E: Empowerment. East is where you grow.',
                    'W: Workforce. West is where teams are hiring.',
                    'N: Navigation. North is the route to your offer.',
                  ]}
                  as="p"
                  className="mt-2.5 min-h-[3.6rem] font-display text-lg font-bold leading-relaxed text-white sm:min-h-[1.9rem]"
                  typingSpeed={42}
                  deletingSpeed={22}
                  pauseDuration={2400}
                  initialDelay={500}
                  typeEffect="rise"
                  cursorStyle="bar"
                  cursorColor="#8BB9D9"
                  startOnVisible
                />
                <p className="mt-1 text-base font-semibold text-glacier">
                  Find Your Direction. Shape Your Future.
                </p>
              </div>

              {/* SEWN entry S: the full meaning of the first letter fills the
                  open lower-left space beside the dial. Desktop only, so phones
                  keep the tight copy stack and its 30px dial clearance. */}
              <div
                className="mk-rise mt-8 hidden max-w-md items-start gap-3 lg:flex"
                style={{ '--mk-delay': '280ms' } as React.CSSProperties}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 font-display text-sm font-bold text-white ring-1 ring-white/20">
                  S
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-glacier">
                    Skills
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-glacier/85">
                    Recognizing talent, identifying abilities, and discovering what
                    individuals bring to the professional world.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Beat 4 — exploded: the application pipeline */}
        <section className="flex min-h-[85vh] flex-col justify-start overflow-hidden px-4 pt-24 sm:px-6 lg:justify-center lg:pt-0">
          <div className="mx-auto w-full max-w-7xl">
            <div className="max-w-md">
              <h2
                className="mk-rise font-display text-3xl font-extrabold text-white sm:text-4xl"
                style={{ '--mk-delay': '40ms' } as React.CSSProperties}
              >
                From submitted to offer
              </h2>
              <p
                className="mk-rise mt-3 text-base leading-relaxed text-glacier/85"
                style={{ '--mk-delay': '120ms' } as React.CSSProperties}
              >
                Follow every application in one place. You always know where you stand.
              </p>
              <div
                className="mk-rise mt-8"
                style={{ '--mk-delay': '200ms' } as React.CSSProperties}
              >
                <div className="flex items-center">
                  {['Applied', 'Interview', 'Offer'].map((step, index) => (
                    <div key={step} className="flex flex-1 items-center last:flex-none">
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-full text-[10px] font-black ${
                          index === 0
                            ? 'bg-racing text-white'
                            : index === 1
                              ? 'bg-white/15 text-glacier'
                              : 'bg-white/10 text-white/50'
                        }`}
                      >
                        {index + 1}
                      </span>
                      {index < 2 && (
                        <span className={`h-0.5 flex-1 ${index === 0 ? 'bg-racing' : 'bg-white/20'}`} />
                      )}
                    </div>
                  ))}
                </div>
                <div className="mt-2 flex justify-between text-[11px] font-semibold text-glacier/75">
                  <span className="font-bold text-glacier">Applied</span>
                  <span>Interview</span>
                  <span>Offer</span>
                </div>
              </div>

              {/* SEWN entry E: second letter, typed live with the fade effect.
                  The reserved height keeps the centred column still while the
                  description types itself in. */}
              <div
                className="mk-rise mt-8 hidden max-w-md items-start gap-3 lg:flex"
                style={{ '--mk-delay': '280ms' } as React.CSSProperties}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 font-display text-sm font-bold text-white ring-1 ring-white/20">
                  E
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-glacier">
                    Empowerment
                  </p>
                  <div className="mt-1.5 min-h-[3.75rem]">
                    <TextType
                      as="p"
                      text="Empowering individuals to pursue opportunities, develop professionally, and take control of their careers."
                      className="text-sm leading-relaxed text-glacier/85"
                      typingSpeed={35}
                      initialDelay={300}
                      typeEffect="fade"
                      startOnVisible
                      loop={false}
                      cursorStyle="bar"
                      cursorColor="#8BB9D9"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Beat 5 — reassembled: live matches from the board */}
        <section className="flex min-h-[85vh] flex-col justify-start overflow-hidden px-4 pt-24 sm:px-6 lg:justify-center lg:pt-0">
          <div className="mx-auto w-full max-w-7xl">
              <div className="ml-auto w-full max-w-sm">
              <h2
                className="mk-rise font-display text-3xl font-extrabold text-white sm:text-4xl"
                style={{ '--mk-delay': '40ms' } as React.CSSProperties}
              >
                Live matches
              </h2>
              <p
                className="mk-rise mt-3 text-base text-glacier/85"
                style={{ '--mk-delay': '120ms' } as React.CSSProperties}
              >
                Roles from verified employers, newest first.
              </p>
              <div className="mt-6 space-y-4">
                {firstJob && (
                  <div
                    className="mk-rise rounded-xl border border-slate-200 bg-white p-5 shadow-xl"
                    style={{ '--mk-delay': '200ms' } as React.CSSProperties}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700">
                        <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand-600" />
                        New match
                      </span>
                      <span className="shrink-0 text-xs text-slate-400">
                        {timeAgo(firstJob.published_at ?? firstJob.created_at)}
                      </span>
                    </div>
                    <p className="mt-3 line-clamp-1 font-display text-base font-bold text-slate-900">
                      {firstJob.title}
                    </p>
                    <p className="mt-1 truncate text-sm text-slate-500">
                      {firstCompany?.name ?? 'MeroKhoj employer'} ·{' '}
                      {firstJob.job_location?.city ?? firstJob.location ?? 'Remote'}
                    </p>
                    <div className="mt-4 flex items-center gap-2">
                      <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                        {EMPLOYMENT_TYPE_LABELS[firstJob.employment_type] ?? firstJob.employment_type}
                      </span>
                      <span className="truncate rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                        {formatSalaryRange(firstJob.salary_min, firstJob.salary_max, firstJob.salary_currency)}
                      </span>
                      <Link
                        href={`/jobs/${firstJob.id}`}
                        className="ml-auto shrink-0 text-sm font-bold text-brand-600"
                      >
                        View
                      </Link>
                    </div>
                  </div>
                )}
                {secondJob && (
                  <div
                    className="mk-rise rounded-xl border border-slate-200 bg-white p-4 shadow-lg"
                    style={{ '--mk-delay': '280ms' } as React.CSSProperties}
                  >
                    <p className="line-clamp-1 text-sm font-bold text-slate-900">{secondJob.title}</p>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {secondCompany?.name ?? 'MeroKhoj employer'} ·{' '}
                      {secondJob.job_location?.city ?? secondJob.location ?? 'Remote'}
                    </p>
                    <div className="mt-3 flex items-center justify-between">
                      <span className="rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-700">
                        Applications open
                      </span>
                      <Link href={`/jobs/${secondJob.id}`} className="text-xs font-bold text-brand-600">
                        View
                      </Link>
                    </div>
                  </div>
                )}
              </div>

              {/* SEWN entry W: third letter, typed live with the blur effect. */}
              <div
                className="mk-rise mt-8 hidden max-w-md items-start gap-3 lg:flex"
                style={{ '--mk-delay': '280ms' } as React.CSSProperties}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 font-display text-sm font-bold text-white ring-1 ring-white/20">
                  W
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-glacier">
                    Workforce
                  </p>
                  <div className="mt-1.5 min-h-[3.75rem]">
                    <TextType
                      as="p"
                      text="Connecting talented individuals with employers and building meaningful professional relationships."
                      className="text-sm leading-relaxed text-glacier/85"
                      typingSpeed={35}
                      initialDelay={300}
                      typeEffect="blur"
                      startOnVisible
                      loop={false}
                      cursorStyle="bar"
                      cursorColor="#8BB9D9"
                    />
                  </div>
                </div>
              </div>
              </div>
            </div>
        </section>

        {/* Beat 6 — the close */}
        <section className="flex min-h-[85vh] flex-col justify-start overflow-hidden px-4 pt-24 sm:px-6 lg:justify-center lg:pt-0">
          <div className="mx-auto w-full max-w-7xl">
            <div className="max-w-xl">
              <h2
                className="mk-rise font-display text-3xl font-extrabold text-white sm:text-4xl"
                style={{ '--mk-delay': '40ms' } as React.CSSProperties}
              >
                Free for jobseekers
              </h2>
              <p
                className="mk-rise mt-3 text-lg leading-relaxed text-glacier/85"
                style={{ '--mk-delay': '120ms' } as React.CSSProperties}
              >
                Searching, saving and applying on MeroKhoj costs nothing.
              </p>
              <div
                className="mk-rise mt-7 flex flex-wrap gap-3"
                style={{ '--mk-delay': '200ms' } as React.CSSProperties}
              >
                <Link
                  href="/register"
                  className="rounded-lg bg-racing px-6 py-3 font-display text-sm font-bold text-white transition-colors hover:bg-racing-deep"
                >
                  Create your free profile
                </Link>
                <Link
                  href="/employer"
                  className="rounded-lg border border-white/25 px-6 py-3 font-display text-sm font-bold text-white transition-colors hover:bg-white/10"
                >
                  Employer login
                </Link>
              </div>

              {/* SEWN entry N: final letter, typed live with the rise effect. */}
              <div
                className="mk-rise mt-8 hidden max-w-md items-start gap-3 lg:flex"
                style={{ '--mk-delay': '280ms' } as React.CSSProperties}
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10 font-display text-sm font-bold text-white ring-1 ring-white/20">
                  N
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold uppercase tracking-wider text-glacier">
                    Navigation
                  </p>
                  <div className="mt-1.5 min-h-[3.75rem]">
                    <TextType
                      as="p"
                      text="Guiding people through their career journeys toward the right opportunities and professional destinations."
                      className="text-sm leading-relaxed text-glacier/85"
                      typingSpeed={35}
                      initialDelay={300}
                      typeEffect="rise"
                      startOnVisible
                      loop={false}
                      cursorStyle="bar"
                      cursorColor="#8BB9D9"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </Hero3D>

      {/* Everything below the story: opaque, above the fixed canvas. */}
      <div className="relative z-10 bg-white">
        {/* Motion band: interactive contour ripples behind a spiraling
            employer board. Continues the navy story into the page. */}
        <section className="relative overflow-hidden bg-[#031A31]">
          <div className="absolute inset-0" aria-hidden>
            <RippleDistortion
              src="/textures/topo-navy.png"
              brushSize={150}
              strength={0.16}
              swirl={1}
              rings={4}
              grayscale
              tint="#8BB9D9"
              tintAmount={0.14}
              quality="low"
              trigger="hover"
            />
          </div>
          <div className="absolute inset-0 bg-[#031A31]/55" aria-hidden />
          <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 lg:grid-cols-[1fr_1.05fr] lg:items-center lg:py-20">
            <div className="max-w-md">
              <p
                className="mk-rise text-xs font-bold uppercase tracking-wider text-glacier"
                style={{ '--mk-delay': '40ms' } as React.CSSProperties}
              >
                Verified employers
              </p>
              <h2
                className="mk-rise mt-3 font-display text-3xl font-extrabold leading-tight text-white sm:text-4xl"
                style={{ '--mk-delay': '100ms' } as React.CSSProperties}
              >
                Spin the board. Meet the{' '}
                <span className="text-glacier">teams hiring</span>.
              </h2>
              <div
                className="mk-rise mt-5"
                style={{ '--mk-delay': '180ms' } as React.CSSProperties}
              >
                <TextType
                  text={ORG_BOARD_LINES}
                  as="p"
                  className="min-h-[2.75rem] font-display text-lg font-bold leading-relaxed text-white sm:text-xl"
                  typingSpeed={46}
                  deletingSpeed={24}
                  pauseDuration={2400}
                  initialDelay={500}
                  typeEffect="blur"
                  startOnVisible
                  cursorStyle="bar"
                  cursorColor="#8BB9D9"
                />
              </div>
              <p
                className="mk-rise mt-4 text-sm leading-relaxed text-glacier/85"
                style={{ '--mk-delay': '240ms' } as React.CSSProperties}
              >
                Every organization on MeroKhoj is verified before its first posting.
                Turn the board and pick a team to see what they are open to right
                now.
              </p>
              <Link
                href="/companies"
                className="mk-rise mt-6 inline-flex rounded-lg bg-racing px-6 py-3 font-display text-sm font-bold text-white transition-colors hover:bg-racing-deep"
                style={{ '--mk-delay': '300ms' } as React.CSSProperties}
              >
                Browse all companies
              </Link>
            </div>
            <div
              className="mk-rise h-[380px] sm:h-[440px]"
              style={{ '--mk-delay': '200ms' } as React.CSSProperties}
            >
              <InfiniteSpiral
                items={SPIRAL_LOGOS}
                animationMode="auto"
                speed={0.45}
                radius={170}
                cardWidth={110}
                cardHeight={110}
                verticalSpacing={66}
                perspective={1000}
                cardsPerTurn={7}
                centerScale={1.2}
                edgeBlur={6}
                cardRadius={12}
                pauseOnHover
              />
            </div>
          </div>
        </section>

        {/* Top employers */}
        <TopEmployersStrip companies={companies} />

        {/* Top jobs */}
        <TopJobsTabs jobs={jobs} companies={companies} />

        {/* Browse by function */}
        <section className="bg-slate-50">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-slate-900">
                  Browse by Function
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Every field, one click from the live board.
                </p>
              </div>
              <Link
                href="/job-categories"
                className="text-sm font-bold text-brand-600 hover:text-brand-700"
              >
                View all
              </Link>
            </div>
            <CategoryTiles categories={featuredCategories} counts={categoryCounts} />
          </div>
        </section>

        {/* Latest openings */}
        <section className="bg-white">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
            <div className="mb-6 flex items-end justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-slate-900">
                  Latest openings
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  The most recently published roles, newest first.
                </p>
              </div>
              <Link href="/jobs" className="text-sm font-bold text-brand-600 hover:text-brand-700">
                View all
              </Link>
            </div>
            <LatestOpenings jobs={latest} />
          </div>
        </section>

        {/* Jobseeker value band */}
        <EverythingYouNeed
          title={
            <>
              Everything you need to land <span className="text-brand-600">the right role</span>
            </>
          }
          body="Build one profile, apply with a click, and follow every application from submitted to decision. Searching, saving and applying on MeroKhoj costs nothing."
          cta={{ href: '/register', label: 'Create your free profile' }}
          stat={{ value: '0', label: 'Fees for jobseekers: no premium tier, no paywalled listings' }}
          points={[
            'One profile that carries your experience, education and skills',
            'Apply to any opening without retyping your details',
            'Track every application from submitted to decision in one place',
            'Save the roles worth coming back to and get alerted when they change',
          ]}
        />

        {/* Product showcase: laptop mockup with floating feature callouts */}
        <ProductShowcase />

        {/* Employer CTA */}
        <section className="bg-brand-50">
          <div className="mx-auto flex max-w-7xl flex-col items-start gap-6 px-4 py-14 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-display text-3xl font-extrabold text-slate-900">
                Hiring? Your next teammate is already searching.
              </h2>
              <p className="mt-2 max-w-xl text-slate-600">
                Create an employer account, verify your company, and publish your first job. The
                first posting is on us.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/register"
                className="rounded-lg bg-brand-600 px-6 py-3 font-display text-sm font-bold text-white shadow-sm shadow-brand-600/25 transition-colors hover:bg-brand-700"
              >
                Post a job
              </Link>
              <Link
                href="/employer"
                className="rounded-lg border border-slate-300 bg-white px-6 py-3 font-display text-sm font-bold text-slate-700 transition-colors hover:bg-slate-50"
              >
                Employer login
              </Link>
            </div>
          </div>
        </section>

        {/* App download band: QR code, store badges, phone mockups */}
        <AppDownloadBand
          title={
            <>
              Take MeroKhoj <span className="text-brand-700">with you</span>
            </>
          }
          body="Scan the code or grab the app to keep every search, alert, and application in your pocket."
          rows={[
            { title: 'Frontend Engineer', sub: 'Himalayan Tech · Kathmandu', chip: 'Full-time' },
            { title: 'Product Designer', sub: 'Everest Labs · Remote', chip: 'Remote' },
            { title: 'Data Analyst', sub: 'Kaski Analytics · Pokhara', chip: 'Full-time' },
          ]}
          splash="New roles matched to your profile, every morning."
        />

        {failed && (
          <div className="mx-auto max-w-7xl px-4 pb-10 sm:px-6">
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
              Live listings are unavailable right now. Please try again in a moment.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
