"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BookmarkCheck, BookmarkPlus } from "lucide-react";
import { saveDecision, saveRequest } from "@/lib/api";
import type { M2Result } from "@/lib/types";
import { formatEuro } from "@/lib/format";
import { useSession } from "@/hooks/use-role";
import { Input } from "@/components/ui/input";

/** After a quote: keep the group's request (and the quote given) so it shows
    in Groups this week when several groups want the same dates. */
export function KeepRequest({ hotel, result }: { hotel: string; result: M2Result }) {
  const { account } = useSession();
  const [name, setName] = useState("");
  const [savedId, setSavedId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  /* the rate to plan with: what the group offers, else the quote */
  const rate = result.p_L ?? Math.ceil(result.quiet_stay ? result.reference_rate : result.floor_rate);
  const key = `${result.arrival_date}|${result.nights}|${result.rooms}|${rate}`;
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const saved = savedId != null && savedKey === key;

  async function keep() {
    setBusy(true);
    setError(null);
    try {
      const r = await saveRequest({
        hotel,
        name: name.trim(),
        arrival: result.arrival_date,
        nights: result.nights,
        rooms: result.rooms,
        rate,
        room_type: "A",
        saved_by: account?.name ?? null,
      });
      const quote = result.quiet_stay
        ? `start at ${formatEuro(result.reference_rate, { decimals: 2 })}`
        : `lowest rate ${formatEuro(result.floor_rate, { decimals: 2 })}`;
      await saveDecision({
        hotel,
        screen: "Group quote",
        summary: `${name.trim()}: ${result.rooms} rooms × ${result.nights} nights from ${result.arrival_date}, ${quote}${result.p_L != null ? `, group offers ${formatEuro(result.p_L, { decimals: 2 })}` : ""}`,
        details: { request_id: r.id },
        saved_by: account?.name ?? null,
      });
      setSavedId(r.id);
      setSavedKey(key);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the request.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div id="keep-request" className="scroll-mt-24 rounded-2xl border bg-card px-5 py-4 shadow-card">
      <p className="text-[14px] font-semibold text-foreground">Keep this request</p>
      <p className="mt-0.5 text-[13px] text-muted-foreground">
        Kept requests appear in Groups this week, to compare groups that want the same dates. Planned at{" "}
        {formatEuro(rate, { decimals: 0 })} a room per night.
      </p>
      {saved ? (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-[14px] text-emerald-800 dark:text-emerald-200">
          <BookmarkCheck className="size-4" /> Kept.
          <Link href="/groups-week" className="inline-flex items-center gap-1 font-medium underline-offset-2 hover:underline">
            Compare in Groups this week <ArrowRight className="size-3.5" />
          </Link>
        </p>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Input
            aria-label="Group name"
            placeholder="Group name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 max-w-[320px]"
          />
          <button
            type="button"
            onClick={keep}
            disabled={busy || !name.trim()}
            className="inline-flex h-10 items-center gap-2 rounded-lg border px-3.5 text-[14px] font-medium transition-colors enabled:hover:border-primary enabled:hover:text-primary-ink disabled:opacity-50"
          >
            <BookmarkPlus className="size-4" />
            {busy ? "Saving…" : "Keep request"}
          </button>
        </div>
      )}
      {error ? <p className="mt-2 text-[13px] text-red-700 dark:text-red-300">{error}</p> : null}
    </div>
  );
}
