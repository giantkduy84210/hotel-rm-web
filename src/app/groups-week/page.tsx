"use client";

import { PageHeader } from "@/components/page-header";
import { M3Allocation } from "@/components/what-if/m3-allocation";
import { useSelectedHotel } from "@/hooks/use-hotel";

export default function GroupsWeekPage() {
  const { hotel } = useSelectedHotel();
  return (
    <div className="space-y-6">
      <PageHeader title="Groups this week" subtitle="Several groups want the same week. Which to take first, and what the others would need to pay." />
      <M3Allocation key={hotel} />
    </div>
  );
}
