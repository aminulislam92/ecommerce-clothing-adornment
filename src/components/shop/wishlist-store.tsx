"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { myWishlistIds, toggleWishlist } from "@/actions/account";

// পছন্দের তালিকা — দোকানের সব জায়গায় (কার্ডের ♡, হেডার/নিচের মেনুর সংখ্যা, পণ্যের পাতার বোতাম)
// একই অবস্থা। পণ্যের কার্ড সবার জন্য একই (ক্যাশ করা), তাই কোনটা রাখা সেটা ব্রাউজারে আনা হয়।

type Store = {
  /** null = লগইন নেই বা এখনো আনা হয়নি */
  ids: Set<string> | null;
  has: (id: string) => boolean;
  toggle: (id: string) => Promise<boolean | null>;
  pending: (id: string) => boolean;
  /** লগইন না থাকলে আবার জিজ্ঞেস — পাতা বদলালে WishlistSync ডাকে */
  refresh: () => void;
};

const Ctx = createContext<Store | null>(null);

export function WishlistProvider({ children }: { children: React.ReactNode }) {
  const [ids, setIds] = useState<Set<string> | null>(null);
  const [busy, setBusy] = useState<Set<string>>(new Set());
  const router = useRouter();
  const loggedIn = useRef(false);

  // প্রথমবার, আর লগইন না থাকলে পাতা বদলের সময় আবার (এর মধ্যে লগইন করে থাকতে পারেন)
  const refresh = useCallback(() => {
    if (loggedIn.current) return;
    myWishlistIds()
      .then((list) => {
        if (!list) return;
        loggedIn.current = true;
        setIds(new Set(list));
      })
      .catch(() => {});
  }, []);

  const toggle = useCallback(
    async (id: string) => {
      if (busy.has(id)) return null;
      const was = ids?.has(id) ?? false;
      // লগইনের ঠিক পরে তালিকা আসার আগেই চাপলেও চলবে — সফল হলে নতুন করে শুরু
      const set = (on: boolean, force = false) =>
        setIds((prev) => {
          if (!prev && !force) return prev;
          const next = new Set(prev ?? []);
          if (on) next.add(id);
          else next.delete(id);
          return next;
        });
      set(!was);
      setBusy((b) => new Set(b).add(id));
      try {
        const r = await toggleWishlist(id);
        if (r.ok) {
          set(r.saved, true);
          if (!loggedIn.current) refresh();
          toast.success(r.saved ? "পছন্দের তালিকায় রাখা হয়েছে" : "পছন্দের তালিকা থেকে সরানো হয়েছে");
          return r.saved;
        }
        set(was);
        if (r.needLogin) {
          toast("পছন্দের তালিকা রাখতে লগইন করুন");
          const here = window.location.pathname + window.location.search;
          router.push(`/login?callbackUrl=${encodeURIComponent(here)}`);
        } else toast.error(r.error);
        return null;
      } finally {
        setBusy((b) => {
          const next = new Set(b);
          next.delete(id);
          return next;
        });
      }
    },
    [ids, busy, router, refresh],
  );

  return (
    <Ctx.Provider
      value={{
        ids,
        has: (id) => ids?.has(id) ?? false,
        toggle,
        pending: (id) => busy.has(id),
        refresh,
      }}
    >
      {children}
    </Ctx.Provider>
  );
}

const noop = () => () => {};
/**
 * হাইড্রেশনের সময় false, তারপর true — পাতার কিছু অংশ (Suspense) দেরিতে হাইড্রেট হয়, ততক্ষণে
 * তালিকা এসে গেলে সার্ভারের HTML আর ব্রাউজারের প্রথম রেন্ডার আলাদা হয়ে যেত (React #418)।
 */
export function useHydrated() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

/** হাইড্রেট না হওয়া পর্যন্ত "জানা নেই" (ids = null) */
export function useWishlist() {
  const store = useContext(Ctx);
  const hydrated = useHydrated();
  if (!store || hydrated) return store;
  return { ...store, ids: null, has: () => false };
}

/** হেডার/নিচের মেনুর জন্য — কতগুলো রাখা (লগইন না থাকলে ০) */
export function useWishlistCount() {
  return useWishlist()?.ids?.size ?? 0;
}

/** পাতা বদল দেখে তালিকা আনা — usePathname-এর জন্য লেআউটে Suspense-এর ভেতরে রাখা */
export function WishlistSync() {
  const pathname = usePathname();
  const store = useContext(Ctx);
  const refresh = store?.refresh;
  useEffect(() => {
    refresh?.();
  }, [pathname, refresh]);
  return null;
}
