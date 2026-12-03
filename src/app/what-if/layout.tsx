import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Decision",
  description:
    "Group decision, allocation, overbooking and pricing analyses.",
};

export default function WhatIfLayout({ children }: LayoutProps<"/what-if">) {
  return children;
}
