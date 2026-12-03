/** "2016-08-15" + 3 -> "Mon 15 Aug – Wed 17 Aug". */
export function stayRange(isoDate: string, nights: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || nights < 1) return null;
  const start = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(start.getTime())) return null;
  const end = new Date(start);
  end.setDate(end.getDate() + nights - 1);
  const sameYear = start.getFullYear() === end.getFullYear();
  const fmt = (d: Date) => {
    const parts = new Intl.DateTimeFormat("en", {
      weekday: "short",
      day: "numeric",
      month: "short",
      ...(sameYear ? {} : { year: "numeric" }),
    }).formatToParts(d);
    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? "";
    return `${get("weekday")} ${get("day")} ${get("month")}${
      sameYear ? "" : ` ${get("year")}`
    }`;
  };
  const startLabel = fmt(start);
  const endLabel = fmt(end);
  return start.getTime() === end.getTime()
    ? startLabel
    : `${startLabel} – ${endLabel}`;
}


/** Last night of a stay as an ISO date: arrival + nights - 1. */
export function lastNight(isoDate: string, nights: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate) || nights < 1) return null;
  const d = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(d.getTime())) return null;
  d.setDate(d.getDate() + nights - 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
