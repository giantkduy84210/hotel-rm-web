"use client";

import { useEffect, useRef, useState } from "react";
import { CalendarDays, TriangleAlert } from "lucide-react";
import { runM5 } from "@/lib/api";
import type { Hotel, M5Params, M5Result, M5Scenario } from "@/lib/types";
import { formatEuro, formatNumber, formatPercent } from "@/lib/format";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { AdornedInput } from "@/components/adorned-input";
import { ErrorNote } from "@/components/error-note";
import { ResultWarnings } from "@/components/result-warnings";
import { M5SensitivityChart } from "@/components/charts/m5-sensitivity-chart";
import { PLAN_MONTHS } from "@/components/what-if/m4-overbooking";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

const cap = "text-xs font-medium uppercase tracking-wide text-muted-foreground";

/**
 * Target rate: "revenue per room up X% on the same month last year -- what
 * average rate does that need?" The answer depends on how much guests react
 * to price, which the data cannot measure, so the three usual cases are shown
 * side by side and each is checked against rates the hotel has really reached.
 */
export function M5Pricing({ hotels }: { hotels: Hotel[] }) {
  void hotels;
  const { hotel, hydrated } = useSelectedHotel();
  const [month, setMonth] = useState(10);
  const [upliftInput, setUpliftInput] = useState("15");
  const [result, setResult] = useState<M5Result | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uplift = Number(upliftInput);
  const upliftOk = Number.isFinite(uplift) && uplift >= 1 && uplift <= 200;
  const monthName = PLAN_MONTHS.find((m) => m.month === month)?.label ?? "";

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
    }, 400);
    return () => clearTimeout(timer);
  }, [hydrated, upliftOk, key]);

  const rc = result?.reality_check;
  const baseYear = result?.baseline_year;
  return (
    <div className="space-y-4">
      <Card>
        <CardContent>
          <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
            <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4">
              <p className={cap}>Month to plan</p>
              <div className="grid grid-cols-2 gap-2">
                {PLAN_MONTHS.map((m) => (
                  <button
                    key={m.month}
                    type="button"
                    onClick={() => setMonth(m.month)}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-[13px] font-medium transition-colors",
                      month === m.month ? "border-primary/50 bg-primary/10 text-primary-ink" : "bg-background hover:border-primary/40",
                    )}
                  >
                    <CalendarDays className="size-3.5" aria-hidden="true" />
                    {m.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-3 rounded-xl border bg-muted/30 p-4">
              <Label htmlFor="m5-uplift" className={cap}>Revenue per room: rise wanted</Label>
              <AdornedInput id="m5-uplift" adornment="%" type="number" min={1} max={200} step={1} inputMode="decimal" value={upliftInput} onChange={(e) => setUpliftInput(e.target.value)} aria-invalid={!upliftOk} className="[&_input]:h-10 [&_input]:bg-background [&_input]:text-base [&_input]:font-semibold" />
              <p className="text-[12px] text-muted-foreground">
                {upliftOk ? `Compared with the same month of ${baseYear ?? "last year"}.` : "Enter a rise between 1% and 200%."}
              </p>
            </div>
          </div>
          {error ? <div className="mt-3"><ErrorNote message={error} /></div> : null}
        </CardContent>
      </Card>

      {running && !result ? <Skeleton className="h-56 w-full rounded-xl" /> : null}
      {result ? (
        <div className={cn("space-y-4 transition-opacity duration-300", running && "opacity-60")}>
          <ResultWarnings warnings={result.warnings} />
          <Card>
            <CardHeader>
              <CardTitle>
                To earn {formatEuro(result.target_revpar, { decimals: 2 })} per room in {monthName}
              </CardTitle>
              <CardDescription>
                {monthName.split(" ")[0]} {baseYear}: average rate {formatEuro(result.baseline.ADR_0, { decimals: 2 })},{" "}
                {formatPercent(result.baseline.occ_0 * 100, 0)} of rooms sold, {formatEuro(result.baseline.RevPAR_0, { decimals: 2 })} per room.
                The rate needed depends on how much your guests watch prices:
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 md:grid-cols-3">
                {(result.scenarios ?? []).map((s) => (
                  <ScenarioCard key={s.key} s={s} />
                ))}
              </div>
              {rc ? (
                <p className="mt-4 rounded-lg border bg-muted/30 px-3 py-2.5 text-[13px] leading-relaxed">
                  <b>What the hotel has really reached:</b> the highest average rate in this month was{" "}
                  {formatEuro(rc.highest_adr, { decimals: 2 })} ({rc.highest_year})
                  {rc.largest_yearly_rise_pct != null ? `; the biggest rise from one year to the next was about ${formatNumber(rc.largest_yearly_rise_pct, 0)}%` : ""}.
                  {(result.scenarios ?? []).some((s) => s.beyond_history) ? " A rise well beyond that is hard to get by raising the rate alone." : ""}
                </p>
              ) : null}
              <p className="mt-3 text-[13px] text-muted-foreground">
                If guests this season watch prices very closely, a higher rate brings in less per room, not more: the
                target then cannot be reached by raising the rate.
              </p>
            </CardContent>
          </Card>

          <div className="rounded-xl border bg-muted/30 p-4 text-[13px] leading-relaxed">
            <p className="mb-1.5 font-semibold text-foreground">Not included</p>
            <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
              <li>How much guests react to price is not in the data: the three levels are our assumption.</li>
              <li>Competitor prices and the economy.</li>
            </ul>
          </div>

          <details className="rounded-xl border bg-card px-4 py-3">
            <summary className="cursor-pointer select-none text-[13px] font-medium text-foreground">For analysts: assumptions and sensitivity</summary>
            <div className="mt-3 space-y-3 text-[13px] text-muted-foreground">
              <p>
                Constant-elasticity demand occ(ADR) = occ₀(ADR/ADR₀)^e with e = −0.3 / −0.5 / −0.8 (little / usual / close attention);
                goal seeking by Brent&apos;s method; occupancy capped at 100%; e ≤ −1 reported as not reachable. Baseline: same month,
                most recent year. Yearly rises seen in this month: {rc?.yearly_rises_pct.map((x) => `${formatNumber(x, 1)}%`).join(", ") || "–"}.
              </p>
              {result.reachable ? (
                <>
                  <p>How the rate needed (e = {result.elasticity}) moves when each input is up to 20% higher or lower:</p>
                  <M5SensitivityChart sensitivity={result.sensitivity} base={result.required_adr} />
                </>
              ) : null}
            </div>
          </details>
        </div>
      ) : null}
    </div>
  );
}

function ScenarioCard({ s }: { s: M5Scenario }) {
  return (
    <div className={cn("rounded-xl border p-4", s.key === "normal" ? "border-primary/30 bg-primary/[0.05]" : "bg-muted/20")}>
      <p className="text-[13px] font-medium text-foreground">{s.label}</p>
      {s.reachable && s.required_adr != null ? (
        <>
          <p className="mt-1 text-[28px] font-semibold tabular-nums text-primary-ink">{formatEuro(s.required_adr, { decimals: 2 })}</p>
          <p className="text-[12px] text-muted-foreground">
            average rate, {s.adr_increase_pct! >= 0 ? "+" : ""}{formatNumber(s.adr_increase_pct!, 0)}% · about{" "}
            {formatPercent((s.occupancy ?? 0) * 100, 0)} of rooms sold
          </p>
          {s.beyond_history ? (
            <p className="mt-2 flex items-center gap-1.5 text-[12px] font-medium text-warn-ink">
              <TriangleAlert className="size-3.5" aria-hidden="true" /> Hard to reach by raising the rate
            </p>
          ) : null}
        </>
      ) : (
        <p className="mt-2 text-[13px] text-warn-ink">{s.message}</p>
      )}
    </div>
  );
}
