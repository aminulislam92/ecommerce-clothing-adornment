"use client";

import { useEffect } from "react";
import { trackServerEvent } from "@/actions/marketing-events";
import { newEventId, track } from "@/lib/track-client";

/** পণ্যের পেজ খুললে ViewContent — ব্রাউজার আর সার্ভার, একই eventId */
export function ViewContentTracker({
  productId,
  name,
  price,
}: {
  productId: string;
  name: string;
  price: number;
}) {
  useEffect(() => {
    const eventId = newEventId();
    track("ViewContent", {
      eventId,
      value: price,
      contentType: "product_group",
      items: [{ id: productId, name, price, quantity: 1 }],
    });
    void trackServerEvent({ name: "ViewContent", eventId, productId, url: location.href }).catch(
      () => {},
    );
  }, [productId, name, price]);
  return null;
}
