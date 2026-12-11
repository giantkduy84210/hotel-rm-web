import type { Level } from "@/hooks/use-night-levels";
import type { Next } from "@/components/next-step";
import type { MonthAhead } from "@/lib/types";

export interface NightPoint {
  date: string;
  level: Level;
  rooms: number;
}

/** "Sat 2 Sept". */
export function nightLabel(iso: string) {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

const weekdayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-GB", { weekday: "long" });

/** What the coming nights ask for, from how many are full or quiet and how far.
    Every sentence quotes the hotel's own figures. */
export function comingNext(strip: NightPoint[], capacity: number, limitMonth: number): Next {
  const full = strip.filter((n) => n.level === "full");
  const quiet = strip.filter((n) => n.level === "quiet");
  if (full.length > 0) {
    const top = full.reduce((a, b) => (b.rooms > a.rooms ? b : a));
    const days = new Set(full.map((n) => weekdayOf(n.date)));
    const pattern = full.length > 1 && days.size === 1 ? ` They all fall on a ${[...days][0]}.` : "";
    return {
      why: `${full.length} ${full.length === 1 ? "night is" : "nights are"} nearly sold out.${pattern} The busiest is ${nightLabel(top.date)}, with ${top.rooms} of ${capacity} rooms expected.`,
      means: "On a night like that, a room given to a group is a room you cannot sell to a guest paying more, and a guest who does not turn up leaves a room empty.",
      text: "Do not quote groups below the usual rate for those nights, and check how many bookings to take.",
      href: `/booking-limits?month=${limitMonth}`,
      cta: "Booking limits",
    };
  }
  if (quiet.length > 0) {
    const low = quiet.reduce((a, b) => (b.rooms < a.rooms ? b : a));
    return {
      why: `${quiet.length} ${quiet.length === 1 ? "night is" : "nights are"} quiet. The quietest is ${nightLabel(low.date)}, with ${low.rooms} of ${capacity} rooms expected.`,
      means: "A room that stays empty earns nothing, and on these nights a group does not take a room from anyone.",
      text: "Quote the groups that ask.",
      href: "/group-quote",
      cta: "Group quote",
    };
  }
  return {
    why: `None of the next ${strip.length} nights is close to sold out or empty.`,
    means: "No night needs a special step.",
    text: "Keep selling as usual.",
  };
}

/** Said only when last year's first month filled more nights than the forecast
    shows, which is when an average view misleads. */
export function averageNote(strip: NightPoint[], monthsAhead: MonthAhead[] | undefined): string | null {
  const first = strip[0]?.date.slice(0, 7);
  const then = monthsAhead?.find((m) => m.month === first);
  if (!first || !then || then.full_nights_last_year <= strip.filter((n) => n.level === "full").length) return null;
  const month = new Date(`${first}-01T00:00:00`).toLocaleDateString("en-GB", { month: "long" });
  return `Expected rooms are an average, so more nights can fill than shown: last ${month}, ${then.full_nights_last_year} of ${then.days} did.`;
}
