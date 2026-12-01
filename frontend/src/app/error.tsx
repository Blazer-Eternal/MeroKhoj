'use client';

/**
 * Root error boundary — catches unhandled render/data errors anywhere in the
 * tree and offers a retry (reset re-renders the subtree) plus a way home.
 * Client component by Next.js contract: it receives the thrown error.
 */
import { useEffect } from 'react';
import Link from 'next/link';
import { Button, EmptyState } from '@/components/ui';
import { NavIcon } from '@/components/ui/icons';

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Surface it for debugging; the page itself stays user-friendly.
    console.error(error);
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="w-full max-w-lg mk-rise">
        <div className="card">
          <EmptyState
            icon={<NavIcon name="shield" className="h-10 w-10" />}
            title="Something went wrong"
            description={
              error.digest
                ? `An unexpected error occurred (ref ${error.digest}). Try again, or go back to the home page.`
                : 'An unexpected error occurred. Try again, or go back to the home page.'
            }
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={reset}>Try again</Button>
                <Link href="/" className="btn-secondary px-4 py-2 text-sm">
                  Back to home
                </Link>
              </div>
            }
          />
        </div>
      </div>
    </div>
  );
}
