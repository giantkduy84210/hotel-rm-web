"use client";

import { Hotel } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { Hotel as HotelDTO } from "@/lib/types";

interface HotelSelectProps {
  hotels: HotelDTO[];
  value: string;
  onChange: (code: string) => void;
  className?: string;
  /** Show only the hotel code (the top bar on narrow screens). */
  compact?: boolean;
}

export function HotelSelect({
  hotels,
  value,
  onChange,
  className,
  compact = false,
}: HotelSelectProps) {
  return (
    <Select value={value} onValueChange={(v) => onChange(String(v))}>
      <SelectTrigger className={className} aria-label="Select hotel">
        <Hotel className="size-4 text-muted-foreground" />
        <SelectValue placeholder="Hotel">
          {(v) => {
            const hotel = hotels.find((h) => h.code === v);
            if (!hotel) return String(v ?? "Hotel");
            return compact
              ? hotel.code
              : `${hotel.code} — ${hotel.name}`;
          }}
        </SelectValue>
      </SelectTrigger>
      <SelectContent>
        {hotels.map((hotel) => (
          <SelectItem key={hotel.code} value={hotel.code}>
            {hotel.code} — {hotel.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
