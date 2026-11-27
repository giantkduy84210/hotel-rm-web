"use client";

import { useEffect, useState } from "react";
import { Layers, ShieldAlert, Tag, Users } from "lucide-react";
import { fetchHotels } from "@/lib/api";
import type { Hotel } from "@/lib/types";
import { M2GroupDecision } from "@/components/what-if/m2-group-decision";
import { M3Allocation } from "@/components/what-if/m3-allocation";
import { M4Overbooking } from "@/components/what-if/m4-overbooking";
import { M5Pricing } from "@/components/what-if/m5-pricing";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const TABS = [
  {
    value: "m2",
    label: "M2 · Group decision",
    short: "M2",
    icon: Users,
    description:
      "Littlewood two-class rule — accept or reject a discounted group request.",
  },
  {
    value: "m3",
    label: "M3 · Allocation",
    short: "M3",
    icon: Layers,
    description:
      "Mixed-integer LP — which competing groups to accept for a week of capacity.",
  },
  {
    value: "m4",
    label: "M4 · Overbooking",
    short: "M4",
    icon: ShieldAlert,
    description:
      "Newsvendor booking limit — how many bookings to accept given cancellations.",
  },
  {
    value: "m5",
    label: "M5 · Pricing",
    short: "M5",
    icon: Tag,
    description:
      "Goal seeking — the nightly ADR needed to reach a target RevPAR.",
  },
] as const;

export default function WhatIfPage() {
  const [hotels, setHotels] = useState<Hotel[]>([]);

  useEffect(() => {
    fetchHotels()
      .then(setHotels)
      .catch(() => setHotels([]));
  }, []);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">What-if analysis</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Decision models M2–M5 — pick a model tab, set the inputs on the left and
          press its run button. Every run is logged in the{" "}
          <a href="/history" className="font-medium text-primary underline-offset-4 hover:underline">
            run history
          </a>
          .
        </p>
      </div>

      <Tabs defaultValue="m2">
        <TabsList className="grid h-auto w-full grid-cols-2 md:w-auto md:grid-cols-4">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="gap-2 px-3 py-1.5">
              <tab.icon className="size-4" />
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.short}</span>
            </TabsTrigger>
          ))}
        </TabsList>
        {TABS.map((tab) => (
          <TabsContent key={tab.value} value={tab.value} className="mt-6 space-y-4">
            <p className="rounded-lg bg-muted/50 px-4 py-2.5 text-sm text-muted-foreground">
              {tab.description}
            </p>
            {tab.value === "m2" ? <M2GroupDecision hotels={hotels} /> : null}
            {tab.value === "m3" ? <M3Allocation hotels={hotels} /> : null}
            {tab.value === "m4" ? <M4Overbooking hotels={hotels} /> : null}
            {tab.value === "m5" ? <M5Pricing hotels={hotels} /> : null}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  );
}
