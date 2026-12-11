import { APP_NAME } from "@/lib/brand";
import type { Metadata } from "next";
import { DashboardView } from "@/components/dashboard-view";

export const metadata: Metadata = {
  /* the root layout's title template does not apply to its own segment, so
     spell the full browser title out here */
  title: `Overview · ${APP_NAME}`,
  description:
    "Revenue overview — KPIs, monthly revenue and ADR, segment mix, occupancy and booking analytics.",
};

export default function Page() {
  return <DashboardView />;
}
