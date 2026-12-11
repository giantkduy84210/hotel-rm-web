"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { fetchHotels } from "@/lib/api";
import type { Hotel } from "@/lib/types";
import { GroupQuote } from "@/components/what-if/group-quote";
import { M3Allocation } from "@/components/what-if/m3-allocation";
import { M4Overbooking } from "@/components/what-if/m4-overbooking";
import { M5Pricing } from "@/components/what-if/m5-pricing";
import { ArrivalNightCard } from "@/components/what-if/arrival-night";
import { PageHeader } from "@/components/page-header";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useRole, type Role } from "@/hooks/use-role";
import { cn } from "cn";

type TabId = "m5" | "m4" | "m2" | "m3" | "night";

/** Each tab is the question the person asks; grouped by how far ahead it looks. */
const TABS: Record<TabId, { question: string; short: string; helps: string }> = {
  m5: {
    question: "What average rate do we need?",
    short: "Rate needed",
    helps: "Set a revenue goal for a coming month and see the average rate it takes.",
  },
  m4: {
    question: "How many bookings can we take each night?",
    short: "Booking limit",
    helps: "Some bookings cancel late. See how many to take per night and what it brings in over the month.",
  },
  m2: {
    question: "What should this group pay?",
    short: "Group quote",
    helps: "A group asks for rooms. See the lowest rate worth taking and how many rooms you can give.",
  },
  m3: {
    question: "Which groups fit this week?",
    short: "Groups this week",
    helps: "Several groups want the same week. See which to put first and what the others would need to pay.",
  },
  night: {
    question: "Will we have to move guests on this night?",
    short: "Arrival night",
    helps: "For one coming night: when to stop taking bookings and how often a guest may need a room elsewhere.",
  },
};

const SECTIONS: { name: string; span: string; tabs: TabId[] }[] = [
  { name: "Plan", span: "the month", tabs: ["m5", "m4"] },
  { name: "Allocate", span: "the week", tabs: ["m2", "m3"] },
  { name: "Operate", span: "the day", tabs: ["night"] },
];

const ROLE_TABS: Record<Role, TabId[]> = {
  rm: ["m5", "m4", "m2", "m3", "night"],
  res: ["m2", "m3"],
  fo: ["night"],
};

const ROLE_SUBTITLE: Record<Role, string> = {
  rm: "Plan the month, share out the week, check the coming nights.",
  res: "Answer group requests with a rate you can stand behind.",
  fo: "Know when to stop taking bookings for a coming night.",
};

function WhatIfContent() {
  const params = useSearchParams();
  const router = useRouter();
  const { hotel } = useSelectedHotel();
  const { role, hydrated } = useRole();
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const allowed = ROLE_TABS[role];
  const requested = params.get("tab") as TabId | null;
  const [picked, setPicked] = useState<TabId | null>(requested);
  const tab: TabId = picked && allowed.includes(picked) ? picked : allowed[0];

  useEffect(() => {
    fetchHotels().then(setHotels).catch(() => setHotels([]));
  }, []);

  const choose = (id: TabId) => {
    setPicked(id);
    router.replace(`/what-if?tab=${id}`, { scroll: false });
  };

  const sections = SECTIONS.map((s) => ({ ...s, tabs: s.tabs.filter((t) => allowed.includes(t)) })).filter((s) => s.tabs.length);

  return (
    <div className="space-y-6">
      <PageHeader title="Decision" subtitle={ROLE_SUBTITLE[role]} />

      {hydrated ? (
        <>
          {allowed.length > 1 ? (
            <nav aria-label="Decisions" className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
              {sections.map((s) => (
                <div key={s.name} className="rounded-xl border bg-muted/40 p-2">
                  <p className="px-2 pb-1.5 pt-0.5 text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                    {s.name} <span className="normal-case tracking-normal">· {s.span}</span>
                  </p>
                  <div role="tablist" className="flex flex-wrap gap-1">
                    {s.tabs.map((id) => (
                      <button
                        key={id}
                        type="button"
                        role="tab"
                        aria-selected={tab === id}
                        onClick={() => choose(id)}
                        className={cn(
                          "rounded-lg px-3 py-1.5 text-left text-[13px] font-medium transition-colors",
                          tab === id ? "bg-card text-foreground shadow-sm ring-1 ring-border" : "text-muted-foreground hover:bg-card/60 hover:text-foreground",
                        )}
                      >
                        <span className="hidden sm:inline">{TABS[id].question}</span>
                        <span className="sm:hidden">{TABS[id].short}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </nav>
          ) : null}

          <div role="tabpanel" className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-foreground">{TABS[tab].question}</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">{TABS[tab].helps}</p>
            </div>
            {tab === "m5" ? <M5Pricing hotels={hotels} /> : null}
            {tab === "m4" ? <M4Overbooking hotels={hotels} /> : null}
            {tab === "m2" ? <GroupQuote hotels={hotels} /> : null}
            {tab === "m3" ? <M3Allocation key={hotel} /> : null}
            {tab === "night" ? <ArrivalNightCard key={hotel} hotel={hotel} /> : null}
          </div>
        </>
      ) : null}
    </div>
  );
}

export default function WhatIfPage() {
  // useSearchParams needs a Suspense boundary in the App Router
  return (
    <Suspense fallback={null}>
      <WhatIfContent />
    </Suspense>
  );
}
