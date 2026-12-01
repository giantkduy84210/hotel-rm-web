import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Models",
  description:
    "Catalog of the model registry — purpose, method, assumptions and limitations of every model.",
};

export default function ModelsLayout({ children }: LayoutProps<"/models">) {
  return children;
}
