import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Forecast",
  description:
    "Rooms expected each night, and how close each method came before.",
};

export default function ForecastLayout({ children }: LayoutProps<"/forecast">) {
  return children;
}
