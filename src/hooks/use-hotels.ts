"use client";

import { useEffect, useState } from "react";
import { fetchHotels } from "@/lib/api";
import type { Hotel } from "@/lib/types";

export function useHotels(): Hotel[] {
  const [hotels, setHotels] = useState<Hotel[]>([]);
  useEffect(() => {
    fetchHotels().then(setHotels).catch(() => setHotels([]));
  }, []);
  return hotels;
}
