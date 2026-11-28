import type { ReactNode } from "react";
import { cn } from "cn";

/* ════════════════════════════════════════════════════════════════
   Numbered document sections — "01 — FORECAST" in mono, serif
   title, hairline rule underneath. Titles live in the document,
   never inside the charts.
   ════════════════════════════════════════════════════════════════ */

export interface SectionHeadingProps {
  /** Zero-padded section number, e.g. "01". */
  number: string;
  title: string;
  /** A short deck under the title, set in the body face. */
  description?: ReactNode;
  /** Right-aligned controls or metadata. */
  aside?: ReactNode;
  className?: string;
}

export function SectionHeading({
  number,
  title,
  description,
  aside,
  className,
}: SectionHeadingProps) {
  return (
    <div className={cn("border-b border-hairline pb-4", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
        <div className="flex items-baseline gap-3">
          <span className="font-mono text-[11px] font-medium tracking-[0.1em] text-brass">
            {number}
          </span>
          <h2 className="font-display text-[22px] font-semibold tracking-tight text-ink">
            {title}
          </h2>
        </div>
        {aside ? (
          <div className="flex items-center gap-3 text-[12px] text-ink-secondary">
            {aside}
          </div>
        ) : null}
      </div>
      {description ? (
        <p className="mt-1.5 max-w-3xl text-[13.5px] leading-relaxed text-ink-secondary">
          {description}
        </p>
      ) : null}
    </div>
  );
}

/** A quiet block title for sub-sections inside a page. */
export function BlockTitle({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <h3
      className={cn(
        "font-display text-[16px] font-semibold tracking-tight text-ink",
        className,
      )}
    >
      {children}
    </h3>
  );
}
