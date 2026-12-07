import type { ReactNode } from 'react';

interface Props {
  title: ReactNode;
  body: string;
  /** Mini rows rendered on the list phone screen. */
  rows: { title: string; sub: string; chip: string }[];
  /** Headline shown on the splash phone screen. */
  splash: string;
}

const StoreBadge = ({
  href,
  top,
  name,
  icon,
}: {
  href: string;
  top: string;
  name: string;
  icon: ReactNode;
}) => (
  <a
    href={href}
    target="_blank"
    rel="noopener noreferrer"
    className="lift flex w-44 items-center gap-3 rounded-lg bg-slate-950 px-4 py-2.5 text-white"
  >
    {icon}
    <span className="leading-none">
      <span className="block text-[9px] font-medium uppercase tracking-wider text-slate-400">
        {top}
      </span>
      <span className="mt-1 block font-display text-sm font-semibold">{name}</span>
    </span>
  </a>
);

const PlayIcon = () => (
  <svg viewBox="0 0 24 24" aria-hidden className="h-7 w-7 shrink-0 text-white">
    <path fill="currentColor" d="M4 3.5v17l13-8.5-13-8.5z" />
  </svg>
);

const AppleIcon = () => (
  <svg
    viewBox="0 0 384 512"
    aria-hidden
    className="h-6 w-5 shrink-0 fill-current text-white"
  >
    <path d="M318.7 268.7c-.2-36.7 16.4-64.4 50-84.8-18.8-26.9-47.2-41.7-84.7-44.6-35.5-2.8-74.3 20.7-88.5 20.7-15 0-49.4-19.7-76.4-19.7C63.3 141.2 4 184.8 4 273.5q0 39.3 14.4 81.2c12.8 36.7 59 126.7 107.2 125.2 25.2-.6 43-17.9 75.8-17.9 31.8 0 48.3 17.9 76.4 17.9 48.6-.7 90.4-82.5 102.6-119.3-65.2-30.7-61.7-90-61.7-91.9zm-56.6-164.2c27.3-32.4 24.8-61.9 24-72.5-24.1 1.4-52 16.4-67.9 34.9-17.5 19.8-27.8 44.3-25.6 71.9 26.1 2 49.9-11.4 69.5-34.3z" />
  </svg>
);

/**
 * App-download band modelled on the reference screenshot: headline on the
 * left, a scannable QR code and store badges in the middle, and two phone
 * mockups on the right. The QR encodes the live site, so scanning it really
 * opens MeroKhoj on a phone. Store badges point at the product site until
 * real store listings exist.
 */
export function AppDownloadBand({ title, body, rows, splash }: Props) {
  return (
    <section className="bg-brand-100">
      <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.1fr_auto_auto_1.4fr] lg:gap-12 lg:py-16">
        <div className="sm:col-span-2 lg:col-span-1">
          <h2 className="font-display text-3xl font-extrabold leading-tight text-slate-900 sm:text-4xl">
            {title}
          </h2>
          <p className="mt-3 max-w-xl text-base leading-relaxed text-slate-700 sm:text-lg">
            {body}
          </p>
        </div>

        {/* QR code */}
        <div>
          <p className="font-display text-sm font-bold text-slate-900">Scan to open</p>
          <div className="mt-3 w-fit rounded-xl bg-white p-3 shadow-sm ring-1 ring-slate-900/5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/merokhoj-qr.svg"
              alt="QR code linking to merokhoj.com"
              width={112}
              height={112}
              className="h-28 w-28"
            />
          </div>
        </div>

        {/* Store badges */}
        <div>
          <p className="font-display text-sm font-bold text-slate-900">Get the app</p>
          <div className="mt-3 flex flex-col gap-3">
            <StoreBadge
              href="https://merokhoj.com"
              top="Get it on"
              name="Google Play"
              icon={<PlayIcon />}
            />
            <StoreBadge
              href="https://merokhoj.com"
              top="Download on the"
              name="App Store"
              icon={<AppleIcon />}
            />
          </div>
        </div>

        {/* Two phone mockups, cut off by the band like the reference. */}
        <div className="relative mx-auto hidden h-72 w-full max-w-[300px] lg:block" aria-hidden>
          <div className="absolute left-0 top-8 h-60 w-36 overflow-hidden rounded-[1.5rem] border-[3px] border-slate-800 bg-white p-2.5 shadow-xl">
            <div className="mx-auto h-1.5 w-12 rounded-full bg-slate-200" />
            <div className="mt-2.5 h-6 rounded-full bg-slate-100" />
            <div className="mt-3 space-y-3">
              {rows.map((row) => (
                <div key={row.title}>
                  <span className="inline-block rounded bg-brand-50 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide text-brand-700">
                    {row.chip}
                  </span>
                  <p className="mt-1 truncate text-[10px] font-bold text-slate-900">{row.title}</p>
                  <p className="truncate text-[9px] text-slate-500">{row.sub}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="absolute right-0 top-0 h-72 w-44 overflow-hidden rounded-[1.75rem] border-[3px] border-slate-800 bg-white p-3 shadow-2xl">
            <div className="mx-auto h-1.5 w-14 rounded-full bg-slate-200" />
            <div className="mt-4 grid h-11 w-11 place-items-center rounded-xl bg-brand-600 font-display text-xl font-black text-white">
              M
            </div>
            <p className="mt-3 font-display text-base font-extrabold text-slate-900">
              Mero<span className="text-brand-600">Khoj</span>
            </p>
            <p className="mt-1 text-[11px] font-semibold leading-snug text-slate-500">{splash}</p>
            <div className="mt-4 h-7 rounded-lg bg-slate-100" />
            <div className="mt-3 space-y-2.5">
              {rows.slice(0, 2).map((row) => (
                <div key={row.title} className="rounded-lg border border-slate-100 p-2">
                  <p className="truncate text-[10px] font-bold text-slate-900">{row.title}</p>
                  <p className="truncate text-[9px] text-slate-500">{row.sub}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
