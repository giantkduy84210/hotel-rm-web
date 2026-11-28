import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder with the same footprint as a chart — a warm hairline block. */
export function ChartSkeleton({ height = 320 }: { height?: number }) {
  return <Skeleton style={{ height }} className="w-full rounded-md" />;
}

/** Placeholder for a ledger strip — pulsing figures on the hairline row. */
export function LedgerSkeleton({ cells = 4 }: { cells?: number }) {
  return (
    <div className="grid border-t border-hairline-strong sm:grid-cols-2 md:grid-cols-4 md:divide-x md:divide-hairline">
      {Array.from({ length: cells }, (_, i) => (
        <div key={i} className="py-3.5 pr-4 pl-4 first:pl-0">
          <Skeleton className="h-[11px] w-24 rounded-[2px]" />
          <Skeleton
            className={`mt-2.5 h-[26px] rounded-[2px] ${i === 0 ? "w-40" : "w-28"}`}
          />
          <Skeleton className="mt-2.5 h-[12px] w-32 rounded-[2px]" />
        </div>
      ))}
    </div>
  );
}

/** Compatibility alias for the old KPI grid skeleton. */
export const KpiGridSkeleton = LedgerSkeleton;

/** Placeholder for a data table — hairline rows, no boxes. */
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-hairline">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-8 w-full rounded-[2px]" />
      ))}
    </div>
  );
}

export function PageHeaderSkeleton() {
  return (
    <div className="flex items-end justify-between gap-4">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64 rounded-[2px]" />
        <Skeleton className="h-4 w-96 rounded-[2px]" />
      </div>
      <Skeleton className="h-9 w-56 rounded-md" />
    </div>
  );
}
