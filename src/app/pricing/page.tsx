"use client";

import { PageHeader } from "@/components/page-header";
import { M5Pricing } from "@/components/what-if/m5-pricing";
import { useHotels } from "@/hooks/use-hotels";

export default function PricingPage() {
  const hotels = useHotels();
  return (
    <div className="space-y-6">
      <PageHeader title="Rate for a month" subtitle="Set a revenue goal for a coming month and see the average rate it takes." />
      <M5Pricing hotels={hotels} />
    </div>
  );
}
