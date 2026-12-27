"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Ban, ShieldCheck } from "lucide-react";
import { blockPhone, unblockPhone } from "@/actions/admin/customers";
import { Textarea } from "@/components/ui/textarea";

export function BlockPhone({ phone, blocked }: { phone: string; blocked: boolean }) {
  const [reason, setReason] = useState("");
  const [pending, startTransition] = useTransition();
  const run = (fn: () => ReturnType<typeof unblockPhone>) =>
    startTransition(async () => {
      const res = await fn();
      if (res.ok) toast.success(res.message);
      else toast.error(res.error);
    });

  if (blocked)
    return (
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => unblockPhone(phone))}
        className="inline-flex h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium disabled:opacity-50"
      >
        <ShieldCheck className="size-4" /> ব্লক তুলে দিন
      </button>
    );

  return (
    <form
      className="grid gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        run(() => blockPhone(phone, reason));
      }}
    >
      <Textarea
        aria-label="ব্লকের কারণ"
        rows={2}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="কারণ (ঐচ্ছিক) — যেমন: ৩ বার পার্সেল ফেরত দিয়েছে"
      />
      <button
        type="submit"
        disabled={pending}
        className="border-destructive/40 text-destructive inline-flex h-10 items-center justify-center gap-2 rounded-lg border px-4 text-sm font-medium disabled:opacity-50 sm:justify-self-start"
      >
        <Ban className="size-4" /> নম্বরটি ব্লক করুন
      </button>
      <p className="text-muted-foreground text-xs">
        ব্লক করলে এই নম্বর দিয়ে ওয়েবসাইটে অর্ডার হবে না। হাতে অর্ডার তোলার সময় সতর্কবার্তা দেখাবে।
      </p>
    </form>
  );
}
