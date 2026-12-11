"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { homeOf } from "@/lib/accounts";
import { useSession } from "@/hooks/use-role";
import { PageHeader } from "@/components/page-header";
import { NightLevelsForm } from "@/components/night-levels-setting";
import { Card, CardContent } from "@/components/ui/card";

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
      <section className="space-y-3">
        <div>
          <h2 className="text-[16px] font-semibold text-foreground">Full and quiet nights</h2>
          <p className="text-[13px] text-muted-foreground">
            A night counts as full or quiet by the share of the rooms expected to be sold. Overview, Forecast and Coming nights all follow this.
          </p>
        </div>
        <Card>
          <CardContent className="py-5">
            <NightLevelsForm />
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
