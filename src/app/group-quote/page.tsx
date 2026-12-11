"use client";

import { PageHeader } from "@/components/page-header";
import { GroupQuote } from "@/components/what-if/group-quote";
import { useHotels } from "@/hooks/use-hotels";

export default function GroupQuotePage() {
  const hotels = useHotels();
  return (
    <div className="space-y-6">
      <PageHeader title="Group quote" subtitle="A group asks for rooms. The lowest rate worth quoting, and how many rooms you can give." />
      <GroupQuote hotels={hotels} />
    </div>
  );
}
