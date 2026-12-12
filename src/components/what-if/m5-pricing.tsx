"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SaveDecision } from "@/components/decision/save-decision";
import { fetchOverview, runM5 } from "@/lib/api";
import type { Hotel, M5Params, M5Result, M5Scenario } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useNightLevels } from "@/hooks/use-night-levels";
import { REACTIONS as LEVELS, usePriceSensitivity } from "@/hooks/use-price-sensitivity";
import { NextStep, type Next } from "@/components/next-step";
import { AdornedInput } from "@/components/adorned-input";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { Answer, Facts, Field, MonthPicker, PLAN_MONTHS, Segmented, TaskLayout, Waiting } from "@/components/decision/kit";
import { Skeleton } from "@/components/ui/skeleton";

type Reaction = M5Scenario["key"];

const LONG: Record<Reaction, string> = {
  little: "Guests pay little attention to price",
  normal: "Guests react to price as usual",
  strong: "Guests watch prices closely",
};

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
  const { levels } = useNightLevels();
  const [fullNights, setFullNights] = useState<Record<number, number>>({});
  useEffect(() => {
    if (!hydrated) return;
    let live = true;
    fetchOverview(hotel, levels.full)
      .then((o) => live && setFullNights(Object.fromEntries(o.months_ahead.map((m) => [Number(m.month.slice(5, 7)), m.full_nights_last_year]))))
      .catch(() => live && setFullNights({}));
    return () => {
      live = false;
    };
  }, [hotel, hydrated, levels.full]);
  const sens = usePriceSensitivity();
  const [picked, setPicked] = useState<Reaction | null>(null);
  const reaction: Reaction = picked ?? sens.usual;
  const lossOf = (r: Reaction) => sens.loss[LEVELS.findIndex((l) => l.value === r)];
  const [result, setResult] = useState<M5Result | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uplift = Number(upliftInput);
  const upliftOk = Number.isFinite(uplift) && uplift >= 1 && uplift <= 200;
  const monthLabel = PLAN_MONTHS.find((m) => m.month === month)?.label ?? "";
  const monthOnly = monthLabel.split(" ")[0];

  const key = JSON.stringify({ hotel, month, year: 2017, target_uplift: uplift / 100, ...(sens.sensitivities ? { sensitivities: sens.sensitivities } : {}), elasticity: sens.sensitivities ? sens.sensitivities[LEVELS.findIndex((l) => l.value === reaction)] : undefined } satisfies M5Params);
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
        hint={
          upliftOk
            ? result && result.month === month && !running
              ? `${uplift}% on ${formatEuro(result.baseline.RevPAR_0, { decimals: 2 })} (${monthOnly} ${baseYear}) is ${formatEuro(result.target_revpar, { decimals: 2 })} per room.`
              : `Rise on ${monthOnly} ${baseYear ?? "last year"}.`
            : upliftInput === ""
              ? `The rise you want on ${monthOnly} last year.`
              : "Enter a rise between 1% and 200%."
        }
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
          className="[&_input]:h-11 [&_input]:text-base [&_input]:font-semibold"
        />
      </Field>
      <Field
        label="How much do your guests watch prices?"
        hint={
          <>
            A 10% higher rate sells about {lossOf(reaction)}% fewer rooms.{" "}
            <Link href="/settings#price" className="font-medium text-primary-ink hover:underline">Change the numbers</Link>
          </>
        }
      >
        <Segmented ariaLabel="How much guests watch prices" options={LEVELS} value={reaction} onChange={setPicked} />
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
  const occNow = s?.occupancy != null ? formatPercent(s.occupancy * 100, 0) : null;
  const occThen = formatPercent(result.baseline.occ_0 * 100, 0);
  const big = rc?.largest_yearly_rise_pct;
  const beyond = Boolean(s?.beyond_history);

  /* What the answer means for this month, from the hotel's own figures. */
  const fullLastYear = fullNights[month] ?? 0;
  const next: Next | null = !s
    ? null
    : reached
      ? {
          why: `To earn ${formatEuro(result.target_revpar, { decimals: 2 })} per room you would set ${formatEuro(s.required_adr!, { decimals: 2 })}, ${formatNumber(s.adr_increase_pct ?? 0, 0)}% above ${monthOnly} ${baseYear}'s ${formatEuro(result.baseline.ADR_0, { decimals: 2 })}. ${big != null ? `The hotel has raised this rate by up to about ${formatNumber(big, 0)}% in a year before. ` : ""}The price is rooms: about ${occNow} of rooms would sell instead of ${occThen}.`,
          means: beyond ? "That is more than the property has done before, so the goal may be too high." : "The higher rate more than makes up for the rooms lost, and it is a rise the hotel has made before.",
          text: beyond
            ? "Try a lower goal until the rate stays within what the property has done."
            : fullLastYear > 0
              ? `${monthOnly} had ${fullLastYear} full ${fullLastYear === 1 ? "night" : "nights"} last year. Set this rate, then look at how many bookings to take on nights like that.`
              : "Set this rate.",
          ...(!beyond && fullLastYear > 0 ? { href: `/booking-limits?month=${month}`, cta: "Booking limits" } : {}),
        }
      : {
          why: `With guests watching prices this closely, no rate gives ${formatNumber(uplift, 0)}% more per room.`,
          means: "A higher rate loses rooms faster than it adds to the rate.",
          text: "Lower the goal.",
        };

  return (
    <TaskLayout inputs={inputs}>
      <ResultWarnings warnings={result.warnings} />
      <Answer
        dim={running}
        label={`Average rate to set in ${monthLabel}`}
        value={reached ? formatEuro(s!.required_adr!, { decimals: 2 }) : "Not reachable"}
        unit={reached ? "per room sold" : undefined}
        status={reached ? (beyond ? { tone: "warn", text: "More than before" } : { tone: "good", text: "In line with the past" }) : { tone: "bad", text: "Not reachable" }}
      >
        {reached ? (
          <>
            Earns <b className="text-foreground">{formatEuro(result.target_revpar, { decimals: 2 })} per room</b>, {signed(uplift)} on {monthOnly} {baseYear}.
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

      {next ? <NextStep next={next} /> : null}

      <Facts
        dim={running}
        title={`${monthOnly}: last year and now`}
        rows={[
          {
            label: `Average rate, ${monthOnly} ${baseYear}`,
            hint: `${occThen} of rooms sold, ${formatEuro(result.baseline.RevPAR_0, { decimals: 2 })} per room${rc && rc.highest_year === baseYear ? ", the highest rate on record" : ""}`,
            value: formatEuro(result.baseline.ADR_0, { decimals: 2 }),
          },
          ...(rc && rc.highest_year !== baseYear
            ? [{ label: `Highest average rate ever in ${monthOnly}`, value: `${formatEuro(rc.highest_adr, { decimals: 2 })} (${rc.highest_year})` }]
            : []),
          ...(big != null
            ? [{ label: "Biggest rise in the rate from one year to the next", value: `about ${formatNumber(big, 0)}%` }]
            : []),
        ]}
      />

      {others.length ? (
        <div className="space-y-2">
          <Facts
            dim={running}
            title="If guests react differently"
            rows={others.map((o) => ({
              label: LONG[o.key],
              hint: `${lossOf(o.key)}% fewer rooms for a 10% rise${o.reachable && o.beyond_history ? " · more than before" : ""}`,
              value: o.reachable && o.required_adr != null ? formatEuro(o.required_adr, { decimals: 2 }) : "not reachable",
              tone: (o.reachable ? (o.beyond_history ? "warn" : undefined) : "bad") as "warn" | "bad" | undefined,
            }))}
          />
          <p className="px-1 text-[13px] text-muted-foreground">
            The more guests watch prices, the more rooms a higher rate loses, so the rate has to go higher to earn the same per room.
          </p>
        </div>
      ) : null}
    </TaskLayout>
  );
}
