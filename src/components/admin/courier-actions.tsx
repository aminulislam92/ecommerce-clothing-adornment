"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { RefreshCw, Truck } from "lucide-react";
import { bookCourier, checkCourierFraud, refreshCourier } from "@/actions/admin/courier";
import { cn } from "@/lib/utils";

type R = { ok: true; message?: string } | { ok: false; error: string };

function useRun() {
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<R>) =>
    start(async () => {
      const r = await fn();
      if (r.ok) toast.success(r.message ?? "হয়েছে");
      else toast.error(r.error);
    });
  return { pending, run };
}

export function BookCourierButtons({
  orderId,
  ready,
  preferred,
}: {
  orderId: string;
  ready: { steadfast: boolean; pathao: boolean };
  preferred: "steadfast" | "pathao";
}) {
  const { pending, run } = useRun();
  const options = (
    [
      ["steadfast", "স্টিডফাস্টে বুক"],
      ["pathao", "পাঠাওতে বুক"],
    ] as const
  ).toSorted((a) => (a[0] === preferred ? -1 : 1));
  return (
    <div className="grid gap-2">
      <div className="grid gap-2 sm:grid-cols-2">
        {options.map(([p, label]) => (
          <button
            key={p}
            type="button"
            disabled={pending || !ready[p]}
            onClick={() => run(() => bookCourier(orderId, p))}
            className={cn(
              "inline-flex h-11 items-center justify-center gap-2 rounded-lg text-sm font-medium disabled:opacity-50",
              p === preferred ? "bg-primary text-primary-foreground" : "border",
            )}
          >
            <Truck className="size-4" /> {pending ? "বুক হচ্ছে..." : label}
          </button>
        ))}
      </div>
      {!ready.steadfast && !ready.pathao ? (
        <p className="text-muted-foreground text-xs">
          কুরিয়ারে সরাসরি বুক করতে{" "}
          <a href="/admin/settings/integrations" className="underline">
            সেটিংস → কুরিয়ার ও SMS
          </a>
          -এ চাবি বসান। ততদিন লেবেল প্রিন্ট করে কুরিয়ারে দিন আর অবস্থা &ldquo;কুরিয়ারে&rdquo; করুন।
        </p>
      ) : null}
    </div>
  );
}

export function RefreshCourierButton({ orderId }: { orderId: string }) {
  const { pending, run } = useRun();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => run(() => refreshCourier(orderId))}
      className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm font-medium disabled:opacity-50"
    >
      <RefreshCw className={cn("size-4", pending && "animate-spin")} /> কুরিয়ার থেকে আপডেট
    </button>
  );
}

export function CheckFraudButton({ phone, label }: { phone: string; label: string }) {
  const { pending, run } = useRun();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => run(() => checkCourierFraud(phone))}
      className="h-9 rounded-lg border px-3 text-sm font-medium disabled:opacity-50"
    >
      {pending ? "খোঁজা হচ্ছে..." : label}
    </button>
  );
}
