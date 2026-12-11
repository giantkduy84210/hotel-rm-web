"use client";

import { useSelectedHotel } from "@/hooks/use-hotel";
import { PageHeader } from "@/components/page-header";
import { RollupTab } from "@/components/olap/rollup-tab";

export default function OlapPage() {
  const { hotel, hydrated } = useSelectedHotel();

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        subtitle="Revenue, room-nights and average rate by day, month, quarter or year, by segment and room type."
      />
      <RollupTab key={hotel} hotel={hotel} hydrated={hydrated} />
    </div>
  );
}
