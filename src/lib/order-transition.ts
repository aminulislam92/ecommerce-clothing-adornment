import { revalidateTag, updateTag } from "next/cache";
import { notifyOrder } from "@/lib/customer-notify";
import { after } from "next/server";
import { sendOrderEvent } from "@/lib/order-events";
import type { OrderStatus } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { NEXT_STATUS, RESTOCK_STATUSES, STATUS_LABEL } from "@/lib/order-status";
import { returnStock } from "@/lib/order-stock";
import { notifyCustomerConfirmed, notifyCustomerShipped } from "@/lib/notify";
import { raiseAlert } from "@/lib/alerts";

export type TransitionResult = { ok: true } | { ok: false; error: string };

/**
 * অর্ডারের অবস্থা বদল — অ্যাডমিন বোতাম, কুরিয়ার বুকিং ও কুরিয়ারের webhook সবাই এটাই ডাকে।
 * নিয়মের বাইরে বদল হয় না; বাতিল/ফেরতে স্টক ফেরত; কনফার্ম/কুরিয়ারে কাস্টমারকে SMS।
 */
export async function transitionOrder(opts: {
  orderId: string;
  next: OrderStatus;
  userId: string | null;
  note?: string | null;
  restock?: boolean; // না দিলে নিয়ম অনুযায়ী
  silent?: boolean; // SMS পাঠাবে না
}): Promise<TransitionResult> {
  const order = await prisma.order.findUnique({
    where: { id: opts.orderId },
    include: { items: { select: { variantId: true, quantity: true } } },
  });
  if (!order) return { ok: false, error: "অর্ডার পাওয়া যায়নি" };
  if (!NEXT_STATUS[order.status].includes(opts.next))
    return {
      ok: false,
      error: `"${STATUS_LABEL[order.status]}" থেকে "${STATUS_LABEL[opts.next]}" করা যায় না`,
    };

  const restock = opts.restock ?? RESTOCK_STATUSES.includes(opts.next);
  try {
    await prisma.$transaction(async (tx) => {
      // শর্তসহ আপডেট — দুই জায়গা থেকে একসাথে বদলালেও স্টক দুবার ফেরত যাবে না
      const changed = await tx.order.updateMany({
        where: { id: order.id, status: order.status },
        data: {
          status: opts.next,
          // লাভ-ক্ষতিতে কোন মাসের হিসাব
          ...(opts.next === "DELIVERED" ? { deliveredAt: new Date() } : {}),
          ...(opts.next === "RETURNED" ? { returnedAt: new Date() } : {}),
          // কুরিয়ারে কতদিন / ফেরত কতদিন ধরে আসছে
          ...(opts.next === "SHIPPED" ? { shippedAt: new Date() } : {}),
          ...(opts.next === "RETURN_PENDING" ? { returningAt: new Date() } : {}),
          ...(opts.next === "DELIVERED" && order.paymentMethod === "COD"
            ? { paymentStatus: "PAID" }
            : {}),
        },
      });
      if (changed.count === 0) throw new Error("STALE");
      if (restock)
        await returnStock(tx, order.items, {
          reason: opts.next === "RETURNED" ? "RETURN" : "CANCEL",
          orderId: order.id,
          userId: opts.userId ?? null,
        });
      await tx.orderActivity.create({
        data: {
          orderId: order.id,
          kind: "STATUS_CHANGED",
          message: `${STATUS_LABEL[order.status]} → ${STATUS_LABEL[opts.next]}${restock ? " (স্টক ফেরত)" : ""}${opts.note ? ` — ${opts.note}` : ""}`,
          userId: opts.userId,
        },
      });
    });
  } catch (e) {
    if (e instanceof Error && e.message === "STALE")
      return { ok: false, error: "অর্ডারটি এর মধ্যে বদলে গেছে — পেজ রিফ্রেশ করুন" };
    throw e;
  }
  if (restock) refreshCatalog();

  if (opts.next === "RETURN_PENDING")
    await raiseAlert({
      kind: "COURIER_RETURN",
      title: `${order.orderNumber} ফেরত আসছে`,
      body: `${order.customerName} — পার্সেল হাতে পেলে রিটার্ন পেজ থেকে রিসিভ করুন`,
      href: "/admin/returns",
      refKey: `return:${order.id}`,
    });

  // "ডেলিভারিতে Purchase" মোডে বিজ্ঞাপন প্ল্যাটফর্মে বিক্রি জানানো
  if (opts.next === "DELIVERED") {
    try {
      after(() => sendOrderEvent(order.id, "delivered"));
    } catch {
      // রিকোয়েস্টের বাইরে (স্ক্রিপ্ট) — সাথে সাথেই
      void sendOrderEvent(order.id, "delivered");
    }
  }

  // কাস্টমারের বেলে (আর ফোনে পুশ) — SMS না গেলেও (silent) এটা যায়
  if (
    opts.next === "CONFIRMED" ||
    opts.next === "SHIPPED" ||
    opts.next === "DELIVERED" ||
    opts.next === "CANCELLED" ||
    opts.next === "RETURNED"
  )
    await notifyOrder(order.id, opts.next).catch(() => 0);

  if (!opts.silent) {
    const due = Math.max(0, Number(order.total) - Number(order.advancePaid));
    if (opts.next === "CONFIRMED")
      await notifyCustomerConfirmed({
        id: order.id,
        orderNumber: order.orderNumber,
        customerPhone: order.customerPhone,
        total: Number(order.total),
        due,
      });
    if (opts.next === "SHIPPED")
      await notifyCustomerShipped({
        id: order.id,
        orderNumber: order.orderNumber,
        customerPhone: order.customerPhone,
        due,
        courier: order.courierName ?? "",
        trackingCode: order.courierTrackingId,
      });
  }
  return { ok: true };
}

/**
 * স্টক বদলালে দোকানের ক্যাশ খালি — Server Action-এ সাথে সাথে (updateTag),
 * webhook/route handler-এ পরের ভিজিটে (revalidateTag); পেজ রেন্ডারের সময় কোনোটাই চলে না, তখন ক্যাশ নিজের সময়ে বদলায়
 */
export function refreshCatalog() {
  try {
    updateTag("catalog");
  } catch {
    try {
      revalidateTag("catalog", "max");
    } catch {}
  }
}
