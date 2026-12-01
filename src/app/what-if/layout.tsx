import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "What-if",
  description:
    "Group decision, allocation, overbooking and pricing what-if analyses.",
};

export default function WhatIfLayout({ children }: LayoutProps<"/what-if">) {
  return children;
}
