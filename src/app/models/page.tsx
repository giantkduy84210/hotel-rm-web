"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ChevronDown } from "lucide-react";
import { fetchModelCatalog } from "@/lib/api";
import { tidyModelText } from "@/lib/format";
import type { ModelCatalogEntry } from "@/lib/types";
import { ErrorNote } from "@/components/error-note";
import { MbmsPanel } from "@/components/mbms-panel";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

/* The registry stores plain text with ASCII double hyphens and model codes
   in a few places; tidyModelText presents it in the product's own words. */

/** The API sends assumptions as a JSON object string; degrade gracefully
    to a single raw line if it ever arrives in another shape. */
function parseAssumptions(raw: string): Array<[string, string]> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const entries = Object.entries(parsed as Record<string, unknown>).filter(
        ([, v]) => typeof v === "string",
      );
      if (entries.length > 0) return entries as Array<[string, string]>;
    }
  } catch {
    // not JSON — fall through to the raw text
  }
  return [["", raw]];
}

/** Where each model can be tried in the app. */
const TRY_IT: Record<string, { href: string; label: string }> = {
  M1: { href: "/forecast", label: "Open Forecast" },
  M2: { href: "/what-if?tab=m2", label: "Try Group decision" },
  M3: { href: "/what-if?tab=m3", label: "Try Allocation" },
  M4: { href: "/what-if?tab=m4", label: "Try Overbooking" },
  M5: { href: "/what-if?tab=m5", label: "Try Pricing" },
};

/** Plain-language reading of the registry's classification tags. */
const TAG_HELP: Record<string, string> = {
  predictive: "Predicts what will happen",
  "optimisation via analytic formula": "Closed-form optimum",
  "optimisation via algorithm": "Solved by an optimiser",
  "optimisation via analytic formula, verified by simulation":
    "Closed-form optimum, checked by simulation",
  "what-if by formula": "What-if by formula",
  static: "Decides once",
  dynamic: "Updates as time passes",
  certainty: "Treats demand as known",
  risk: "Accounts for random demand",
  uncertainty: "Assumes the key parameter",
  tactical: "Weeks to months ahead",
};

function lastRunLabel(model: ModelCatalogEntry): string {
  return `${model.runs.toLocaleString()} runs logged${
    model.last_run
      ? ` · last ${new Date(model.last_run + "Z").toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`
      : ""
  }`;
}

/** The chosen model: what it answers, how it works, where it stops. */
function ModelDetail({ model }: { model: ModelCatalogEntry }) {
  const tryIt = TRY_IT[model.model_id];
  const assumptions = parseAssumptions(model.assumptions);
  const tags = [
    ...model.model_group.split(","),
    ...model.classification.split(";"),
  ]
    .map((c) => c.trim())
    .filter(Boolean);

  return (
    <Card key={model.model_id} className="animate-in fade-in slide-in-from-right-2 duration-300">
      <CardContent className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-80 space-y-1.5">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 items-center rounded-lg bg-primary/10 px-2 font-mono text-xs font-semibold text-primary-ink">
                {model.model_id}
              </span>
              <h2 className="text-xl font-semibold tracking-tight text-foreground">
                {model.name}
              </h2>
              <span className="font-mono text-xs text-muted-foreground">v{model.version}</span>
            </div>
            <p className="max-w-2xl text-[14px] leading-relaxed text-foreground/80">
              {tidyModelText(model.purpose)}
            </p>
            <p className="text-xs tabular-nums text-muted-foreground">{lastRunLabel(model)}</p>
          </div>
          {tryIt ? (
            <Link
              href={tryIt.href}
              className="group inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-[13px] font-medium text-primary-foreground transition-all hover:bg-primary-hover active:scale-95"
            >
              {tryIt.label}
              <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {tags.map((t) => (
            <Badge
              key={t}
              variant="outline"
              title={TAG_HELP[t] ?? t}
              className="h-auto max-w-full cursor-help whitespace-normal break-words py-0.5 text-left leading-tight"
            >
              {t}
            </Badge>
          ))}
        </div>

        <div className="grid gap-6 border-t pt-6 lg:grid-cols-2">
          {model.how_it_works.length > 0 ? (
            <div>
              <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                How it works
              </h3>
              <ol className="mt-3 space-y-3">
                {model.how_it_works.map((step, i) => (
                  <li key={step} className="flex items-start gap-3 text-[14px] leading-relaxed">
                    <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary-ink">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
          {model.plain_assumptions.length > 0 ? (
            <div>
              <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                What it assumes
              </h3>
              <ul className="mt-3 list-disc space-y-2 pl-5 text-[14px] leading-relaxed">
                {model.plain_assumptions.map((x) => (
                  <li key={x}>{x}</li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <div className="rounded-xl border bg-muted/40 px-4 py-3">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Where it stops
          </h3>
          <p className="mt-1.5 text-[14px] leading-relaxed text-foreground">
            {model.plain_limits || tidyModelText(model.limitations)}
          </p>
        </div>

        <details className="group rounded-lg border px-3 py-2.5">
          <summary className="flex cursor-pointer select-none items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground">
            <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" aria-hidden="true" />
            Technical details
          </summary>
          <div className="mt-3 space-y-3 text-xs leading-relaxed text-muted-foreground">
            <p>
              <span className="font-medium text-foreground">Method: </span>
              {tidyModelText(model.method)}
            </p>
            <ul className="space-y-1">
              {assumptions.map(([key, text]) => (
                <li key={key || text}>
                  <span className="font-mono">{key}</span> {tidyModelText(text)}
                </li>
              ))}
            </ul>
            <p>
              <span className="font-medium text-foreground">Limitations: </span>
              {tidyModelText(model.limitations)}
            </p>
          </div>
        </details>
      </CardContent>
    </Card>
  );
}

function CatalogSkeleton({ cards = 5 }: { cards?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: cards }, (_, i) => (
        <div key={i} className="space-y-4 rounded-xl border bg-card p-5 shadow-card">
          <div className="flex items-center gap-2">
            <Skeleton className="h-[22px] w-10 rounded-full" />
            <Skeleton className="h-4 w-40" />
          </div>
          <Skeleton className="h-4 w-11/12" />
          <div className="flex gap-1.5">
            <Skeleton className="h-[22px] w-20 rounded-full" />
            <Skeleton className="h-[22px] w-16 rounded-full" />
            <Skeleton className="h-[22px] w-16 rounded-full" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-9/12" />
          <Skeleton className="h-4 w-10/12" />
          <Skeleton className="h-3.5 w-full" />
        </div>
      ))}
    </div>
  );
}

export default function ModelsPage() {
  const [models, setModels] = useState<ModelCatalogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const current = models.find((m) => m.model_id === selected) ?? models[0];

  useEffect(() => {
    let cancelled = false;
    fetchModelCatalog()
      .then((data) => {
        if (cancelled) return;
        setModels(data);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : "Failed to load the model catalog.",
        );
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Model catalog"
        subtitle="The registry behind every run — what each model answers, how it works, and where it stops"
      />

      {error ? <ErrorNote message={error} /> : null}

      {loading ? (
        <CatalogSkeleton cards={2} />
      ) : models.length === 0 && !error ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          No models registered.
        </p>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
          <nav aria-label="Models" className="space-y-1.5 xl:sticky xl:top-20">
            {models.map((m) => {
              const on = m.model_id === current?.model_id;
              return (
                <button
                  key={m.model_id}
                  type="button"
                  aria-current={on}
                  onClick={() => setSelected(m.model_id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border px-3.5 py-3 text-left transition-all active:scale-[0.99]",
                    on
                      ? "border-primary/40 bg-primary/[0.07] shadow-card"
                      : "border-transparent hover:border-border hover:bg-card",
                  )}
                >
                  <span
                    className={cn(
                      "inline-flex h-7 min-w-9 items-center justify-center rounded-lg px-1.5 font-mono text-xs font-semibold transition-colors",
                      on ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                    )}
                  >
                    {m.model_id}
                  </span>
                  <span className="min-w-0">
                    <span className={cn("block truncate text-[13.5px] font-medium", on ? "text-foreground" : "text-foreground/80")}>
                      {m.name}
                    </span>
                    <span className="block text-xs tabular-nums text-muted-foreground">
                      {m.runs.toLocaleString()} runs
                    </span>
                  </span>
                </button>
              );
            })}
          </nav>
          {current ? <ModelDetail model={current} /> : null}
        </div>
      )}

      <MbmsPanel models={models} />
    </div>
  );
}
