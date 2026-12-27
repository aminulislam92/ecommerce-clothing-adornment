"use client";

import { useEffect } from "react";
import { track, type TrackItem } from "@/lib/track-client";

/** সফল পেজে Purchase/Lead — সার্ভারও একই eventId পাঠায়; রিলোডে আবার নয় */
export function OrderTracker({
  name,
  eventId,
  orderNumber,
  value,
  items,
}: {
  name: "Purchase" | "Lead";
  eventId: string;
  orderNumber: string;
  value: number;
  items: TrackItem[];
}) {
  useEffect(() => {
    const key = `tracked:${eventId}`;
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
    } catch {}
    track(name, { eventId, orderNumber, value, items });
  }, [name, eventId, orderNumber, value, items]);
  return null;
}
