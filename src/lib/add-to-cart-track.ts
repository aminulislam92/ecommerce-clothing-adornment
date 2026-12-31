"use client";

import { trackServerEvent } from "@/actions/marketing-events";
import { newEventId, track } from "@/lib/track-client";

/** বিজ্ঞাপনের হিসাব (Pixel/GA4/TikTok) — ব্রাউজার আর সার্ভার, একই eventId */
export function trackAddToCart(v: {
  variantId: string;
  title: string;
  price: number;
  qty: number;
}) {
  const eventId = newEventId();
  track("AddToCart", {
    eventId,
    value: v.price * v.qty,
    items: [{ id: v.variantId, name: v.title, price: v.price, quantity: v.qty }],
  });
  void trackServerEvent({
    name: "AddToCart",
    eventId,
    variantId: v.variantId,
    quantity: v.qty,
    url: location.href,
  }).catch(() => {});
}
