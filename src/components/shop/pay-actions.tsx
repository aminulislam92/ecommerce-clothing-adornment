"use client";

import { useState, useTransition } from "react";
import { Banknote, CreditCard } from "lucide-react";
import { payOnDelivery, retryPayment } from "@/actions/payment";

export function PayActions({ orderNumber, total }: { orderNumber: string; total: string }) {
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<{ ok: boolean; error?: string } | undefined>) =>
    start(async () => {
      const r = await fn();
      if (r && !r.ok) setError(r.error ?? "সমস্যা হয়েছে");
    });
  return (
    <div className="grid gap-3">
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => retryPayment(orderNumber))}
        className="bg-brand text-brand-ink inline-flex h-12 items-center justify-center gap-2 rounded-xl font-semibold disabled:opacity-60"
      >
        <CreditCard className="size-5" /> {pending ? "অপেক্ষা করুন..." : `আবার পেমেন্ট করুন · ${total}`}
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => run(() => payOnDelivery(orderNumber))}
        className="inline-flex h-12 items-center justify-center gap-2 rounded-xl border font-medium disabled:opacity-60"
      >
        <Banknote className="size-5" /> পণ্য হাতে পেয়ে টাকা দেব
      </button>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
    </div>
  );
}
