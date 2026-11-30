"use client";

/**
 * Root error boundary (Next.js App Router convention).
 *
 * One throwing component -- a chart fed unexpected data, a render-time
 * crash in any page -- used to take the whole application down. This
 * boundary catches it at the page level: the layout, the navigation and
 * the API status pill survive, the page content is replaced by a notice
 * with a retry button, and the browser stays on the same route.
 */

import { useEffect } from "react";
import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function RouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // surface the error in the console for diagnosis (the boundary swallows
    // it from the UI, not from the developer)
    console.error("Route error boundary caught:", error);
  }, [error]);

  return (
    <div className="flex min-h-[50vh] items-center justify-center">
      <div
        role="alert"
        className="w-full max-w-md rounded-xl border bg-card p-6 text-center shadow-pop"
      >
        <div className="mx-auto flex size-11 items-center justify-center rounded-full bg-down/10 text-down">
          <TriangleAlert className="size-5" strokeWidth={2} aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-[15px] font-semibold text-foreground">
          This page hit an unexpected error
        </h1>
        <p className="mt-1.5 text-sm text-muted-foreground">
          The rest of the application is still working — try again, or use
          the navigation to move to another page.
        </p>
        {error.digest ? (
          <p className="mt-3 font-mono text-[11px] text-muted-foreground/70">
            {error.digest}
          </p>
        ) : null}
        <Button onClick={reset} className="mt-5">
          <RefreshCw className="size-4" />
          Try again
        </Button>
      </div>
    </div>
  );
}
