import type { ChartTheme } from "@/lib/charts";

/* Fixed segment palette: the four named trade segments step from deep to
   pale blue, Groups takes the amber accent, Other stays neutral grey.
   Unknown labels fall back to the categorical ramp. */
const BLUE_RAMP_LIGHT = ["#1d4ed8", "#3b82f6", "#60a5fa", "#93c5fd"];
const BLUE_RAMP_DARK = ["#3b82f6", "#60a5fa", "#93c5fd", "#bfdbfe"];

export function segmentColor(
  segment: string,
  chart: ChartTheme,
  index: number,
): string {
  const blues = chart.isDark ? BLUE_RAMP_DARK : BLUE_RAMP_LIGHT;
  switch (segment) {
    case "Online TA":
      return blues[0];
    case "Offline TA/TO":
      return blues[1];
    case "Direct":
      return blues[2];
    case "Corporate":
      return blues[3];
    case "Groups":
      return chart.accent;
    case "Other":
      return chart.neutral;
    default:
      return chart.series[index % chart.series.length];
  }
}
