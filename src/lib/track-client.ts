// ব্রাউজারের পিক্সেলগুলোতে ইভেন্ট — Meta (fbq), GA4 (gtag), TikTok (ttq)।
// সার্ভারও একই eventId দিয়ে পাঠায়, প্ল্যাটফর্ম দুটোকে এক ধরে।

export type TrackItem = { id: string; name?: string; price: number; quantity: number };
export type TrackName =
  "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase" | "Lead" | "Contact";

type W = Window & {
  fbq?: (...a: unknown[]) => void;
  gtag?: (...a: unknown[]) => void;
  ttq?: { track: (...a: unknown[]) => void; page: () => void };
};

const GA4: Record<TrackName, string> = {
  ViewContent: "view_item",
  AddToCart: "add_to_cart",
  InitiateCheckout: "begin_checkout",
  Purchase: "purchase",
  Lead: "generate_lead",
  Contact: "contact",
};

export function newEventId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function track(
  name: TrackName,
  opts: {
    eventId?: string;
    value?: number;
    items?: TrackItem[];
    contentType?: "product" | "product_group";
    orderNumber?: string;
  } = {},
) {
  if (typeof window === "undefined") return;
  const w = window as W;
  const items = opts.items ?? [];
  const contentType = opts.contentType ?? "product";
  try {
    w.fbq?.(
      "track",
      name,
      {
        currency: "BDT",
        ...(opts.value !== undefined ? { value: opts.value } : {}),
        ...(items.length
          ? {
              content_type: contentType,
              content_ids: items.map((i) => i.id),
              contents: items.map((i) => ({ id: i.id, quantity: i.quantity, item_price: i.price })),
              num_items: items.reduce((s, i) => s + i.quantity, 0),
            }
          : {}),
        ...(opts.orderNumber ? { order_id: opts.orderNumber } : {}),
      },
      opts.eventId ? { eventID: opts.eventId } : undefined,
    );
  } catch {}
  try {
    w.gtag?.("event", GA4[name], {
      currency: "BDT",
      ...(opts.value !== undefined ? { value: opts.value } : {}),
      ...(opts.orderNumber ? { transaction_id: opts.orderNumber } : {}),
      ...(items.length
        ? {
            items: items.map((i) => ({
              item_id: i.id,
              item_name: i.name ?? i.id,
              price: i.price,
              quantity: i.quantity,
            })),
          }
        : {}),
    });
  } catch {}
  try {
    w.ttq?.track(
      name,
      {
        currency: "BDT",
        ...(opts.value !== undefined ? { value: opts.value } : {}),
        ...(items.length
          ? {
              content_type: contentType,
              contents: items.map((i) => ({
                content_id: i.id,
                content_name: i.name,
                price: i.price,
                quantity: i.quantity,
              })),
            }
          : {}),
        ...(opts.orderNumber ? { order_id: opts.orderNumber } : {}),
      },
      opts.eventId ? { event_id: opts.eventId } : undefined,
    );
  } catch {}
}
