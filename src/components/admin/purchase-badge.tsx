import { PURCHASE_STATUS_LABEL } from "@/lib/purchases";
import { cn } from "@/lib/utils";

const TONE: Record<string, string> = {
  DRAFT: "bg-muted text-muted-foreground",
  ORDERED: "bg-sky-100 text-sky-900",
  PARTIAL: "bg-amber-100 text-amber-950",
  RECEIVED: "bg-emerald-100 text-emerald-900",
  CANCELLED: "bg-rose-100 text-rose-900",
};

export function PurchaseBadge({ status }: { status: string }) {
  return (
    <span
      className={cn("rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap", TONE[status])}
    >
      {PURCHASE_STATUS_LABEL[status] ?? status}
    </span>
  );
}
