/**
 * Sign-in accounts. There is no server-side authentication: the role only
 * decides which screens a person works with, it is not access control.
 */
import {
  BarChart3,
  BedDouble,
  CalendarRange,
  LayoutDashboard,
  LineChart,
  Settings,
  Tag,
  Users,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

export type Role = "rm" | "res" | "fo";

export interface Account {
  username: string;
  password: string;
  name: string;
  role: Role;
  /** The properties this person works at. A revenue manager often covers a
      cluster of hotels; reservations and the front office belong to one. */
  hotels: string[];
}

export const ACCOUNTS: Account[] = [
  { username: "linh@rm.com", password: "linh123", name: "Linh Tran", role: "rm", hotels: ["H1", "H2"] },
  { username: "minh@reservations.com", password: "minh123", name: "Minh Le", role: "res", hotels: ["H1"] },
  { username: "an@frontoffice.com", password: "an123", name: "An Nguyen", role: "fo", hotels: ["H1"] },
];

export const ROLE_TITLE: Record<Role, string> = {
  rm: "Revenue manager",
  res: "Reservations",
  fo: "Front office",
};

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
}

/** Each person's own menu; the first entry is their home screen. */
export const ROLE_MENU: Record<Role, NavItem[]> = {
  rm: [
    { href: "/", label: "Overview", icon: LayoutDashboard },
    { href: "/forecast", label: "Forecast", icon: LineChart },
    { href: "/pricing", label: "Rate for a month", icon: Tag },
    { href: "/booking-limits", label: "Booking limits", icon: BedDouble },
    { href: "/group-quote", label: "Group quote", icon: UsersRound },
    { href: "/groups-week", label: "Groups this week", icon: Users },
    { href: "/nights", label: "Coming nights", icon: CalendarRange },
    { href: "/olap", label: "Reports", icon: BarChart3 },
  ],
  res: [
    { href: "/group-quote", label: "Group quote", icon: UsersRound },
    { href: "/groups-week", label: "Groups this week", icon: Users },
  ],
  fo: [{ href: "/nights", label: "Coming nights", icon: CalendarRange }],
};

/** Settings sits at the foot of the left menu, for the roles that read full and quiet nights. */
export const SETTINGS_ITEM: NavItem = { href: "/settings", label: "Settings", icon: Settings };
export const hasSettings = (role: Role) => role !== "res";

/** Screens every role that reads full and quiet nights may open besides its menu. */
const EXTRA: Record<Role, string[]> = { rm: ["/settings"], res: [], fo: ["/settings"] };

export const homeOf = (role: Role) => ROLE_MENU[role][0].href;

export function canOpen(role: Role, pathname: string): boolean {
  if (EXTRA[role].includes(pathname)) return true;
  return ROLE_MENU[role].some((i) =>
    i.href === "/" ? pathname === "/" : pathname === i.href || pathname.startsWith(`${i.href}/`),
  );
}
