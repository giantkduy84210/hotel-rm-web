"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { homeOf } from "@/lib/accounts";
import { useSession } from "@/hooks/use-role";
import { PageHeader } from "@/components/page-header";
import { NightLevelsForm, WalkCostForm } from "@/components/night-levels-setting";
import { Card, CardContent } from "@/components/ui/card";

/** Each group of settings is one entry here: a title, a line on what it
    changes, and the form. A new setting is one more entry. */
const SECTIONS: { id: string; title: string; about: string; body: ReactNode }[] = [
  {
    id: "nights",
    title: "Full and quiet nights",
    about: "A night counts as full or quiet by the share of the rooms expected to be sold. Overview, Forecast and Coming nights all follow this.",
    body: <NightLevelsForm />,
  },
  {
    id: "moving",
    title: "Cost of moving a guest",
    about: "What it usually costs to place a guest in another hotel when the hotel is oversold: the room there, transport and goodwill.",
    body: <WalkCostForm />,
  },
];

export default function SettingsPage() {
  const { account } = useSession();
  return (
    <div className="space-y-6">
      {account ? (
        <Link href={homeOf(account.role)} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-3.5" aria-hidden="true" /> Back
        </Link>
      ) : null}
      <PageHeader title="Settings" subtitle="How this app reads your hotel. Saved for you, on this computer." />
      {SECTIONS.length > 2 ? (
        <nav aria-label="Settings sections" className="flex flex-wrap gap-2">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="rounded-lg border px-3 py-1.5 text-[13px] font-medium text-foreground hover:border-primary hover:text-primary-ink">
              {s.title}
            </a>
          ))}
        </nav>
      ) : null}
      {SECTIONS.map((s) => (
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
