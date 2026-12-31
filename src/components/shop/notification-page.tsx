"use client";

import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { BellRing } from "lucide-react";
import {
  markAllNotificationsRead,
  markNotificationRead,
  pushPublicKey,
  removePushSubscription,
  savePushSubscription,
  setOffersOptOut,
  type NotifItem,
} from "@/actions/notifications";
import { NotifRow } from "@/components/shop/notification-bell";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

export function NotificationList({ initial }: { initial: NotifItem[] }) {
  const [items, setItems] = useState(initial);
  const unread = items.filter((i) => !i.read).length;
  if (!items.length)
    return (
      <div className="rounded-xl border border-dashed p-8 text-center">
        <p className="text-muted-foreground text-sm">
          এখনো কোনো নোটিফিকেশন নেই। অর্ডারের খবর, পছন্দের পণ্যের দাম কমা বা আবার স্টকে আসা — সব এখানে
          আসবে।
        </p>
      </div>
    );
  return (
    <section aria-label="নোটিফিকেশনের তালিকা" className="bg-background rounded-xl border">
      <div className="flex items-center justify-between border-b px-4 py-2.5">
        <p className="text-sm">{unread ? `${unread.toLocaleString("bn-BD")}টি নতুন` : "সব পড়া"}</p>
        {unread ? (
          <button
            type="button"
            className="text-brand text-sm font-medium"
            onClick={() => {
              setItems((l) => l.map((i) => ({ ...i, read: true })));
              void markAllNotificationsRead();
            }}
          >
            সব পড়া হয়েছে
          </button>
        ) : null}
      </div>
      <ul className="divide-y">
        {items.map((n) => (
          <li key={n.id}>
            <NotifRow
              n={n}
              onOpen={() => {
                setItems((l) => l.map((i) => (i.id === n.id ? { ...i, read: true } : i)));
                void markNotificationRead(n.id);
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

export function OffersToggle({ initialOptOut }: { initialOptOut: boolean }) {
  const [on, setOn] = useState(!initialOptOut);
  const [pending, start] = useTransition();
  return (
    <label className="flex items-start justify-between gap-4">
      <span>
        <span className="block text-sm font-medium">অফার ও নতুন খবর</span>
        <span className="text-muted-foreground block text-sm">
          ছাড়, নতুন কালেকশন ইত্যাদি দোকানের পাঠানো খবর
        </span>
      </span>
      <Switch
        checked={on}
        disabled={pending}
        aria-label="অফার ও নতুন খবরের নোটিফিকেশন"
        onCheckedChange={(v) =>
          start(async () => {
            setOn(v);
            const r = await setOffersOptOut(!v);
            if (r.ok) toast.success(v ? "অফারের নোটিফিকেশন চালু" : "অফারের নোটিফিকেশন বন্ধ");
            else setOn(!v);
          })
        }
      />
    </label>
  );
}

const b64ToBytes = (b64: string) => {
  const s = atob(
    (b64 + "=".repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/"),
  );
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

type PushState = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on";

/** ফোন/কম্পিউটারে পুশ নোটিফিকেশন চালু/বন্ধ */
export function PushOptIn() {
  const [state, setState] = useState<PushState>("loading");
  const [pending, start] = useTransition();

  useEffect(() => {
    let live = true;
    const detect = async (): Promise<PushState> => {
      const ok =
        "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      // iPhone-এ শুধু হোম স্ক্রিনে যোগ করা সাইটে পুশ চলে
      if (!ok) return /iphone|ipad|ipod/i.test(navigator.userAgent) ? "ios-install" : "unsupported";
      if (Notification.permission === "denied") return "denied";
      try {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        return (await reg?.pushManager.getSubscription()) ? "on" : "off";
      } catch {
        return "off";
      }
    };
    void detect().then((st) => live && setState(st));
    return () => {
      live = false;
    };
  }, []);

  const enable = () =>
    start(async () => {
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") {
          setState(perm === "denied" ? "denied" : "off");
          return;
        }
        const reg = await navigator.serviceWorker.register("/sw.js");
        await navigator.serviceWorker.ready;
        const key = await pushPublicKey();
        const sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: b64ToBytes(key),
        });
        const r = await savePushSubscription({
          ...sub.toJSON(),
          userAgent: navigator.userAgent.slice(0, 300),
        });
        if (!r.ok) throw new Error(r.error);
        setState("on");
        toast.success("এই ডিভাইসে নোটিফিকেশন চালু হয়েছে");
      } catch (e) {
        toast.error(e instanceof Error && e.message ? e.message : "চালু করা গেল না");
      }
    });

  const disable = () =>
    start(async () => {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
      toast.success("এই ডিভাইসে নোটিফিকেশন বন্ধ");
    });

  return (
    <div className="flex items-start justify-between gap-4" data-testid="push-optin">
      <span>
        <span className="flex items-center gap-1.5 text-sm font-medium">
          <BellRing className="size-4" /> ফোনে নোটিফিকেশন
        </span>
        <span className="text-muted-foreground block text-sm">
          {state === "on"
            ? "এই ডিভাইসে চালু আছে — সাইট বন্ধ থাকলেও আসবে।"
            : state === "denied"
              ? "ব্রাউজারে বন্ধ করা আছে — ঠিকানার বারের বাঁয়ের 🔒 চিহ্ন → Notifications → Allow।"
              : state === "ios-install"
                ? "iPhone-এ: নিচের Share বোতাম → Add to Home Screen, তারপর হোম স্ক্রিন থেকে সাইট খুলে এখানে চালু করুন।"
                : state === "unsupported"
                  ? "এই ব্রাউজারে চলে না — Chrome ব্যবহার করুন।"
                  : "অর্ডারের খবর ফোনে সাথে সাথে পাবেন, সাইট বন্ধ থাকলেও।"}
        </span>
      </span>
      {state === "off" ? (
        <Button size="sm" onClick={enable} disabled={pending}>
          চালু করুন
        </Button>
      ) : state === "on" ? (
        <Button size="sm" variant="outline" onClick={disable} disabled={pending}>
          বন্ধ করুন
        </Button>
      ) : null}
    </div>
  );
}
