"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import type { OrderStatus } from "@/generated/prisma/enums";
import { updateOrderStatus } from "@/actions/admin/orders";
import { RESTOCK_STATUSES, STATUS_LABEL } from "@/lib/order-status";
import { cn } from "@/lib/utils";

// মোবাইলে বড় বোতাম — এক চাপে পরের ধাপ। বাতিল/ফেরতে নিশ্চিত হতে জিজ্ঞেস করে।
const PRIMARY: OrderStatus[] = ["CONFIRMED", "SHIPPED", "DELIVERED", "PROCESSING"];

export function OrderStatusChanger({ id, next }: { id: string; next: OrderStatus[] }) {
  const [pending, startTransition] = useTransition();
  if (next.length === 0)
    return <p className="text-muted-foreground text-sm">এই অর্ডারের অবস্থা আর বদলানো যাবে না।</p>;

  function change(status: OrderStatus) {
    if (
      RESTOCK_STATUSES.includes(status) &&
      !window.confirm(
        `অর্ডারটি "${STATUS_LABEL[status]}" করবেন? পণ্যগুলো স্টকে ফেরত যাবে, এটা আর উল্টানো যাবে না।`,
      )
    )
      return;
    startTransition(async () => {
      const res = await updateOrderStatus(id, status);
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
    });
  }

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {next.map((s) => (
        <button
          key={s}
          type="button"
          disabled={pending}
          onClick={() => change(s)}
          className={cn(
            "h-11 rounded-lg border text-sm font-medium disabled:opacity-50",
            PRIMARY.includes(s) && "bg-primary text-primary-foreground border-transparent",
            RESTOCK_STATUSES.includes(s) && "text-destructive border-destructive/40",
          )}
        >
          {STATUS_LABEL[s]} করুন
        </button>
      ))}
    </div>
  );
}
