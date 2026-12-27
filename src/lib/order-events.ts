import { prisma } from "@/lib/prisma";
import { getMarketing, type PurchaseMode } from "@/lib/marketing";
import { sendServerEvent, type StdEvent, type Tracking } from "@/lib/server-events";

// অর্ডারের ইভেন্ট — কখন Purchase আর কখন Lead, এক জায়গায় ঠিক হয়।
// ক্যাশ অন ডেলিভারি: সেটিংসে "অর্ডারে" হলে অর্ডারেই Purchase; "ডেলিভারিতে" হলে অর্ডারে Lead, ডেলিভারিতে Purchase।
// অনলাইন পেমেন্ট: টাকা এলে Purchase।

export type OrderStage = "placed" | "paid" | "delivered";

/** কোন ধাপে কোন ইভেন্ট — ব্রাউজারের সফল পেজও এটা ব্যবহার করে */
export function orderEventFor(
  stage: OrderStage,
  o: { paymentMethod: string; orderNumber: string },
  mode: PurchaseMode,
): { name: StdEvent; eventId: string } | null {
  const online = o.paymentMethod === "SSLCOMMERZ";
  if (stage === "placed") {
    if (online) return null; // টাকা আসার অপেক্ষা
    return mode === "order"
      ? { name: "Purchase", eventId: o.orderNumber }
      : { name: "Lead", eventId: `lead-${o.orderNumber}` };
  }
  if (stage === "paid") return { name: "Purchase", eventId: o.orderNumber };
  // delivered — শুধু "ডেলিভারিতে" মোডে, ক্যাশ অন ডেলিভারির জন্য
  if (!online && mode === "delivered") return { name: "Purchase", eventId: o.orderNumber };
  return null;
}

export async function sendOrderEvent(orderId: string, stage: OrderStage) {
  try {
    const m = await getMarketing();
    const o = await prisma.order.findUnique({
      where: { id: orderId },
      select: {
        id: true,
        orderNumber: true,
        paymentMethod: true,
        total: true,
        customerPhone: true,
        userId: true,
        createdAt: true,
        tracking: true,
        user: { select: { email: true } },
        items: { select: { variantId: true, productName: true, quantity: true, unitPrice: true } },
      },
    });
    if (!o) return;
    const ev = orderEventFor(stage, o, m.meta.purchaseMode);
    if (!ev) return;
    const t = (o.tracking ?? {}) as Tracking;
    await sendServerEvent(
      {
        name: ev.name,
        eventId: ev.eventId,
        orderId: o.id,
        orderNumber: o.orderNumber,
        value: Number(o.total),
        url: t.url ?? null,
        contents: o.items.map((i) => ({
          id: i.variantId ?? i.productName,
          quantity: i.quantity,
          price: Number(i.unitPrice),
          name: i.productName,
        })),
        // ডেলিভারির Purchase অর্ডারের দিনেই হয়েছে ধরা হয় না — আজকের সময়
        time: stage === "placed" ? o.createdAt : new Date(),
        user: {
          ...t,
          phone: o.customerPhone,
          email: o.user?.email ?? null,
          externalId: o.userId,
        },
      },
      m,
    );
  } catch (e) {
    console.error("[marketing] order event", orderId, stage, (e as Error).message);
  }
}
