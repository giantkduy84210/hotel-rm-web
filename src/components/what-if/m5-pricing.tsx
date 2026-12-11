"use client";

import { useEffect, useRef, useState } from "react";
import { SaveDecision } from "@/components/decision/save-decision";
import { runM5 } from "@/lib/api";
import type { Hotel, M5Params, M5Result, M5Scenario } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { AdornedInput } from "@/components/adorned-input";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { Answer, Facts, Field, MonthPicker, PLAN_MONTHS, Segmented, TaskLayout, Waiting } from "@/components/decision/kit";
import { Skeleton } from "@/components/ui/skeleton";

type Reaction = M5Scenario["key"];

const REACTIONS: { value: Reaction; label: string; long: string }[] = [
  { value: "little", label: "A little", long: "Guests pay little attention to price" },
  { value: "normal", label: "As usual", long: "Guests react to price as usual" },
  { value: "strong", label: "A lot", long: "Guests watch prices closely" },
];

const signed = (x: number) => `${x >= 0 ? "+" : ""}${formatNumber(x, 0)}%`;

/**
 * Rate for a month: "revenue per room up X% on the same month last year --
 * what average rate does that take?" The person picks how much their guests
 * watch prices; the screen gives one rate and checks it against what the
 * hotel has really reached.
 */
export function M5Pricing({ hotels }: { hotels: Hotel[] }) {
  void hotels;
  const { hotel, hydrated } = useSelectedHotel();
  const [month, setMonth] = useState(10);
  /* a link from the Overview may name the month (?month=9..12) */
  useEffect(() => {
    const m = Number(new URLSearchParams(window.location.search).get("month"));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the link; the URL is not available during SSR
    if (m >= 9 && m <= 12) setMonth(m);
  }, []);
  const [upliftInput, setUpliftInput] = useState("");
  const [reaction, setReaction] = useState<Reaction>("normal");
  const [result, setResult] = useState<M5Result | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uplift = Number(upliftInput);
  const upliftOk = Number.isFinite(uplift) && uplift >= 1 && uplift <= 200;
  const monthLabel = PLAN_MONTHS.find((m) => m.month === month)?.label ?? "";
  const monthOnly = monthLabel.split(" ")[0];

  const key = JSON.stringify({ hotel, month, year: 2017, target_uplift: uplift / 100 } satisfies M5Params);
  const requestId = useRef(0);
  useEffect(() => {
    if (!hydrated || !upliftOk) return;
    const timer = setTimeout(() => {
      const mine = ++requestId.current;
      setRunning(true);
      setError(null);
      runM5(JSON.parse(key) as M5Params)
        .then((d) => mine === requestId.current && setResult(d))
        .catch((e: unknown) => mine === requestId.current && setError(e instanceof Error ? e.message : "The rate could not be worked out."))
        .finally(() => mine === requestId.current && setRunning(false));
    }, 350);
    return () => clearTimeout(timer);
  }, [hydrated, upliftOk, key]);

  const baseYear = result?.baseline_year;
  const scenarios = result?.scenarios ?? [];
  const s = scenarios.find((x) => x.key === reaction);
  const others = scenarios.filter((x) => x.key !== reaction);
  const rc = result?.reality_check;

  const inputs = (
    <>
      <MonthPicker value={month} onChange={setMonth} />
      <Field
        label="Revenue per room goal"
        htmlFor="m5-uplift"
        hint={upliftOk ? `Rise on ${monthOnly} ${baseYear ?? "last year"}.` : upliftInput === "" ? `The rise you want on ${monthOnly} last year.` : "Enter a rise between 1% and 200%."}
      >
        <AdornedInput
          id="m5-uplift"
          adornment="%"
          side="right"
          type="number"
          min={1}
          max={200}
          step={1}
          inputMode="decimal"
          value={upliftInput}
          onChange={(e) => setUpliftInput(e.target.value)}
          aria-invalid={upliftInput !== "" && !upliftOk}
          placeholder="e.g. 10"
          className="[&_input]:h-11 [&_input]:text-base [&_input]:font-semibold"
        />
      </Field>
      <Field label="How much do your guests watch prices?" hint="Pick what fits your market this season.">
        <Segmented ariaLabel="How much guests watch prices" options={REACTIONS} value={reaction} onChange={setReaction} />
      </Field>
      {error ? <ErrorNote message={error} /> : null}
    </>
  );

  if (!result) {
    return (
      <TaskLayout inputs={inputs}>
        {running ? <Skeleton className="h-64 w-full rounded-2xl" /> : <Waiting>Pick a month and a goal.</Waiting>}
      </TaskLayout>
    );
  }

  const reached = s?.reachable && s.required_adr != null;
  return (
    <TaskLayout inputs={inputs}>
      <ResultWarnings warnings={result.warnings} />
      <Answer
        dim={running}
        label={`Average rate to set in ${monthLabel}`}
        value={reached ? formatEuro(s!.required_adr!, { decimals: 2 }) : "Not reachable"}
        unit={reached ? "per room sold" : undefined}
        status={
          reached
            ? s!.beyond_history
              ? { tone: "warn", text: "Above anything reached before" }
              : { tone: "good", text: "Within what the hotel has done" }
            : { tone: "bad", text: "Raise demand, not the rate" }
        }
      >
        {reached ? (
          <>
            Earns <b className="text-foreground">{formatEuro(result.target_revpar, { decimals: 2 })} per room</b>, {signed(uplift)} on{" "}
            {monthOnly} {baseYear}, with about {formatPercent((s!.occupancy ?? 0) * 100, 0)} of rooms sold.
            <SaveDecision
              className="mt-4"
              hotel={hotel}
              screen="Rate for a month"
              summary={`${monthLabel}: average rate ${formatEuro(s!.required_adr!, { decimals: 2 })} to earn ${formatEuro(result.target_revpar, { decimals: 2 })} per room (${signed(uplift)} on ${monthOnly} ${baseYear})`}
              details={{ month, goal_pct: uplift, reaction, rate: s!.required_adr }}
            />
          </>
        ) : (
          (s?.message ?? "When guests watch prices this closely, a higher rate brings in less per room, not more.")
        )}
      </Answer>

      <Facts
        dim={running}
        title={`${monthOnly}: last year and now`}
        rows={[
          {
            label: `Average rate, ${monthOnly} ${baseYear}`,
            hint: `${formatPercent(result.baseline.occ_0 * 100, 0)} of rooms sold, ${formatEuro(result.baseline.RevPAR_0, { decimals: 2 })} per room`,
            value: formatEuro(result.baseline.ADR_0, { decimals: 2 }),
          },
          ...(reached
            ? [{ label: "Rate needed now", value: `${formatEuro(s!.required_adr!, { decimals: 2 })} (${signed(s!.adr_increase_pct ?? 0)})`, tone: (s!.beyond_history ? "warn" : "good") as "warn" | "good" }]
            : []),
          ...(rc
            ? [
                { label: `Highest average rate ever in ${monthOnly}`, value: `${formatEuro(rc.highest_adr, { decimals: 2 })} (${rc.highest_year})` },
                ...(rc.largest_yearly_rise_pct != null
                  ? [{ label: "Biggest rise from one year to the next", value: `about ${formatNumber(rc.largest_yearly_rise_pct, 0)}%` }]
                  : []),
              ]
            : []),
        ]}
      />

      {others.length ? (
        <Facts
          dim={running}
          title="If guests react differently"
          rows={others.map((o) => ({
            label: REACTIONS.find((r) => r.value === o.key)?.long ?? o.label,
            value: o.reachable && o.required_adr != null ? formatEuro(o.required_adr, { decimals: 2 }) : "not reachable",
            onClick: () => setReaction(o.key),
          }))}
        />
      ) : null}
    </TaskLayout>
  );
}
