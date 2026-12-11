"use client";

import { useEffect, useState, type ReactNode } from "react";
import { TODAY } from "@/lib/today";
import { createPortal } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  BedDouble,
  BookOpen,
  CalendarCheck,
  Boxes,
  Check,
  ConciergeBell,
  History,
  LayoutDashboard,
  LineChart,
  Menu,
  Moon,
  SlidersHorizontal,
  Sun,
  UserCog,
  X,
} from "lucide-react";
import { API_BASE, fetchHealth, fetchHotels } from "@/lib/api";
import type { Hotel } from "@/lib/types";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { ROLES, useRole, type Role } from "@/hooks/use-role";
import { HotelSelect } from "@/components/hotel-select";
import { cn } from "cn";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: LayoutDashboard },
  { href: "/forecast", label: "Forecast", icon: LineChart },
  { href: "/olap", label: "Explore", icon: Boxes },
  { href: "/what-if", label: "Decision", icon: SlidersHorizontal },
] as const;

/** Reference screens: quieter, kept apart at the bottom like settings. */
const UTILITY_ITEMS = [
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
      ? "Data connected"
      : status === "offline"
        ? "Data not reachable"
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

const ROLE_VIEW: Record<
  Role,
  { icon: typeof UserCog; screens: string[] }
> = {
  rm: {
    icon: UserCog,
    screens: ["Rate needed", "Booking limit", "Group quote", "Groups this week", "Arrival night"],
  },
  res: {
    icon: CalendarCheck,
    screens: ["Group quote", "Groups this week"],
  },
  fo: {
    icon: ConciergeBell,
    screens: ["Arrival night"],
  },
};

/** Room count that rolls up from zero each time the hotel changes. */
function RoomsChip({ capacity }: { capacity: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const k = Math.min(1, (now - t0) / 700);
      setN(Math.round(capacity * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [capacity]);
  return (
    <span
      title="Rooms available each night"
      className="group flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 text-xs text-muted-foreground transition-all animate-in fade-in zoom-in-90 duration-300 hover:-translate-y-px hover:border-primary/50 hover:shadow-sm"
    >
      <BedDouble
        className="size-4 text-primary-ink transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <span className="min-w-[2ch] text-[13px] font-semibold tabular-nums text-foreground">
        {n}
      </span>
      rooms
    </span>
  );
}

function Brand() {
  /* The logo opens the role picker: the role applies to the whole system. */
  const { role, setRole } = useRole();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<Role | null>(null);
  const current = ROLES.find((r) => r.value === role) ?? ROLES[0];

  const choose = (value: Role) => {
    if (picked) return;
    setPicked(value);
    setRole(value);
    // let the confirmation play before the dialog leaves
    window.setTimeout(() => {
      setOpen(false);
      setPicked(null);
    }, 450);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      } else if (e.key === "1" || e.key === "2" || e.key === "3") {
        choose(ROLES[Number(e.key) - 1].value);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, picked]);

  return (
    <div className="px-2">
      <button
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Hotel RM — role: ${current.label}. Change role`}
        onClick={() => setOpen(true)}
        className="flex w-full items-center gap-2.5 rounded-lg p-1 text-left transition-colors hover:bg-muted"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <LineChart className="size-4.5" strokeWidth={2} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-none tracking-tight text-foreground">
            Hotel RM
          </span>
          <span className="mt-1 block truncate text-[11px] leading-none text-muted-foreground">
            {current.label}
          </span>
        </span>
      </button>
      {open
        ? createPortal(
            <div
              className="fixed inset-0 z-[100] flex items-center justify-center bg-foreground/30 p-4 backdrop-blur-[3px] animate-in fade-in duration-200"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setOpen(false);
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Choose your role"
                className="w-full max-w-3xl rounded-2xl border bg-card p-6 shadow-pop animate-in fade-in zoom-in-90 slide-in-from-bottom-4 duration-300 ease-out"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-semibold text-foreground">
                      Choose your role
                    </h2>
                  </div>
                  <button
                    type="button"
                    aria-label="Close"
                    onClick={() => setOpen(false)}
                    className="rounded-md p-1 text-muted-foreground transition-colors hover:bg-muted"
                  >
                    <X className="size-4" aria-hidden="true" />
                  </button>
                </div>
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {ROLES.map((r, idx) => {
                    const view = ROLE_VIEW[r.value];
                    const Icon = view.icon;
                    const selected = r.value === role;
                    const justPicked = picked === r.value;
                    return (
                      <button
                        key={r.value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => choose(r.value)}
                        style={{ animationDelay: `${120 + idx * 90}ms`, animationFillMode: "backwards" }}
                        className={cn(
                          "group relative flex flex-col items-center overflow-hidden rounded-xl border p-6 text-center",
                          "animate-in fade-in slide-in-from-bottom-3 duration-400",
                          "transition-all duration-200 ease-out hover:-translate-y-1 hover:shadow-pop active:translate-y-0 active:scale-[0.98]",
                          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60",
                          justPicked && "scale-[1.03] border-primary",
                          picked && !justPicked && "scale-95 opacity-50",
                          selected
                            ? "border-primary bg-primary/[0.05]"
                            : "border-border hover:border-primary/50 hover:bg-primary/[0.03]",
                        )}
                      >
                        <span className="absolute left-3 top-3 rounded border bg-background px-1.5 font-mono text-[10px] text-muted-foreground">
                          {idx + 1}
                        </span>
                        {selected || justPicked ? (
                          <span className="absolute right-3 top-3 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground animate-in zoom-in-50 duration-300">
                            <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                          </span>
                        ) : null}
                        <span className="relative flex size-14 items-center justify-center">
                          {selected ? (
                            <span className="absolute inset-0 animate-ping rounded-full bg-primary/25 [animation-duration:2.2s]" />
                          ) : null}
                          <span
                            className={cn(
                              "relative flex size-14 items-center justify-center rounded-full transition-all duration-300",
                              "group-hover:scale-110 group-hover:-rotate-6",
                              selected || justPicked
                                ? "bg-primary text-primary-foreground"
                                : "bg-muted text-muted-foreground group-hover:bg-primary/15 group-hover:text-primary-ink",
                            )}
                          >
                            <Icon className="size-7" strokeWidth={1.75} aria-hidden="true" />
                          </span>
                        </span>
                        <span className="mt-4 text-[15px] font-semibold text-foreground">
                          {r.label}
                        </span>
                        <span className="mt-0.5 text-sm font-medium text-primary-ink">
                          {r.hint}
                        </span>
                        <span className="mt-3 flex flex-wrap justify-center gap-1">
                          {view.screens.map((sc) => (
                            <span
                              key={sc}
                              className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary-ink"
                            >
                              {sc}
                            </span>
                          ))}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <nav aria-label="Primary" className="flex flex-col gap-1 px-3">
        {NAV_ITEMS.map((item, i) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              style={{ animationDelay: `${i * 50}ms`, animationFillMode: "backwards" }}
              className={cn(
                "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium",
                "animate-in fade-in slide-in-from-left-3 duration-300",
                "transition-all hover:translate-x-1 active:scale-[0.97]",
                active
                  ? "bg-accent text-accent-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "absolute -left-3 top-1/2 w-1 -translate-y-1/2 rounded-r-full bg-primary transition-all duration-300",
                  active ? "h-7 opacity-100" : "h-0 opacity-0",
                )}
              />
              <Icon
                className={cn(
                  "size-[18px] transition-transform duration-300 group-hover:scale-125 group-hover:-rotate-6",
                  active ? "text-primary" : "text-muted-foreground group-hover:text-primary",
                )}
                strokeWidth={2}
                aria-hidden="true"
              />
              {item.label}
            </Link>
          );
        })}
      </nav>

      <nav
        aria-label="Reference"
        className="mt-auto flex flex-col gap-0.5 border-t px-3 pt-3"
      >
        {UTILITY_ITEMS.map((item) => {
          const active = isActive(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                "group flex items-center gap-3 rounded-lg px-3 py-2 text-[13px] transition-colors",
                active
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground/80 hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon
                className="size-[18px] transition-transform duration-300 group-hover:rotate-12"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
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
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-52 flex-col gap-6 border-r bg-card py-5 lg:flex">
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
      <div className="flex min-h-screen flex-col lg:pl-52">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card px-3 sm:gap-3 sm:px-4 md:px-6">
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
            <RoomsChip key={selectedHotel.code} capacity={selectedHotel.capacity} />
          ) : null}
          <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-2.5">
            <span
              title="The app plans from the last day in the hotel's records."
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border bg-card px-2 py-1 text-[11px] font-medium text-muted-foreground sm:gap-1.5 sm:px-2.5 sm:text-xs"
            >
              Today<span className="hidden sm:inline">:</span>{" "}
              <b className="font-semibold text-foreground">
                {new Date(`${TODAY}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                <span className="hidden sm:inline">{` ${TODAY.slice(0, 4)}`}</span>
              </b>
              <span className="hidden md:inline">(last day of data)</span>
            </span>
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
