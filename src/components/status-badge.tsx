import { CheckCircle2, CircleAlert, Clock } from "lucide-react";
import { ToneBadge } from "@/components/kit";
import { formatGhs } from "@/lib/calculations";
import { cn } from "@/lib/utils";
import type { ShiftStatus } from "@/types/database";

export function ShiftStatusBadge({ status, reviewed }: { status: ShiftStatus; reviewed?: boolean }) {
  if (status === "FLAGGED") {
    return (
      <ToneBadge tone="danger">
        <CircleAlert aria-hidden />
        {reviewed ? "Flagged · signed off" : "Flagged"}
      </ToneBadge>
    );
  }
  if (status === "OPEN") {
    return (
      <ToneBadge tone="warning">
        <Clock aria-hidden />
        Open
      </ToneBadge>
    );
  }
  return (
    <ToneBadge tone="success">
      <CheckCircle2 aria-hidden />
      {reviewed ? "Signed off" : "Closed"}
    </ToneBadge>
  );
}

export function varianceTone(value: number) {
  return value < 0 ? "text-destructive" : value > 0 ? "text-warning" : "text-success";
}

export function VarianceText({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("font-semibold tabular-nums", varianceTone(value), className)}>
      {value > 0 ? "+" : ""}
      {formatGhs(value)}
    </span>
  );
}
