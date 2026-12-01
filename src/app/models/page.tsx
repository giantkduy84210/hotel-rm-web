"use client";

import { useEffect, useState } from "react";
import { fetchModelCatalog } from "@/lib/api";
import type { ModelCatalogEntry } from "@/lib/types";
import { ErrorNote } from "@/components/error-note";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "cn";

/* Same per-model colours as the run history, so M1-M5 read consistently
   across screens. */
const MODEL_STYLES: Record<string, string> = {
  M1: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
  M2: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  M3: "bg-violet-500/15 text-violet-600 dark:text-violet-400",
  M4: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  M5: "bg-rose-500/15 text-rose-600 dark:text-rose-400",
};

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

function ModelCard({ model }: { model: ModelCatalogEntry }) {
  const assumptions = parseAssumptions(model.assumptions);
  const classification = model.classification
    .split(";")
    .map((c) => c.trim())
    .filter(Boolean);

  return (
    <Card className="flex flex-col">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Badge className={cn("font-mono", MODEL_STYLES[model.model_id] ?? "")}>
            {model.model_id}
          </Badge>
          {model.name}
        </CardTitle>
        <CardDescription>{model.purpose}</CardDescription>
        <CardAction>
          <span className="font-mono text-xs text-muted-foreground">
            v{model.version}
          </span>
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <div className="flex flex-wrap gap-1.5">
          <Badge>{model.model_group}</Badge>
          {classification.map((c) => (
            <Badge key={c} variant="outline">
              {c}
            </Badge>
          ))}
        </div>

        <div>
          <p className="text-xs font-medium text-muted-foreground">Method</p>
          <p className="mt-1 text-[13px] leading-relaxed text-foreground">
            {model.method}
          </p>
        </div>

        <div>
          <p className="text-xs font-medium text-muted-foreground">Assumptions</p>
          <ul className="mt-1.5 space-y-1.5">
            {assumptions.map(([key, text]) => (
              <li
                key={key || text}
                className="flex items-start gap-2 text-[13px] leading-relaxed"
              >
                {key ? (
                  <span className="mt-px shrink-0 rounded-md bg-muted px-1.5 font-mono text-[11px] leading-5 text-muted-foreground">
                    {key}
                  </span>
                ) : null}
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-auto border-t pt-3">
          <p className="text-xs font-medium text-muted-foreground">Limitations</p>
          <p className="mt-1 text-[13px] leading-relaxed text-muted-foreground">
            {model.limitations}
          </p>
        </div>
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
        <CatalogSkeleton />
      ) : models.length === 0 && !error ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          No models registered.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {models.map((model) => (
            <ModelCard key={model.model_id} model={model} />
          ))}
        </div>
      )}
    </div>
  );
}
