"use client";

import { formatEuro } from "@/lib/format";
import { Field, Segmented } from "@/components/decision/kit";
import { WALK_LEVELS, type WalkLevel, type WalkTimes } from "@/hooks/use-booking-costs";
import Link from "next/link";

/** Cost of moving a guest to another hotel: Low, Usual or High, each a number
    of times the month's rate that the hotel sets in Settings. */
export function WalkCost({
  level,
  times,
  onChange,
  rate,
}: {
  level: WalkLevel;
  times: WalkTimes;
  onChange: (l: WalkLevel) => void;
  rate: number | null;
}) {
  const multiple = times[WALK_LEVELS.findIndex((l) => l.value === level)];
  return (
    <Field
      label="Cost of moving a guest to another hotel"
      hint={
        <>
          {rate != null ? `About ${formatEuro(multiple * rate)} per guest: ` : ""}
          {rate != null ? "the room there, transport and goodwill." : "The room there, transport and goodwill."}{" "}
          <Link href="/settings#costs" className="font-medium text-primary-ink hover:underline">Change the numbers</Link>
        </>
      }
    >
      <Segmented ariaLabel="Cost of moving a guest" options={WALK_LEVELS} value={level} onChange={onChange} />
    </Field>
  );
}
