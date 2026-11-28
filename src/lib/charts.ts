"use client";

import { useTheme } from "next-themes";
import type { Season } from "@/lib/seasons";

/**
 * Recharts needs concrete color strings (SVG attributes do not resolve CSS
 * variables), so chart palettes are kept in JS and picked by resolved theme.
 * Soft blue primary, amber accent for highlights and secondary series,
 * muted complementary categoricals, subtle gridlines.
 */
export interface ChartTheme {
  /** Subtle gridlines. */
  grid: string;
  /** Tick label color (muted slate). */
  axis: string;
  /** Context series — everything that is not the hero. */
  neutral: string;
  /** Amber — secondary line, markers, reference points, active states. */
  accent: string;
  /** Soft blue — the hero data series. */
  primary: string;
  /** Card background, for strokes that must cut out. */
  surface: string;
  /** Muted categorical ramp, matched weight. */
  series: string[];
  seasons: Record<Season, string>;
  positive: string;
  negative: string;
}

const LIGHT: ChartTheme = {
  grid: "#e8ecf4",
  axis: "#94a3b8",
  neutral: "#94a3b8",
  accent: "#f59e0b",
  primary: "#4a7dff",
  surface: "#ffffff",
  series: [
    "#4a7dff",
    "#38bdf8",
    "#f59e0b",
    "#8b5cf6",
    "#34d399",
    "#f472b6",
    "#64748b",
    "#0ea5e9",
  ],
  seasons: { High: "#f59e0b", Shoulder: "#4a7dff", Low: "#94a3b8" },
  positive: "#16a34a",
  negative: "#dc2626",
};

const DARK: ChartTheme = {
  grid: "#243350",
  axis: "#94a3b8",
  neutral: "#94a3b8",
  accent: "#fbbf24",
  primary: "#6c9bff",
  surface: "#111a2e",
  series: [
    "#6c9bff",
    "#38bdf8",
    "#fbbf24",
    "#a78bfa",
    "#34d399",
    "#f472b6",
    "#94a3b8",
    "#22d3ee",
  ],
  seasons: { High: "#fbbf24", Shoulder: "#6c9bff", Low: "#94a3b8" },
  positive: "#4ade80",
  negative: "#f87171",
};

export function useChartTheme(): ChartTheme {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "light" ? LIGHT : DARK;
}
