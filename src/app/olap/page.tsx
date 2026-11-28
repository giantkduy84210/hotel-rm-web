"use client";

import { useEffect, useState } from "react";
import { fetchHotels } from "@/lib/api";
import type { Hotel } from "@/lib/types";
import { useSelectedHotel } from "@/hooks/use-hotel";
import { HotelSelect } from "@/components/hotel-select";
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

  const activeHotel = hotels.find((h) => h.code === hotel);

  return (
    <div className="space-y-10">
      <header className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="font-display text-[32px] font-semibold tracking-tight text-ink">
            OLAP explorer
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] leading-relaxed text-ink-secondary">
            Roll-up, drill-down, slice and dice executed directly against the
            star schema — the data path of the architecture: analytical SQL, no
            model logic involved.
            {activeHotel
              ? ` Exploring ${activeHotel.code} — ${activeHotel.name}, ${activeHotel.city}.`
              : ""}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <HotelSelect
            hotels={hotels}
            value={hotel}
            onChange={setHotel}
            className="w-full sm:w-[260px]"
          />
        </div>
      </header>

      <Tabs defaultValue="rollup">
        <TabsList className="max-w-full overflow-x-auto">
          {TABS.map((tab) => (
            <TabsTrigger key={tab.value} value={tab.value} className="shrink-0">
              {tab.label}
            </TabsTrigger>
          ))}
        </TabsList>
        <TabsContent value="rollup" className="mt-8">
          <RollupTab hotel={hotel} hydrated={hydrated} />
        </TabsContent>
        <TabsContent value="drilldown" className="mt-8">
          <DrilldownTab hotel={hotel} hydrated={hydrated} />
        </TabsContent>
        <TabsContent value="slice" className="mt-8">
          <SliceTab hotel={hotel} hydrated={hydrated} />
        </TabsContent>
        <TabsContent value="dice" className="mt-8">
          <DiceTab hotel={hotel} hydrated={hydrated} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
