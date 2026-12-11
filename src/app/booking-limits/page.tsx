"use client";

import { PageHeader } from "@/components/page-header";
import { M4Overbooking } from "@/components/what-if/m4-overbooking";
import { useHotels } from "@/hooks/use-hotels";

export default function BookingLimitsPage() {
  const hotels = useHotels();
  return (
    <div className="space-y-6">
      <PageHeader title="Booking limits" subtitle="Some guests cancel or do not come. How many bookings to take each night of a month." />
      <M4Overbooking hotels={hotels} />
    </div>
  );
}
