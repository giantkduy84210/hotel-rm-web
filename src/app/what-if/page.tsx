"use client";

import { useEffect, useState } from "react";
import { fetchHotels } from "@/lib/api";
import type { Hotel } from "@/lib/types";
import { M2GroupDecision } from "@/components/what-if/m2-group-decision";
import { M3Allocation } from "@/components/what-if/m3-allocation";
import { M4Overbooking } from "@/components/what-if/m4-overbooking";
import { M5Pricing } from "@/components/what-if/m5-pricing";
import { OperationsDesk } from "@/components/what-if/operations-desk";
import { PageHeader } from "@/components/page-header";
import { ToggleGroup } from "@/components/olap/toggle-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSelectedHotel } from "@/hooks/use-hotel";

const TABS = [
  { value: "m2", label: "Group decision", short: "Groups" },
  { value: "m3", label: "Allocation", short: "Allocation" },
  { value: "m4", label: "Overbooking", short: "Overbooking" },
  { value: "m5", label: "Pricing", short: "Pricing" },
] as const;

const ROLES = [
  { value: "rm" as const, label: "Revenue manager" },
  { value: "ops" as const, label: "Operations desk" },
];

export default function WhatIfPage() {
  const { hotel } = useSelectedHotel();
  const [hotels, setHotels] = useState<Hotel[]>([]);
  const [role, setRole] = useState<"rm" | "ops">("rm");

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
        actions={
          <ToggleGroup
            options={ROLES}
            value={role}
            onChange={setRole}
            ariaLabel="Who is using the screen"
            className="w-auto"
          />
        }
      />

      {role === "rm" ? (
        <Tabs defaultValue="m2">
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
        <OperationsDesk key={hotel} />
      )}
    </div>
  );
}
