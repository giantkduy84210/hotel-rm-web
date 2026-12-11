"use client";

import { APP_NAME } from "@/lib/brand";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { BedDouble, Building2, CalendarDays, LogOut, Menu, Moon, Settings, Sun, TreePalm, X } from "lucide-react";
import { fetchHotels } from "@/lib/api";
import type { Hotel } from "@/lib/types";
import { TODAY } from "@/lib/today";
import { ROLE_MENU, ROLE_TITLE, canOpen, homeOf } from "@/lib/accounts";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useSession } from "@/hooks/use-role";
import { HotelSelect } from "@/components/hotel-select";
import { hotelLabel } from "@/lib/format";
import { cn } from "cn";

const todayLabel = new Date(`${TODAY}T00:00:00`).toLocaleDateString("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  /* eslint-disable-next-line react-hooks/set-state-in-effect -- next-themes
     only knows the theme after hydration */
  useEffect(() => setMounted(true), []);
  const isDark = mounted && resolvedTheme === "dark";
  return (
    <button
      type="button"
      aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className="flex size-8 shrink-0 items-center justify-center rounded-lg border bg-card text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
    >
      {isDark ? <Sun className="size-4" strokeWidth={1.75} /> : <Moon className="size-4" strokeWidth={1.75} />}
    </button>
  );
}

function RoomsChip({ capacity }: { capacity: number }) {
  return (
    <span
      title="Rooms in the hotel. This is an estimate taken from the busiest nights on record; confirm it against your property system."
      className="flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-input bg-background px-2.5 text-xs text-muted-foreground"
    >
      <BedDouble className="size-4 text-primary-ink" strokeWidth={1.75} aria-hidden="true" />
      <span className="text-[13px] font-semibold tabular-nums text-foreground">{capacity}</span>
      <span className="hidden sm:inline">rooms</span>
    </span>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2.5 px-4">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <BedDouble className="size-4.5" strokeWidth={2} aria-hidden="true" />
      </span>
      <span className="text-[15px] font-semibold tracking-tight text-foreground">{APP_NAME}</span>
    </div>
  );
}

function NavLinks({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  const { account } = useSession();
  if (!account) return null;
  const isActive = (href: string) => (href === "/" ? pathname === "/" : pathname.startsWith(href));
  return (
    <nav aria-label="Primary" className="flex flex-col gap-1 px-3">
      {ROLE_MENU[account.role].map((item) => {
        const active = isActive(item.href);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className={cn(
              "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                "absolute -left-3 top-1/2 w-1 -translate-y-1/2 rounded-r-full bg-primary transition-all",
                active ? "h-7 opacity-100" : "h-0 opacity-0",
              )}
            />
            <Icon className={cn("size-[18px]", active ? "text-primary" : "text-muted-foreground")} strokeWidth={2} aria-hidden="true" />
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

function UserMenu() {
  const { account, signOut } = useSession();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);
  if (!account) return null;
  const initials = account.name.split(" ").map((w) => w[0]).join("");
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`${account.name}, ${ROLE_TITLE[account.role]}`}
        onClick={() => setOpen((o) => !o)}
        className="flex items-center gap-2 rounded-lg p-1 pr-2 transition-colors hover:bg-muted"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-primary-ink">
          {initials}
        </span>
        <span className="hidden text-left md:block">
          <span className="block text-[13px] font-medium leading-tight text-foreground">{account.name}</span>
          <span className="block text-[11px] leading-tight text-muted-foreground">{ROLE_TITLE[account.role]}</span>
        </span>
      </button>
      {open ? (
        <div role="menu" className="absolute right-0 top-11 z-50 w-52 rounded-xl border bg-card p-1.5 shadow-pop">
          <div className="px-2.5 py-2 md:hidden">
            <p className="text-[13px] font-medium text-foreground">{account.name}</p>
            <p className="text-[11px] text-muted-foreground">{ROLE_TITLE[account.role]}</p>
          </div>
          {account.role !== "res" ? (
            <Link
              href="/settings"
              role="menuitem"
              onClick={() => setOpen(false)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-foreground hover:bg-muted"
            >
              <Settings className="size-4" aria-hidden="true" /> Settings
            </Link>
          ) : null}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              signOut();
              router.replace("/login");
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-[13px] text-foreground hover:bg-muted"
          >
            <LogOut className="size-4" aria-hidden="true" /> Sign out
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { account, hydrated } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const { hotel, setHotel } = useSelectedHotel();
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const onLogin = pathname === "/login";

  useEffect(() => {
    fetchHotels().then(setHotels).catch(() => setHotels([]));
  }, []);

  /* A person works only at the hotels given to them; if the one on screen is
     not theirs, switch to their first. */
  const allowed = account?.hotels ?? [];
  const allowedKey = allowed.join(",");
  useEffect(() => {
    if (allowedKey && !allowedKey.split(",").includes(hotel)) setHotel(allowedKey.split(",")[0]);
  }, [allowedKey, hotel, setHotel]);

  /* Signed out: go to sign-in. Signed in: only the person's own screens. */
  useEffect(() => {
    if (!hydrated) return;
    if (!account && !onLogin) router.replace("/login");
    else if (account && onLogin) router.replace(homeOf(account.role));
    else if (account && !onLogin && !canOpen(account.role, pathname)) router.replace(homeOf(account.role));
  }, [hydrated, account, onLogin, pathname, router]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  if (onLogin) return <>{children}</>;
  if (!hydrated || !account || !canOpen(account.role, pathname)) {
    return <div className="min-h-screen bg-background" />;
  }

  const myHotels = hotels.filter((h) => account.hotels.includes(h.code));
  const selectedHotel = hotels.find((h) => h.code === hotel) ?? null;
  const many = ROLE_MENU[account.role].length > 1;

  return (
    <div className="min-h-full">
      {many ? (
        <aside className="fixed inset-y-0 left-0 z-40 hidden w-56 flex-col gap-6 border-r bg-card py-5 lg:flex">
          <Brand />
          <NavLinks />
        </aside>
      ) : null}

      {menuOpen && many ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-slate-900/40" onClick={() => setMenuOpen(false)} />
          <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 left-0 flex w-64 flex-col gap-6 border-r bg-card py-5 shadow-pop">
            <div className="flex items-center justify-between pr-4">
              <Brand />
              <button type="button" aria-label="Close menu" autoFocus onClick={() => setMenuOpen(false)} className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted">
                <X className="size-4.5" strokeWidth={2} />
              </button>
            </div>
            <NavLinks onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      ) : null}

      <div className={cn("flex min-h-screen flex-col", many && "lg:pl-56")}>
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-card px-3 sm:gap-3 sm:px-4 md:px-6">
          {many ? (
            <button type="button" aria-label="Open menu" onClick={() => setMenuOpen(true)} className="flex size-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted lg:hidden">
              <Menu className="size-5" strokeWidth={2} />
            </button>
          ) : (
            <span className="-ml-4 hidden sm:block">
              <Brand />
            </span>
          )}
          {myHotels.length > 1 ? (
            <>
              <HotelSelect hotels={myHotels} value={hotel} onChange={setHotel} className="hidden w-[260px] sm:flex" />
              <HotelSelect hotels={myHotels} value={hotel} onChange={setHotel} compact className="flex w-[150px] sm:hidden" />
            </>
          ) : selectedHotel ? (
            <span className="flex h-9 items-center gap-2 rounded-lg border border-input bg-background px-3 text-sm font-semibold">
              {selectedHotel.code === "H1" ? <TreePalm className="size-4 text-primary-ink" aria-hidden="true" /> : <Building2 className="size-4 text-primary-ink" aria-hidden="true" />}
              <span className="hidden sm:inline">{hotelLabel(selectedHotel)}</span>
              <span className="sm:hidden">{selectedHotel.name.split(" ")[0]}</span>
            </span>
          ) : null}
          {selectedHotel ? <RoomsChip capacity={selectedHotel.capacity} /> : null}
          <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-3">
            <span className="hidden items-center gap-1.5 whitespace-nowrap text-[13px] text-muted-foreground md:flex">
              <CalendarDays className="size-4" aria-hidden="true" />
              {todayLabel}
            </span>
            <ThemeToggle />
            <UserMenu />
          </div>
        </header>
        <main className="w-full max-w-[1400px] flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
