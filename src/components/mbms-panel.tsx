"use client";

import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Database,
  Play,
  Search,
  ShieldCheck,
  Cpu,
  XCircle,
} from "lucide-react";
import { traceMbmsRun } from "@/lib/api";
import type { MbmsTrace, ModelCatalogEntry } from "@/lib/types";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

/* The five stages every run passes through, in the order the registry
   (hotel-rm-app/mbms.py::run_model) performs them. `key` matches the
   `step` names the trace endpoint returns. */
const STAGES = [
  { key: "registry", label: "Find the model", note: "Look it up in the catalog", Icon: Search },
  { key: "check inputs", label: "Check inputs", note: "Unknown or missing parameter? Stop", Icon: ShieldCheck },
  { key: "run model", label: "Run the model", note: "Forecast, optimiser or formula", Icon: Cpu },
  { key: "check result", label: "Check result", note: "Every key must be declared", Icon: ClipboardCheck },
  { key: "log the run", label: "Log the run", note: "Saved to the warehouse, shown in History", Icon: Database },
] as const;

/** A small, valid request for each model (the same ones the tests pin). */
const SAMPLE: Record<string, Record<string, unknown>> = {
  M1: { hotel: "H1", horizon: 28 },
  M2: { hotel: "H1", arrival_date: "2016-08-15", nights: 3, rooms: 25, rate: 100 },
  M3: {
    hotel: "H1",
    start_date: "2016-09-12",
    end_date: "2016-09-17",
    offers: [{ arrival: "2016-09-12", nights: 5, rooms: 12, room_type: "A", rate: 95 }],
  },
  M4: { hotel: "H1", month: 8, cutoff: 7 },
  M5: { hotel: "H1", month: 1, elasticity: -0.8, target_uplift: 0.2 },
};

const MODELS = ["M1", "M2", "M3", "M4", "M5"] as const;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function Chip({ children, bad = false }: { children: React.ReactNode; bad?: boolean }) {
  return (
    <span
      className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] ${
        bad ? "bg-down/15 text-down-ink" : "bg-up/10 text-up-ink"
      }`}
    >
      {children}
    </span>
  );
}

function StageBody({
  stageKey,
  step,
  modelName,
  modelId,
  totalKeys,
}: {
  stageKey: string;
  step: MbmsTrace["steps"][number];
  modelName: string;
  modelId: string;
  totalKeys: number;
}) {
  const d = step.data as Record<string, unknown>;
  if (step.status === "failed") {
    return <p className="text-xs leading-relaxed text-down-ink">{step.detail}</p>;
  }
  if (stageKey === "registry") {
    return (
      <div className="space-y-1">
        <p className="text-[13px] font-medium">
          {modelId} · {modelName}
        </p>
        <p className="text-xs text-muted-foreground">version {String(d.version)}</p>
      </div>
    );
  }
  if (stageKey === "check inputs") {
    const given = (d.given as string[]) ?? [];
    return (
      <div className="space-y-1.5">
        <div className="flex flex-wrap gap-1">
          {given.map((g) => (
            <Chip key={g}>{g}</Chip>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          {given.length} of {String(d.declared)} parameters, all valid
        </p>
      </div>
    );
  }
  if (stageKey === "run model") {
    return (
      <div className="space-y-1">
        <p className="text-2xl font-semibold tabular-nums">
          {step.ms < 1000 ? Math.round(step.ms) : (step.ms / 1000).toFixed(1)}
          <span className="ml-1 text-xs font-normal text-muted-foreground">
            {step.ms < 1000 ? "ms" : "s"}
          </span>
        </p>
        <p className="text-xs text-muted-foreground">to compute the answer</p>
      </div>
    );
  }
  if (stageKey === "check result") {
    const keys = Number(d.keys);
    const allowed = Number(d.allowed) || totalKeys;
    return (
      <div className="space-y-1.5">
        <div className="h-1.5 overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-up"
            style={{ width: `${Math.min(100, (keys / allowed) * 100)}%` }}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {keys} fields returned, none unexpected
        </p>
      </div>
    );
  }
  return (
    <div className="space-y-1">
      <p className="text-[13px] font-medium">Run #{String(d.run_id)}</p>
      <p className="text-xs text-muted-foreground">saved to the run log</p>
    </div>
  );
}

export function MbmsPanel({ models }: { models: ModelCatalogEntry[] }) {
  const [model, setModel] = useState<string>("M4");
  const [kind, setKind] = useState<"good" | "bad">("good");
  const [trace, setTrace] = useState<MbmsTrace | null>(null);
  const [shown, setShown] = useState(0);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(next: "good" | "bad") {
    setRunning(true);
    setKind(next);
    setError(null);
    setTrace(null);
    setShown(0);
    try {
      const params =
        next === "good" ? SAMPLE[model] : { ...SAMPLE[model], not_a_parameter: 1 };
      const [res] = await Promise.all([traceMbmsRun(model, params), sleep(350)]);
      setTrace(res);
      // reveal stage by stage so the run reads as a flow, not a table
      for (let i = 1; i <= res.steps.length; i++) {
        setShown(i);
        await sleep(450);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not reach the API.");
    } finally {
      setRunning(false);
    }
  }

  const meta = models.find((m) => m.model_id === model);
  const visible = trace?.steps.slice(0, shown) ?? [];
  const byStep = new Map(visible.map((s) => [s.step, s]));
  const done = !!trace && shown >= trace.steps.length;
  const total = trace ? trace.steps.reduce((a, s) => a + s.ms, 0) || 1 : 1;
  const activeIndex = running ? Math.min(shown, STAGES.length - 1) : -1;

  return (
    <Card>
      <CardHeader>
        <CardTitle>How the model base is managed (MBMS)</CardTitle>
        <CardDescription>
          Every screen runs a model through the same five stages. Pick a model and
          watch a real run go through them — or send a bad request and see where it stops.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg bg-muted p-0.5" role="group" aria-label="Model">
            {MODELS.map((m) => (
              <button
                key={m}
                type="button"
                disabled={running}
                onClick={() => {
                  setModel(m);
                  setTrace(null);
                  setShown(0);
                }}
                aria-pressed={model === m}
                className={`rounded-md px-3 py-1 font-mono text-xs font-medium transition-colors ${
                  model === m
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {m}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => run("good")}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-[13px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-60"
          >
            <Play className="size-3.5" aria-hidden="true" />
            {running && kind === "good" ? "Running…" : "Run through the MBMS"}
          </button>
          <button
            type="button"
            onClick={() => run("bad")}
            disabled={running}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[13px] font-medium hover:bg-muted disabled:opacity-60"
          >
            <XCircle className="size-3.5" aria-hidden="true" />
            {running && kind === "bad" ? "Sending…" : "Send a bad request"}
          </button>
        </div>

        <ol className="grid grid-cols-1 gap-3 md:grid-cols-5">
          {STAGES.map(({ key, label, note, Icon }, i) => {
            const s = byStep.get(key);
            const skipped = done && !s;
            const active = i === activeIndex && !s;
            const tone = s
              ? s.status === "ok"
                ? "border-up/40 bg-up/5"
                : "border-down/50 bg-down/5"
              : active
                ? "border-primary/50 bg-primary/5 animate-pulse"
                : skipped
                  ? "opacity-40"
                  : "";
            return (
              <li
                key={key}
                className={`relative min-h-[132px] rounded-xl border p-3 transition-all duration-300 ${tone}`}
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`inline-flex size-6 items-center justify-center rounded-md ${
                      s?.status === "ok"
                        ? "bg-up/15 text-up-ink"
                        : s?.status === "failed"
                          ? "bg-down/15 text-down-ink"
                          : "bg-muted text-muted-foreground"
                    }`}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-[13px] font-medium leading-tight">{label}</span>
                  {s ? (
                    s.status === "ok" ? (
                      <CheckCircle2 className="ml-auto size-4 shrink-0 text-up-ink" aria-label="passed" />
                    ) : (
                      <XCircle className="ml-auto size-4 shrink-0 text-down-ink" aria-label="failed" />
                    )
                  ) : null}
                </div>
                <div className="mt-2.5">
                  {s ? (
                    <StageBody
                      stageKey={key}
                      step={s}
                      modelName={meta?.name ?? model}
                      modelId={model}
                      totalKeys={0}
                    />
                  ) : (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {skipped ? "Not reached" : note}
                    </p>
                  )}
                </div>
                {i < STAGES.length - 1 ? (
                  <ArrowRight
                    className="absolute -right-3 top-1/2 z-10 hidden size-4 -translate-y-1/2 rounded-full bg-card text-muted-foreground md:block"
                    aria-hidden="true"
                  />
                ) : null}
              </li>
            );
          })}
        </ol>

        {done && trace ? (
          <div className="space-y-2">
            {trace.ok ? (
            <div className="flex h-2 overflow-hidden rounded-full bg-muted" aria-hidden="true">
              {trace.steps.map((s) => (
                <div
                  key={s.step}
                  title={`${s.step}: ${s.ms} ms`}
                  className={s.status === "ok" ? "bg-primary/70" : "bg-down"}
                  style={{ width: `${Math.max(3, (s.ms / total) * 100)}%` }}
                />
              ))}
            </div>
            ) : null}
            <p className="text-[13px] leading-relaxed">
              {trace.ok ? (
                <>
                  <strong>Accepted</strong> in {Math.round(total)} ms — most of it is the model
                  itself; the checks around it cost almost nothing.
                </>
              ) : (
                <>
                  <strong>Rejected before the model ran.</strong> Nothing was computed and
                  nothing was logged.
                </>
              )}
            </p>
          </div>
        ) : null}
        {error ? <p className="text-[13px] text-down-ink">{error}</p> : null}
      </CardContent>
    </Card>
  );
}
