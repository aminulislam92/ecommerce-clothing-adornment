"use client";

import { useState } from "react";
import { Check, Copy, TicketPercent } from "lucide-react";
import { toast } from "sonner";

type C = { code: string; summary: string; note: string | null; expiresAt: string | null };

const day = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  timeZone: "Asia/Dhaka",
});

/** পণ্যের পাতায় — এই পণ্যে চলা কুপন, এক ট্যাপে কপি */
export function ProductCoupons({ coupons }: { coupons: C[] }) {
  const [copied, setCopied] = useState<string | null>(null);
  if (!coupons.length) return null;
  const copy = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(code);
      toast.success(`কোড ${code} কপি হয়েছে — চেকআউটে দিন`);
    } catch {
      toast(`কোড: ${code}`);
    }
  };
  return (
    <section aria-label="এই পণ্যে কুপন" className="mt-5 grid gap-2">
      {coupons.slice(0, 3).map((c) => (
        <div
          key={c.code}
          className="border-brand/40 bg-brand/5 flex items-center gap-3 rounded-lg border border-dashed px-3 py-2 text-sm"
          data-testid={`pcoupon-${c.code}`}
        >
          <TicketPercent className="text-brand size-5 shrink-0" aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{c.summary}</p>
            {c.note || c.expiresAt ? (
              <p className="text-muted-foreground text-xs">
                {c.note}
                {c.note && c.expiresAt ? " · " : null}
                {c.expiresAt ? `${day.format(new Date(c.expiresAt))} পর্যন্ত` : null}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => copy(c.code)}
            aria-label={`কোড ${c.code} কপি করুন`}
            className="flex min-h-9 items-center gap-1.5 rounded-md border bg-white px-2.5 font-mono text-xs font-semibold"
          >
            {c.code}
            {copied === c.code ? (
              <Check className="size-3.5" aria-hidden />
            ) : (
              <Copy className="size-3.5" aria-hidden />
            )}
          </button>
        </div>
      ))}
    </section>
  );
}
