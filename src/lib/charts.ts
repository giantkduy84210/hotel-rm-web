"use client";

import { useTheme } from "next-themes";
import type { Season } from "@/lib/seasons";

/**
 * Recharts needs concrete color strings (SVG attributes do not resolve CSS
 * variables), so chart palettes are kept in JS and picked by resolved theme.
 * Keep them in sync with --chart-* in globals.css.
 */
export interface ChartTheme {
  grid: string;
  axis: string;
  series: string[];
  seasons: Record<Season, string>;
  positive: string;
  negative: string;
  amber: string;
  violet: string;
}

const LIGHT: ChartTheme = {
  grid: "#e2e8f2",
  axis: "#5d6c83",
  series: ["#1f4e79", "#5b9bd5", "#e8a33d", "#3f9c79", "#b85c5c", "#7e6bb8", "#8c9bab"],
  seasons: { High: "#e8a33d", Shoulder: "#5b9bd5", Low: "#8c9bab" },
  positive: "#2e8b62",
  negative: "#c0392b",
  amber: "#e8a33d",
  violet: "#7e6bb8",
};

const DARK: ChartTheme = {
  grid: "#1d2c4a",
  axis: "#8ca1bd",
  series: ["#6fa8dc", "#9dc3e6", "#f0b454", "#4fb894", "#e07a7a", "#a793dc", "#93a7c4"],
  seasons: { High: "#f0b454", Shoulder: "#7fb3e8", Low: "#93a7c4" },
  positive: "#4fb894",
  negative: "#e06c6c",
  amber: "#f0b454",
  violet: "#a793dc",
};

export function useChartTheme(): ChartTheme {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "light" ? LIGHT : DARK;
}
