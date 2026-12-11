"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { cn } from "cn";

/** One suggestion: what the figures say, what that means, what to do. */
export interface Next {
  /** What the figures say, with the hotel's own numbers. */
  why: string;
  /** What that means for the hotel. */
  means: string;
  /** What to do about it, and the button that does it. */
  text?: string;
  href?: string;
  cta?: string;
  /** A button that acts on the same screen instead of opening another. */
  onAct?: () => void;
}

export function QuickLink({
  href,
  icon,
  children,
  className,
  arrow = true,
  primary = false,
}: {
  href: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  arrow?: boolean;
  primary?: boolean;
}) {
  return (
    <Link
      href={href}
      className={cn(
        "group inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium transition-colors",
        primary ? "border-primary bg-primary text-primary-foreground hover:bg-primary/90" : "text-foreground hover:border-primary hover:text-primary-ink",
        className,
      )}
    >
      {icon}
      {children}
      {arrow ? <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" /> : null}
    </Link>
  );
}

/** The finding and what it means, then the next step with the button that does it. */
export function NextStep({ next, note }: { next: Next; note?: string | null }) {
  return (
    <div className="space-y-2 rounded-lg border border-primary/25 bg-primary/5 px-3 py-2.5 text-[14px] text-foreground">
      <p>
        {next.why} <span className="text-foreground/80">{next.means}</span>
      </p>
      {note ? <p className="text-[13px] text-muted-foreground">{note}</p> : null}
      {next.text ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <p className="min-w-0 flex-1 font-medium">{next.text}</p>
          {next.href && next.cta ? <QuickLink href={next.href} primary>{next.cta}</QuickLink> : null}
          {!next.href && next.onAct && next.cta ? (
            <button type="button" onClick={next.onAct} className="inline-flex items-center gap-1.5 rounded-lg border border-primary bg-primary px-3 py-1.5 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary/90">
              {next.cta}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
