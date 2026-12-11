"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDateShort } from "@/lib/format";

/* "Today" is the last day of the data. */
import { TODAY } from "@/lib/today";

export const DATA_TODAY = TODAY;

export function addIsoDays(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The month and the days ahead both follow from the arrival date. */
export function arrivalTiming(arrival: string) {
  const cutoff = Math.round(
    (Date.parse(`${arrival}T00:00:00Z`) - Date.parse(`${DATA_TODAY}T00:00:00Z`)) /
      86_400_000,
  );
  const month = Number(arrival.slice(5, 7));
  const valid = arrival.length === 10 && cutoff >= 1 && cutoff <= 30;
  return { month, cutoff, valid };
}

/**
 * The arrival night for the overbooking limit, shared by the revenue manager
 * (Overbooking tab) and the operations desk (Arrival night tab): one date in,
 * and the month and days ahead are worked out from it.
 */
export function ArrivalNightField({
  id,
  arrival,
  onChange,
}: {
  id: string;
  arrival: string;
  onChange: (iso: string) => void;
}) {
  const { cutoff, valid } = arrivalTiming(arrival);
  return (
    <div className="grid gap-3 sm:grid-cols-[minmax(240px,320px)_1fr]">
      <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4 transition-colors focus-within:border-primary/50 focus-within:bg-card">
        <Label htmlFor={id} className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
          Arrival night
        </Label>
        <Input
          id={id}
          type="date"
          min={addIsoDays(DATA_TODAY, 1)}
          max={addIsoDays(DATA_TODAY, 30)}
          value={arrival}
          onChange={(e) => onChange(e.target.value)}
          className="h-10 bg-background font-medium"
        />
      </div>
      <div className="flex items-center">
        <p className="rounded-md border bg-background px-3 py-2 text-[13px] text-foreground">
          {valid ? (
            <>
              Today is <b className="font-semibold">{formatDateShort(DATA_TODAY)}</b>, so{" "}
              <b className="font-semibold tabular-nums">{cutoff}</b>{" "}
              {cutoff === 1 ? "day" : "days"} ahead.
            </>
          ) : (
            "Pick a night within 30 days of today."
          )}
        </p>
      </div>
    </div>
  );
}
