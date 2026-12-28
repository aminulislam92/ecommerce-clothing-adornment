"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Bell } from "lucide-react";
import { alertCount, openAlerts, type AlertItem } from "@/actions/admin/alerts";
import { ALERT_KIND_LABEL } from "@/lib/alert-labels";
import { cn } from "@/lib/utils";

const timeFmt = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});

export function AlertBell({ initialCount }: { initialCount: number }) {
  const [count, setCount] = useState(initialCount);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AlertItem[] | null>(null);
  const [pending, start] = useTransition();
  const box = useRef<HTMLDivElement>(null);

  // প্রতি মিনিটে নতুন আছে কিনা (ট্যাব চোখের সামনে থাকলে)
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible")
        alertCount()
          .then(setCount)
          .catch(() => {});
    }, 60_000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (
        e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        className="hover:bg-muted relative rounded-full p-2"
        aria-label={count ? `নোটিফিকেশন, ${count.toLocaleString("bn-BD")}টি নতুন` : "নোটিফিকেশন"}
        aria-expanded={open}
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next)
            start(async () => {
              setItems(await openAlerts());
              setCount(0);
            });
        }}
      >
        <Bell className="size-5" />
        {count ? (
          <span className="bg-destructive absolute -top-0.5 -right-0.5 min-w-5 rounded-full px-1 text-center text-xs leading-5 font-medium text-white">
            {count > 99 ? "৯৯+" : count.toLocaleString("bn-BD")}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="নোটিফিকেশন"
          className="bg-background absolute right-0 z-50 mt-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl border shadow-lg"
        >
          <div className="flex items-center justify-between border-b px-4 py-2.5">
            <p className="font-semibold">নোটিফিকেশন</p>
            <Link
              href="/admin/alerts"
              className="text-primary text-sm underline-offset-4 hover:underline"
              onClick={() => setOpen(false)}
            >
              সব দেখুন
            </Link>
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            {items === null || (pending && !items.length) ? (
              <p className="text-muted-foreground p-6 text-center text-sm">লোড হচ্ছে…</p>
            ) : items.length === 0 ? (
              <p className="text-muted-foreground p-6 text-center text-sm">
                এখনো কোনো নোটিফিকেশন নেই
              </p>
            ) : (
              <ul className="divide-y">
                {items.map((a) => {
                  const inner = (
                    <>
                      <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
                        {a.unread ? (
                          <span className="bg-primary size-1.5 rounded-full" aria-label="নতুন" />
                        ) : null}
                        {ALERT_KIND_LABEL[a.kind as keyof typeof ALERT_KIND_LABEL]} ·{" "}
                        {timeFmt.format(new Date(a.createdAt))}
                      </p>
                      <p className={cn("text-sm", a.unread && "font-medium")}>{a.title}</p>
                      {a.body ? <p className="text-muted-foreground text-xs">{a.body}</p> : null}
                    </>
                  );
                  return (
                    <li key={a.id}>
                      {a.href ? (
                        <Link
                          href={a.href}
                          className={cn(
                            "hover:bg-muted block px-4 py-2.5",
                            a.unread && "bg-primary/5",
                          )}
                          onClick={() => setOpen(false)}
                        >
                          {inner}
                        </Link>
                      ) : (
                        <div className="px-4 py-2.5">{inner}</div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
