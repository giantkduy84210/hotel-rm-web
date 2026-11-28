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
  { value: "rollup", label: "Roll-up" },
  { value: "drilldown", label: "Drill-down" },
  { value: "slice", label: "Slice" },
  { value: "dice", label: "Dice" },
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
        title="OLAP explorer"
        subtitle="Roll-up, drill-down, slice and dice on the star schema"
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
        <TabsList className="max-w-full overflow-x-auto">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="shrink-0">
              {tab.label}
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
