"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell } from "lucide-react";
import {
  markAllNotificationsRead,
  markNotificationRead,
  myNotifications,
  type BellData,
  type NotifItem,
} from "@/actions/notifications";
import { toBnDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

export const notifTime = new Intl.DateTimeFormat("bn-BD", {
  day: "numeric",
  month: "short",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Dhaka",
});

// দোকানের হেডারে বেল — সবার জন্য দেখায়। কাস্টমার: নোটিফিকেশন; অতিথি: লগইন করতে বলে;
// অ্যাডমিন/স্টাফ: এটা কাস্টমারদের, অ্যাডমিনের বেলের লিংক।
// ডেস্কটপে চাপলে ছোট তালিকা, মোবাইলে পুরো পাতা। পাতা খোলা থাকলে প্রতি মিনিটে নতুন আছে কিনা।
export function NotificationBell() {
  const [data, setData] = useState<BellData | null>(null);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();

  const load = useCallback(() => {
    myNotifications(8)
      .then(setData)
      .catch(() => {});
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 60_000);
    const onFocus = () => load();
    window.addEventListener("focus", onFocus);
    return () => {
      clearInterval(t);
      window.removeEventListener("focus", onFocus);
    };
  }, [load]);

  // বাইরে চাপলে বা Esc-এ বন্ধ
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // তথ্য আসার আগেও বেল দেখায় (জায়গা নড়ে না)
  const who = data?.who ?? "guest";
  const unread = data?.unread ?? 0;
  const items = data?.items ?? [];

  const readOne = (id: string) => {
    setData((d) =>
      d?.who === "customer"
        ? {
            ...d,
            unread: Math.max(0, d.unread - (d.items.find((i) => i.id === id && !i.read) ? 1 : 0)),
            items: d.items.map((i) => (i.id === id ? { ...i, read: true } : i)),
          }
        : d,
    );
    void markNotificationRead(id);
  };

  return (
    <div ref={box} className="relative ml-auto md:ml-2">
      <button
        type="button"
        aria-label={unread ? `নোটিফিকেশন, ${unread}টি নতুন` : "নোটিফিকেশন"}
        aria-expanded={open}
        aria-haspopup="dialog"
        onClick={() => {
          if (window.matchMedia("(min-width: 768px)").matches) {
            setOpen((o) => !o);
            if (!open) load();
          } else if (who === "customer") router.push("/account/notifications");
          else setOpen((o) => !o);
        }}
        className="relative grid size-10 place-items-center rounded-full"
      >
        <Bell className="size-5" />
        {unread ? (
          <span className="bg-brand text-brand-ink absolute top-0.5 right-0 grid h-4.5 min-w-4.5 place-items-center rounded-full px-1 text-[11px] leading-none font-semibold">
            {toBnDigits(unread > 99 ? "99+" : unread)}
          </span>
        ) : null}
      </button>
      {open ? (
        <div
          role="dialog"
          aria-label="নোটিফিকেশন"
          className="bg-background absolute top-12 right-0 z-50 w-96 max-w-[90vw] overflow-hidden rounded-xl border shadow-lg"
        >
          <div className="flex items-center justify-between border-b px-4 py-2.5">
            <p className="font-semibold">নোটিফিকেশন</p>
            {unread ? (
              <button
                type="button"
                className="text-brand text-sm font-medium"
                onClick={() => {
                  setData((d) =>
                    d?.who === "customer"
                      ? { ...d, unread: 0, items: d.items.map((i) => ({ ...i, read: true })) }
                      : d,
                  );
                  void markAllNotificationsRead();
                }}
              >
                সব পড়া হয়েছে
              </button>
            ) : null}
          </div>
          {who === "guest" ? (
            <div className="grid gap-3 px-4 py-6 text-center">
              <p className="text-muted-foreground text-sm">
                লগইন করলে অর্ডারের খবর, পছন্দের পণ্যের দাম কমা বা আবার স্টকে আসার খবর এখানে পাবেন।
              </p>
              <Link
                href="/login?callbackUrl=%2Faccount%2Fnotifications"
                onClick={() => setOpen(false)}
                className="bg-brand text-brand-ink justify-self-center rounded-full px-5 py-2 text-sm font-medium"
              >
                লগইন করুন
              </Link>
            </div>
          ) : who === "staff" ? (
            <div className="grid gap-3 px-4 py-6 text-center">
              <p className="text-muted-foreground text-sm">
                এই বেল কাস্টমারদের জন্য। আপনার (দোকানের) নোটিফিকেশন অ্যাডমিনের বেলে আসে।
              </p>
              <Link
                href="/admin/alerts"
                onClick={() => setOpen(false)}
                className="text-brand justify-self-center text-sm font-medium"
              >
                অ্যাডমিনের নোটিফিকেশন দেখুন
              </Link>
            </div>
          ) : items.length ? (
            <ul className="max-h-[60vh] divide-y overflow-y-auto">
              {items.map((n) => (
                <li key={n.id}>
                  <NotifRow n={n} onOpen={() => (readOne(n.id), setOpen(false))} />
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground px-4 py-8 text-center text-sm">
              এখনো কোনো নোটিফিকেশন নেই। অর্ডারের খবর, পছন্দের পণ্যের দাম কমা — সব এখানে আসবে।
            </p>
          )}
          {who === "customer" ? (
            <Link
              href="/account/notifications"
              onClick={() => setOpen(false)}
              className="hover:bg-muted block border-t px-4 py-2.5 text-center text-sm font-medium"
            >
              সব নোটিফিকেশন ও সেটিংস
            </Link>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function NotifRow({ n, onOpen }: { n: NotifItem; onOpen: () => void }) {
  const inner = (
    <>
      <span
        aria-hidden
        className={cn(
          "mt-1.5 size-2 shrink-0 rounded-full",
          n.read ? "bg-transparent" : "bg-brand",
        )}
      />
      <span className="min-w-0">
        <span className={cn("block text-sm", !n.read && "font-semibold")}>
          {n.read ? null : <span className="sr-only">নতুন: </span>}
          {n.title}
        </span>
        <span className="text-muted-foreground mt-0.5 block text-sm">{n.body}</span>
        <span className="text-muted-foreground mt-1 block text-xs">
          {notifTime.format(new Date(n.at))}
        </span>
      </span>
    </>
  );
  const cls = "hover:bg-muted/60 flex gap-3 px-4 py-3 text-left";
  return n.href ? (
    <Link href={n.href} onClick={onOpen} className={cls}>
      {inner}
    </Link>
  ) : (
    <button type="button" onClick={onOpen} className={cn(cls, "w-full")}>
      {inner}
    </button>
  );
}
