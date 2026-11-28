import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "OLAP Explorer",
  description:
    "Classical OLAP operations — roll-up, drill-down, slice and dice — on the hotel revenue star schema.",
};

export default function OlapLayout({ children }: LayoutProps<"/olap">) {
  return children;
}
