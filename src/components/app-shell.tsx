"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  BookOpen,
  Boxes,
  History,
  LayoutDashboard,
  LineChart,
  Menu,
  Moon,
  SlidersHorizontal,
  Sun,
  X,
} from "lucide-react";
import { API_BASE, fetchHealth, fetchHotels } from "@/lib/api";
import type { Hotel } from "@/lib/types";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { cn } from "cn";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/forecast", label: "Forecast", icon: LineChart },
  { href: "/olap", label: "Explore", icon: Boxes },
  { href: "/what-if", label: "Decision", icon: SlidersHorizontal },
  { href: "/history", label: "History", icon: History },
  { href: "/models", label: "Models", icon: BookOpen },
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
        : "Checking";

  return (
    <span
      title={`FastAPI backend at ${API_BASE}`}
      className="hidden items-center gap-2 rounded-full border bg-card px-2.5 py-1 text-xs font-medium text-muted-foreground sm:inline-flex"
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          status === "online" && "bg-up",
          status === "offline" && "bg-down",
          status === "checking" && "animate-pulse bg-warn",
        )}
      />
      {label}
    </span>
  );
}

function ThemeToggle() {
  /* next-themes is the single owner of the theme: it applies the .dark class
     (attribute="class" on the provider), persists the choice, and the charts
     read the same resolvedTheme — so chrome and charts can never disagree. */
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  /* eslint-disable-next-line react-hooks/set-state-in-effect -- one-time
     mount flag: next-themes only knows the theme after hydration, so the
     icon must render neutral until the client has mounted */
  useEffect(() => setMounted(true), []);

  const isDark = mounted && resolvedTheme === "dark";

  return (
    <button
      type="button"
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className="flex size-8 items-center justify-center rounded-lg border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {isDark ? (
        <Sun className="size-4" strokeWidth={1.75} />
      ) : (
        <Moon className="size-4" strokeWidth={1.75} />
      )}
    </button>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5 px-2"
      aria-label="Hotel RM — home"
    >
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <LineChart className="size-4.5" strokeWidth={2} aria-hidden="true" />
      </span>
      <span className="text-[15px] font-semibold leading-none tracking-tight text-foreground">
        Hotel RM
      </span>
    </Link>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary" className="flex flex-col gap-1 px-3">
      {NAV_ITEMS.map((item) => {
        const active =
          item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-accent text-accent-foreground"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon
              className={cn(
                "size-4.5",
                active ? "text-primary" : "text-muted-foreground",
              )}
              strokeWidth={2}
              aria-hidden="true"
            />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { hotel, setHotel } = useSelectedHotel();
  const [hotels, setHotels] = useState<Hotel[]>([]);

  useEffect(() => {
    fetchHotels()
      .then(setHotels)
      .catch(() => setHotels([]));
  }, []);

  const selectedHotel = hotels.find((h) => h.code === hotel) ?? null;

  /* The mobile drawer closes on Escape and locks page scroll while open. */
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [menuOpen]);

  return (
    <div className="min-h-full">
      {/* ── Sidebar (desktop) ──────────────────────────────────── */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col gap-6 border-r bg-card py-5 lg:flex">
        <Brand />
        <NavLinks />
      </aside>

      {/* ── Mobile drawer ──────────────────────────────────────── */}
      {menuOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Close menu"
            className="absolute inset-0 bg-slate-900/40"
            onClick={() => setMenuOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Navigation menu"
            className="absolute inset-y-0 left-0 flex w-64 flex-col gap-6 border-r bg-card py-5 shadow-pop"
          >
            <div className="flex items-center justify-between px-2 pr-4">
              <Brand />
              <button
                type="button"
                aria-label="Close menu"
                autoFocus
                onClick={() => setMenuOpen(false)}
                className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4.5" strokeWidth={2} />
              </button>
            </div>
            <NavLinks onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      ) : null}

      {/* ── Main column ───────────────────────────────────────── */}
      <div className="flex min-h-screen flex-col lg:pl-60">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b bg-card px-4 md:px-6">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMenuOpen(true)}
            className="flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
          >
            <Menu className="size-5" strokeWidth={2} />
          </button>
          <span className="hidden text-sm font-semibold text-foreground lg:hidden">
            Hotel RM
          </span>
          <HotelSelect
            hotels={hotels}
            value={hotel}
            onChange={setHotel}
            className="hidden w-[280px] sm:flex"
          />
          <HotelSelect
            hotels={hotels}
            value={hotel}
            onChange={setHotel}
            compact
            className="flex w-[92px] sm:hidden"
          />
          {selectedHotel ? (
            <span className="flex h-9 shrink-0 items-center gap-1 rounded-lg border border-input bg-background px-2.5 text-xs text-muted-foreground">
              <span className="text-[13px] font-semibold tabular-nums text-foreground">
                {selectedHotel.capacity}
              </span>
              rooms
            </span>
          ) : null}
          <div className="ml-auto flex items-center gap-2.5">
            <ApiStatus />
            <ThemeToggle />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-6 md:px-6 md:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
