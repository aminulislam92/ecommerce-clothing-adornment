"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { PackageCheck, PackageX } from "lucide-react";
import { receiveReturn } from "@/actions/admin/orders";

export function ReceiveReturn({ id, orderNumber }: { id: string; orderNumber: string }) {
  const [pending, startTransition] = useTransition();
  const [charge, setCharge] = useState("");
  const run = (damaged: boolean) => {
    if (damaged && !window.confirm(`${orderNumber}: পণ্য নষ্ট/হারানো — স্টকে তোলা হবে না। নিশ্চিত?`))
      return;
    startTransition(async () => {
      const res = await receiveReturn(id, damaged, Number(charge) || 0);
      if (res.ok)
        toast.success(damaged ? "রিসিভ হয়েছে (স্টকে তোলা হয়নি)" : "রিসিভ হয়েছে — পণ্য স্টকে ফেরত");
      else toast.error(res.error);
    });
  };
  return (
    <div className="grid gap-2">
      <label className="flex items-center gap-2 text-sm">
        <span className="text-muted-foreground">কুরিয়ারের ফেরত চার্জ (৳)</span>
        <input
          type="number"
          min={0}
          step="1"
          inputMode="numeric"
          value={charge}
          onChange={(e) => setCharge(e.target.value)}
          placeholder="না থাকলে খালি"
          aria-label={`${orderNumber} কুরিয়ারের ফেরত চার্জ`}
          className="bg-background h-9 w-32 rounded-lg border px-2"
        />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={() => run(false)}
          className="bg-primary text-primary-foreground inline-flex h-10 items-center justify-center gap-1.5 rounded-lg text-sm font-medium disabled:opacity-50"
        >
          <PackageCheck className="size-4" /> ঠিক আছে, স্টকে তুলুন
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() => run(true)}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border text-sm font-medium disabled:opacity-50"
        >
          <PackageX className="size-4" /> নষ্ট/হারানো
        </button>
      </div>
    </div>
  );
}
