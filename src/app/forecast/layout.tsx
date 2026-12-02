import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Forecast",
  description:
    "Demand forecast with forecast length, method selection and rolling backtest comparison.",
};

export default function ForecastLayout({ children }: LayoutProps<"/forecast">) {
  return children;
}
