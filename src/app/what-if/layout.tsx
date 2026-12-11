import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Decision",
  description:
    "Rate needed, booking limit, group quotes, groups this week and arrival nights.",
};

export default function WhatIfLayout({ children }: LayoutProps<"/what-if">) {
  return children;
}
