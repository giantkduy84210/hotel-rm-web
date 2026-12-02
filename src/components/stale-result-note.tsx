"use client";

import { TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";

/**
 * Shown above an old result after any of its inputs have changed. The result
 * stays visible (the manager may still be reading it) but is clearly marked
 * as belonging to the previous inputs.
 */
export function StaleResultNote({ detail }: { detail?: string }) {
  return (
    <Alert className="border-warn/40 bg-warn/[0.04]">
      <TriangleAlert className="text-warn-ink" />
      <AlertTitle className="flex flex-wrap items-center gap-2 text-foreground">
        Inputs changed — run again
        <Badge
          variant="outline"
          className="border-warn/40 text-warn-ink"
        >
          Previous inputs
        </Badge>
      </AlertTitle>
      <AlertDescription className="text-muted-foreground">
        {detail ??
          "The result below was produced with the inputs that were on screen when it ran."}
      </AlertDescription>
    </Alert>
  );
}
