"use client";

import { useState } from "react";
import { BookmarkCheck, BookmarkPlus } from "lucide-react";
import { saveDecision } from "@/lib/api";
import { useSession } from "@/hooks/use-role";
import { cn } from "cn";

/** "Save decision": keeps what was decided, by whom and when, so the team
    can see it later on the Overview. Saving again after a change is allowed;
    saving the same answer twice is not. */
export function SaveDecision({
  hotel,
  screen,
  summary,
  details,
  className,
}: {
  hotel: string;
  screen: string;
  summary: string;
  details?: Record<string, unknown>;
  className?: string;
}) {
  const { account } = useSession();
  const [savedFor, setSavedFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saved = savedFor === summary;

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await saveDecision({ hotel, screen, summary, details: details ?? {}, saved_by: account?.name ?? null });
      setSavedFor(summary);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={cn("flex flex-wrap items-center gap-3", className)}>
      <button
        type="button"
        onClick={save}
        disabled={busy || saved}
        className={cn(
          "inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-[14px] font-medium transition-colors",
          saved
            ? "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/40 dark:bg-emerald-500/10 dark:text-emerald-200"
            : "hover:border-primary hover:text-primary-ink",
        )}
      >
        {saved ? <BookmarkCheck className="size-4" /> : <BookmarkPlus className="size-4" />}
        {saved ? "Decision saved" : busy ? "Saving…" : "Save decision"}
      </button>
      {saved ? <span className="text-[13px] text-muted-foreground">Shown on the Overview under Recent decisions.</span> : null}
      {error ? <span className="text-[13px] text-red-700 dark:text-red-300">{error}</span> : null}
    </div>
  );
}
