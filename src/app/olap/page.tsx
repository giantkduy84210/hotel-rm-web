"use client";

import { useEffect, useState } from "react";
import { fetchHotels } from "@/lib/api";
import type { Hotel } from "@/lib/types";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
import { PageHeader } from "@/components/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { RollupTab } from "@/components/olap/rollup-tab";
import { DrilldownTab } from "@/components/olap/drilldown-tab";
import { SliceTab } from "@/components/olap/slice-tab";
import { DiceTab } from "@/components/olap/dice-tab";

const TABS = [
  { value: "rollup", label: "By period", short: "Period", operation: "Roll-up" },
  { value: "drilldown", label: "By segment", short: "Segment", operation: "Drill-down" },
  { value: "slice", label: "Segment trend", short: "Trend", operation: "Slice" },
  { value: "dice", label: "Room type × month", short: "Room type", operation: "Dice" },
] as const;

export default function OlapPage() {
  const { hotel, setHotel, hydrated } = useSelectedHotel();
  const [hotels, setHotels] = useState<Hotel[]>([]);

  useEffect(() => {
    fetchHotels()
      .then(setHotels)
      .catch(() => setHotels([]));
  }, []);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Explore data"
        subtitle="Add up by period, break a month down by segment, follow one segment over time, or compare room types across months."
        actions={
          <HotelSelect
            hotels={hotels}
            value={hotel}
            onChange={setHotel}
            className="w-full sm:w-[260px]"
          />
        }
      />

      <Tabs defaultValue="rollup">
        <TabsList className="h-auto max-w-full flex-wrap">
          {TABS.map((tab) => (
            <TabsTrigger
              key={tab.value}
              value={tab.value}
              className="h-auto shrink-0 flex-col gap-0 py-1.5"
            >
              <span className="text-[13px] font-medium sm:hidden">
                {tab.short}
              </span>
              <span className="hidden text-[13px] font-medium sm:inline">
                {tab.label}
              </span>
              <span className="text-[10px] font-normal text-muted-foreground">
                {tab.operation}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="rollup" className="mt-4">
          <RollupTab hotel={hotel} hydrated={hydrated} />
        </TabsContent>
        <TabsContent value="drilldown" className="mt-4">
          <DrilldownTab hotel={hotel} hydrated={hydrated} />
        </TabsContent>
        <TabsContent value="slice" className="mt-4">
          <SliceTab hotel={hotel} hydrated={hydrated} />
        </TabsContent>
        <TabsContent value="dice" className="mt-4">
          <DiceTab hotel={hotel} hydrated={hydrated} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
