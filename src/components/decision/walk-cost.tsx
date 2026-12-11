"use client";

import { formatEuro } from "@/lib/format";
import { Field, Segmented } from "@/components/decision/kit";

const PRESETS = [
  { value: 1.25, label: "Low" },
  { value: 1.5, label: "Usual" },
  { value: 2, label: "High" },
];

/** Cost of moving a guest to another hotel, as a share of the month's rate. */
export function WalkCost({
  multiple,
  onChange,
  rate,
}: {
  multiple: number;
  onChange: (m: number) => void;
  rate: number | null;
}) {
  const euros = rate != null ? multiple * rate : null;
  return (
    <Field
      label="Cost of moving a guest to another hotel"
      hint={
        euros != null
          ? `About ${formatEuro(euros)} per guest: the room there, transport and goodwill.`
          : "The room there, transport and goodwill."
      }
    >
      <Segmented ariaLabel="Cost of moving a guest" options={PRESETS} value={multiple} onChange={onChange} />
    </Field>
  );
}
