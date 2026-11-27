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
}

export function HotelSelect({ hotels, value, onChange, className }: HotelSelectProps) {
  return (
    <Select value={value} onValueChange={(v) => onChange(String(v))}>
      <SelectTrigger className={className} aria-label="Select hotel">
        <Hotel className="size-4 text-muted-foreground" />
        <SelectValue placeholder="Hotel">
          {(v) => {
            const hotel = hotels.find((h) => h.code === v);
            return hotel ? `${hotel.code} — ${hotel.name}` : String(v ?? "Hotel");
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
