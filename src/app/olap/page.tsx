"use client";

import { useSelectedHotel } from "@/hooks/use-hotel";
import { PageHeader } from "@/components/page-header";
import { RollupTab } from "@/components/olap/rollup-tab";

export default function OlapPage() {
  const { hotel, hydrated } = useSelectedHotel();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Explore data"
        subtitle="Add up revenue, room-nights or ADR by day, month, quarter or year — filtered by segment and room type."
      />
      <RollupTab key={hotel} hotel={hotel} hydrated={hydrated} />
    </div>
  );
}
