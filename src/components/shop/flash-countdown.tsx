"use client";

import { useSyncExternalStore } from "react";
import { Zap } from "lucide-react";
import { cn } from "@/lib/utils";

// সব কাউন্টডাউন একটাই টাইমারে চলে — পাতায় অনেক কার্ড থাকলেও
const subs = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
let nowMs = 0;
function subscribe(cb: () => void) {
  subs.add(cb);
  if (!timer) {
    nowMs = Date.now();
    timer = setInterval(() => {
      nowMs = Date.now();
      subs.forEach((f) => f());
    }, 1000);
  }
  return () => {
    subs.delete(cb);
    if (!subs.size && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}
const snap = () => nowMs || Date.now();
// সার্ভারে কিছু দেখায় না (সময় মিলবে না) — ব্রাউজারে এসে দেখায়
const serverSnap = () => 0;

const bn = (n: number) => n.toLocaleString("bn-BD", { minimumIntegerDigits: 2 });

function left(ms: number) {
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const hms = `${bn(h)}:${bn(m)}:${bn(sec)}`;
  return d > 0 ? `${d.toLocaleString("bn-BD")} দিন ${hms}` : hms;
}

/** ফ্ল্যাশ সেল কতক্ষণ বাকি — শেষ হলে নিজেই লুকায় */
export function FlashCountdown({
  endsAt,
  variant = "badge",
  className,
}: {
  endsAt: string;
  variant?: "badge" | "banner";
  className?: string;
}) {
  const now = useSyncExternalStore(subscribe, snap, serverSnap);
  if (!now) return null;
  const ms = Date.parse(endsAt) - now;
  if (!(ms > 0)) return null;
  const text = left(ms);
  if (variant === "banner")
    return (
      <div
        className={cn(
          "flex items-center gap-2 rounded-lg bg-amber-100 px-3 py-2 text-sm font-medium text-amber-950",
          className,
        )}
        data-testid="flash-banner"
      >
        <Zap className="size-4 shrink-0" aria-hidden />
        <span>ফ্ল্যাশ সেল — শেষ হতে বাকি</span>
        <span className="font-semibold tabular-nums" role="timer" aria-live="off">
          {text}
        </span>
      </div>
    );
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md bg-amber-400 px-1.5 py-0.5 text-xs font-semibold text-amber-950 tabular-nums",
        className,
      )}
      role="timer"
      aria-label={`ফ্ল্যাশ সেল, বাকি ${text}`}
      data-testid="flash-badge"
    >
      <Zap className="size-3" aria-hidden />
      {text}
    </span>
  );
}
