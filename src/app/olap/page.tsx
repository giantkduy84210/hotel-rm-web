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
        subtitle="Check how a segment or room type has been trending before you quote a group or set a goal. Revenue, rooms sold and average rate by day, month, quarter or year."
      />
      <RollupTab key={hotel} hotel={hotel} hydrated={hydrated} />
    </div>
  );
}
