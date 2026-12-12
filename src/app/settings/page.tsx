"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { homeOf, type Role } from "@/lib/accounts";
import { useSession } from "@/hooks/use-role";
import { PageHeader } from "@/components/page-header";
import { BookingCostsForm, NightLevelsForm, PriceSensitivityForm } from "@/components/night-levels-setting";
import { Card, CardContent } from "@/components/ui/card";

/** Each group of settings is one entry here: a title, a line on what it
    changes, and the form. A new setting is one more entry. */
const SECTIONS: { id: string; title: string; about: string; body: ReactNode; roles: Role[] }[] = [
  {
    id: "nights",
    title: "Full and quiet nights",
    about: "A night counts as full or quiet by the share of the rooms expected to be sold. Overview, Forecast and Coming nights all follow this.",
    body: <NightLevelsForm />,
    roles: ["rm", "dr"],
  },
  {
    id: "price",
    title: "Guests and price",
    about: "When the rate goes up, some guests book elsewhere. Rate for a month needs your estimate of how many.",
    body: <PriceSensitivityForm />,
    roles: ["rm"],
  },
  {
    id: "costs",
    title: "Moving a guest",
    about: "Booking limits weigh the rooms a limit fills against the cost of moving guests when everyone arrives. Say what Low, Usual and High mean for your property.",
    body: <BookingCostsForm />,
    roles: ["rm"],
  },
];

export default function SettingsPage() {
  const { account } = useSession();
  const sections = SECTIONS.filter((s) => account && s.roles.includes(account.role));
  return (
    <div className="space-y-6">
      {account ? (
        <Link href={homeOf(account.role)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden="true" /> Back
        </Link>
      ) : null}
      <PageHeader title="Settings" subtitle="How this app reads your property. Saved for you, on this computer." />
      {sections.length > 2 ? (
        <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
          {sections.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="rounded-lg border px-3 py-1.5 text-[13px] font-medium text-foreground hover:border-primary hover:text-primary-ink">
              {s.title}
            </a>
          ))}
        </nav>
      ) : null}
      {sections.map((s) => (
        <section key={s.id} id={s.id} className="scroll-mt-20 space-y-3">
          <div>
            <h2 className="text-[16px] font-semibold text-foreground">{s.title}</h2>
            <p className="text-[13px] text-muted-foreground">{s.about}</p>
          </div>
          <Card>
            <CardContent className="py-5">{s.body}</CardContent>
          </Card>
        </section>
      ))}
    </div>
  );
}
