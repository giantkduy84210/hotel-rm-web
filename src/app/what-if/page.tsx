"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { fetchHotels } from "@/lib/api";
import type { Hotel } from "@/lib/types";
import { M2GroupDecision } from "@/components/what-if/m2-group-decision";
import { M3Allocation } from "@/components/what-if/m3-allocation";
import { M4Overbooking } from "@/components/what-if/m4-overbooking";
import { M5Pricing } from "@/components/what-if/m5-pricing";
import { OperationsDesk } from "@/components/what-if/operations-desk";
import { PageHeader } from "@/components/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { useRole } from "@/hooks/use-role";

const TABS = [
  { value: "m2", label: "Group decision", short: "Groups" },
  { value: "m3", label: "Allocation", short: "Allocation" },
  { value: "m4", label: "Overbooking", short: "Overbooking" },
  { value: "m5", label: "Pricing", short: "Pricing" },
] as const;

function WhatIfContent() {
  const params = useSearchParams();
  const requested = params.get("tab");
  const initialTab = TABS.some((t) => t.value === requested)
    ? (requested as string)
    : "m2";
  const { hotel } = useSelectedHotel();
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const { role } = useRole();

  useEffect(() => {
    fetchHotels()
      .then(setHotels)
      .catch(() => setHotels([]));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Decision analysis"
        subtitle={
          role === "rm"
            ? "Set the policy — rates, group blocks, allocation, the booking limit"
            : "Apply the plan — counter-offers, tonight's floor, walk exposure"
        }
      />

      {role === "rm" ? (
        <Tabs defaultValue={initialTab}>
          <TabsList className="max-w-full overflow-x-auto">
            {TABS.map((tab) => (
              <TabsTrigger key={tab.value} value={tab.value} className="shrink-0">
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.short}</span>
              </TabsTrigger>
            ))}
          </TabsList>
          {TABS.map((tab) => (
            <TabsContent key={tab.value} value={tab.value} className="mt-4">
              {tab.value === "m2" ? <M2GroupDecision hotels={hotels} /> : null}
              {tab.value === "m3" ? <M3Allocation key={hotel} /> : null}
              {tab.value === "m4" ? <M4Overbooking hotels={hotels} /> : null}
              {tab.value === "m5" ? <M5Pricing hotels={hotels} /> : null}
            </TabsContent>
          ))}
        </Tabs>
      ) : (
        <OperationsDesk key={hotel} hotels={hotels} />
      )}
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
