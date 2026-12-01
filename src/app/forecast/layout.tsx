import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Forecast",
  description:
    "M1 demand forecast with horizon, method selection and rolling backtest comparison.",
};

export default function ForecastLayout({ children }: LayoutProps<"/forecast">) {
  return children;
}
