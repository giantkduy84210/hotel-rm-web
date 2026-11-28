"use client";

import { useTheme } from "next-themes";
import type { Season } from "@/lib/seasons";

/**
 * Recharts needs concrete color strings (SVG attributes do not resolve CSS
 * variables), so chart palettes are kept in JS and picked by resolved theme.
 * The Night Audit palette: one hero viridian, brass for markers and
 * interactive states, everything else neutral warm gray. Muted categorical
 * series of matched weight — never framework defaults.
 */
export interface ChartTheme {
  /** Dashed hairline gridlines. */
  grid: string;
  /** Tick label color (warm gray). */
  axis: string;
  /** Context series — everything that is not the hero. */
  neutral: string;
  /** Brass — markers, reference points, active states. */
  brass: string;
  /** Viridian — the hero data series. */
  viridian: string;
  /** Paper background, for strokes that must cut out. */
  paper: string;
  /** Muted categorical ramp, matched weight. */
  series: string[];
  seasons: Record<Season, string>;
  positive: string;
  negative: string;
}

const LIGHT: ChartTheme = {
  grid: "#e5e1d6",
  axis: "#6e675c",
  neutral: "#9a958a",
  brass: "#9c5d22",
  viridian: "#1e3a34",
  paper: "#fbfaf7",
  series: [
    "#1e3a34",
    "#c08a2d",
    "#6e4b8e",
    "#b0563b",
    "#46698c",
    "#7a8b4c",
    "#8c5e3c",
    "#58717a",
  ],
  seasons: { High: "#c08a2d", Shoulder: "#46698c", Low: "#9a958a" },
  positive: "#1e7a4c",
  negative: "#b3412e",
};

const DARK: ChartTheme = {
  grid: "#333027",
  axis: "#98917f",
  neutral: "#6b6555",
  brass: "#d9a441",
  viridian: "#7fb0a6",
  paper: "#16150f",
  series: [
    "#7fb0a6",
    "#d9a441",
    "#b39cd0",
    "#e08b72",
    "#93b1d2",
    "#b5c48a",
    "#cba684",
    "#9db0b8",
  ],
  seasons: { High: "#d9a441", Shoulder: "#93b1d2", Low: "#7a7566" },
  positive: "#5cba8c",
  negative: "#e07b5f",
};

export function useChartTheme(): ChartTheme {
  const { resolvedTheme } = useTheme();
  return resolvedTheme === "light" ? LIGHT : DARK;
}
