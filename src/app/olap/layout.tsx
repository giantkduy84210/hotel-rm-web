import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Explore",
  description:
    "Revenue and room-nights by period, segment, and month — the classical OLAP operations on the hotel revenue star schema.",
};

export default function OlapLayout({ children }: LayoutProps<"/olap">) {
  return children;
}
