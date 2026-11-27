import type { LucideIcon } from "lucide-react";
import { Info } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "cn";

interface KpiCardProps {
  title: string;
  value: string;
  sub?: string;
  /** Longer explanation shown on hover — helps non-technical users read the KPI. */
  hint?: string;
  icon: LucideIcon;
  tone?: "default" | "positive" | "negative";
}

export function KpiCard({
  title,
  value,
  sub,
  hint,
  icon: Icon,
  tone = "default",
}: KpiCardProps) {
  return (
    <Card className="gap-0 py-4">
      <CardContent className="flex items-start justify-between gap-3 px-4">
        <div className="min-w-0">
          <p className="flex items-center gap-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            <span className="truncate">{title}</span>
            {hint ? (
              <Tooltip>
                <TooltipTrigger
                  type="button"
                  aria-label={`What is ${title}?`}
                  className="shrink-0 cursor-help rounded-full text-muted-foreground/60 transition-colors hover:text-foreground"
                >
                  <Info className="size-3.5" />
                </TooltipTrigger>
                <TooltipContent side="top" className="max-w-[240px] leading-relaxed">
                  {hint}
                </TooltipContent>
              </Tooltip>
            ) : null}
          </p>
          <p
            className={cn(
              "mt-1.5 truncate text-2xl font-semibold tabular-nums",
              tone === "positive" && "text-emerald-500 dark:text-emerald-400",
              tone === "negative" && "text-destructive",
            )}
          >
            {value}
          </p>
          {sub ? <p className="mt-1 text-xs text-muted-foreground">{sub}</p> : null}
        </div>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Icon className="size-4.5" />
        </span>
      </CardContent>
    </Card>
  );
}
