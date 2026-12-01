/**
 * 404 — shown for any route with no match (Next.js app convention).
 * Server component: no data, no client hooks, just a way back.
 */
import Link from 'next/link';
import { EmptyState } from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-lg mk-rise">
        <div className="card">
          <EmptyState
            icon={<NavIcon name="search" className="h-10 w-10" />}
            title="Page not found (404)"
            description="That page does not exist, or it may have moved. Try the home page or search for a job."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link href="/" className="btn-primary px-4 py-2 text-sm">
                  Back to home
                </Link>
                <Link href="/jobs" className="btn-secondary px-4 py-2 text-sm">
                  Browse jobs
                </Link>
              </div>
            }
          />
        </div>
      </div>
    </div>
  );
}
