"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { API_BASE, fetchHealth } from "@/lib/api";
import { cn } from "cn";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard" },
  { href: "/forecast", label: "Forecast" },
  { href: "/olap", label: "OLAP" },
  { href: "/what-if", label: "What-if" },
  { href: "/history", label: "History" },
] as const;

function ApiStatus() {
  const [status, setStatus] = useState<"checking" | "online" | "offline">(
    "checking",
  );

  useEffect(() => {
    let cancelled = false;
    const check = () => {
      fetchHealth()
        .then(() => {
          if (!cancelled) setStatus("online");
        })
        .catch(() => {
          if (!cancelled) setStatus("offline");
        });
    };
    check();
    const id = setInterval(check, 30_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const label =
    status === "online"
      ? "API online"
      : status === "offline"
        ? "API offline"
        : "checking API";

  return (
    <span
      title={`FastAPI backend at ${API_BASE}`}
      className="data-stamp hidden items-center gap-1.5 lg:inline-flex"
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          status === "online" && "bg-up",
          status === "offline" && "bg-down",
          status === "checking" && "animate-pulse bg-amber-dot",
        )}
      />
      {label}
    </span>
  );
}

function ThemeToggle() {
  const [theme, setTheme] = useState<"light" | "dark" | null>(null);

  /* eslint-disable-next-line react-hooks/set-state-in-effect -- one-time
     hydration of the theme class next-themes set on <html>; the class cannot
     be read during SSR render */
  useEffect(() => setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light"), []);

  const isDark = theme === "dark";

  return (
    <button
      type="button"
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      title={isDark ? "Day desk" : "Night desk"}
      onClick={() => {
        const next = isDark ? "light" : "dark";
        setTheme(next);
        document.documentElement.classList.toggle("dark", next === "dark");
        try {
          window.localStorage.setItem("theme", next);
        } catch {
          // storage unavailable; theme applies for this visit only
        }
      }}
      className="flex size-7 items-center justify-center rounded-md text-ink-secondary transition-colors hover:bg-surface-alt hover:text-ink"
    >
      {isDark ? (
        <Sun className="size-3.5" strokeWidth={1.75} />
      ) : (
        <Moon className="size-3.5" strokeWidth={1.75} />
      )}
    </button>
  );
}

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-hairline bg-chrome">
      <div className="mx-auto flex h-12 w-full max-w-[1240px] items-center gap-6 px-4 md:px-6 lg:px-8">
        {/* Wordmark */}
        <Link
          href="/"
          className="group flex shrink-0 items-baseline gap-2.5"
          aria-label="Night Audit — home"
        >
          <span className="font-display text-[17px] font-semibold italic leading-none tracking-tight text-viridian">
            Night&nbsp;Audit
          </span>
          <span className="data-stamp hidden pt-px sm:inline">
            Hotel RM DSS
          </span>
        </Link>

        {/* Nav — Inter 13px, hairline underline for the open page */}
        <nav
          aria-label="Primary"
          className="flex flex-1 items-center gap-5 overflow-x-auto"
        >
          {NAV_ITEMS.map((item) => {
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative shrink-0 py-3.5 text-[13px] font-medium transition-colors",
                  active ? "text-ink" : "text-ink-secondary hover:text-ink",
                )}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-0 bottom-0 h-0.5 bg-ink transition-opacity",
                    active ? "opacity-100" : "opacity-0",
                  )}
                />
              </Link>
            );
          })}
        </nav>

        {/* Data stamp with the amber dot */}
        <span className="data-stamp hidden shrink-0 items-center gap-2 md:inline-flex">
          <span
            aria-hidden="true"
            className="size-1.5 rounded-full bg-amber-dot"
          />
          Data as of Aug 2017 — Night Audit
        </span>

        <div className="flex shrink-0 items-center gap-3 border-l border-hairline pl-3">
          <ApiStatus />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
