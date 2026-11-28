import { Skeleton } from "@/components/ui/skeleton";

/** Placeholder with the same footprint as a chart. */
export function ChartSkeleton({ height = 320 }: { height?: number }) {
  return <Skeleton style={{ height }} className="w-full rounded-xl" />;
}

/** Placeholder for the KPI stat grid. */
export function StatGridSkeleton({ cells = 4 }: { cells?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {Array.from({ length: cells }, (_, i) => (
        <div
          key={i}
          className="rounded-xl border bg-card p-5 shadow-card"
        >
          <Skeleton className="h-4 w-24" />
          <Skeleton
            className={`mt-3 h-8 ${i === 0 ? "w-36" : "w-24"}`}
          />
          <Skeleton className="mt-3 h-3.5 w-28" />
        </div>
      ))}
    </div>
  );
}

/** Compatibility alias for the previous name. */
export const KpiGridSkeleton = StatGridSkeleton;

/** Placeholder for a data table. */
export function TableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div className="space-y-2.5">
      {Array.from({ length: rows }, (_, i) => (
        <Skeleton key={i} className="h-9 w-full" />
      ))}
    </div>
  );
}

export function PageHeaderSkeleton() {
  return (
    <div className="flex items-end justify-between gap-4">
      <div className="space-y-2">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96" />
      </div>
      <Skeleton className="h-9 w-56" />
    </div>
  );
}
