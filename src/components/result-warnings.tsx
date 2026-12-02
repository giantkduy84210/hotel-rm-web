"use client";

import { TriangleAlert } from "lucide-react";
import { tidyModelText } from "@/lib/format";

/**
 * Non-fatal notices returned with a model result. M3 uses these for room
 * types priced by the month-average fallback; M1 uses them when the auto
 * method falls back. They are warnings, not run failures, so the result
 * remains usable.
 */
export function ResultWarnings({
  warnings,
}: {
  warnings?: string[] | null;
}) {
  if (!warnings || warnings.length === 0) return null;

  return (
    <div
      role="status"
      className="rounded-lg border border-warn/40 bg-warn/[0.04] px-3 py-2.5"
    >
      <p className="flex items-center gap-1.5 text-xs font-medium text-warn-ink">
        <TriangleAlert className="size-3.5" aria-hidden="true" />
        Model warnings
      </p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs leading-relaxed text-muted-foreground">
        {warnings.map((warning, index) => (
          <li key={`${index}-${warning}`}>{tidyModelText(warning)}</li>
        ))}
      </ul>
    </div>
  );
}
