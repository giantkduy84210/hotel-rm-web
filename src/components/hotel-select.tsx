"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, Check, ChevronDown, TreePalm } from "lucide-react";
import type { Hotel as HotelDTO } from "@/lib/types";
import { cn } from "cn";

interface HotelSelectProps {
  hotels: HotelDTO[];
  value: string;
  onChange: (code: string) => void;
  className?: string;
  /** Show only the hotel code (the top bar on narrow screens). */
  compact?: boolean;
}

/** Resort gets a palm tree, the city hotel a tower — the two read apart at a glance. */
function HotelIcon({ code, className }: { code: string; className?: string }) {
  const Icon = code === "H1" ? TreePalm : Building2;
  return <Icon className={className} strokeWidth={1.75} aria-hidden="true" />;
}

export function HotelSelect({
  hotels,
  value,
  onChange,
  className,
  compact = false,
}: HotelSelectProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = hotels.find((h) => h.code === value);
  const maxCap = Math.max(1, ...hotels.map((h) => h.capacity));

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className={cn("relative", className)}>
      <button
        type="button"
        aria-label="Select hotel"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "flex h-9 w-full items-center gap-2 rounded-lg border border-input bg-background px-2 text-left text-sm transition-all",
          "hover:border-primary/50 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50",
          open && "border-primary ring-2 ring-primary/20",
        )}
      >
        {/* keyed so the icon pops each time the hotel changes */}
        <span
          key={value}
          className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary-ink animate-in zoom-in-50 spin-in-12 duration-300"
        >
          <HotelIcon code={value} className="size-4" />
        </span>
        <span className="min-w-0 flex-1 truncate">
          {current ? (
            compact ? (
              <span className="font-semibold">{current.code}</span>
            ) : (
              <>
                <span className="font-semibold">{current.code}</span>
                <span className="text-muted-foreground"> · {current.name}</span>
              </>
            )
          ) : (
            "Hotel"
          )}
        </span>
        <ChevronDown
          className={cn(
            "size-4 shrink-0 text-muted-foreground transition-transform duration-200",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>

      {open ? (
        <ul
          role="listbox"
          aria-label="Hotels"
          className="absolute left-0 top-full z-50 mt-2 w-[min(320px,calc(100vw-2rem))] space-y-1.5 rounded-xl border bg-card p-1.5 shadow-pop animate-in fade-in zoom-in-95 slide-in-from-top-2 duration-200"
        >
          {hotels.map((hotel, i) => {
            const selected = hotel.code === value;
            return (
              <li key={hotel.code} role="option" aria-selected={selected}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(hotel.code);
                    setOpen(false);
                  }}
                  style={{ animationDelay: `${i * 60}ms`, animationFillMode: "backwards" }}
                  className={cn(
                    "group flex w-full items-center gap-3 rounded-lg border p-2.5 text-left transition-all duration-200 animate-in fade-in slide-in-from-top-1",
                    "hover:-translate-y-px hover:border-primary/50 hover:bg-primary/[0.04] hover:shadow-sm active:scale-[0.98]",
                    selected ? "border-primary bg-primary/[0.06]" : "border-transparent",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-10 shrink-0 items-center justify-center rounded-full transition-all duration-300 group-hover:scale-110 group-hover:-rotate-6",
                      selected
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground group-hover:bg-primary/15 group-hover:text-primary-ink",
                    )}
                  >
                    <HotelIcon code={hotel.code} className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-foreground">
                      {hotel.code} · {hotel.name}
                    </span>
                    <span className="mt-1.5 flex items-center gap-2">
                      <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <span
                          className="block h-full rounded-full bg-primary/70 transition-all duration-500"
                          style={{ width: `${(hotel.capacity / maxCap) * 100}%` }}
                        />
                      </span>
                      <span className="text-[11px] tabular-nums text-muted-foreground">
                        {hotel.capacity} rooms
                      </span>
                    </span>
                  </span>
                  {selected ? (
                    <Check
                      className="size-4 shrink-0 text-primary animate-in zoom-in-50 duration-300"
                      strokeWidth={2.5}
                      aria-hidden="true"
                    />
                  ) : null}
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
