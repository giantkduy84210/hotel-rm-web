import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "History",
  description:
    "Run log of every model execution with side-by-side comparison of selected runs.",
};

export default function HistoryLayout({ children }: LayoutProps<"/history">) {
  return children;
}
