"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { LAST_ORDER_COOKIE } from "@/lib/cart";
import { notifyOwnerNewOrder } from "@/lib/notify";
import { startOnlinePayment } from "@/lib/payment/online";
import type { ActionResult } from "@/lib/action-result";

/** শুধু যে ব্রাউজার থেকে অর্ডার হয়েছে, আর অর্ডারটা এখনো পেমেন্টের অপেক্ষায় */
async function myPendingOrder(orderNumber: string) {
  if ((await cookies()).get(LAST_ORDER_COOKIE)?.value !== orderNumber) return null;
  const order = await prisma.order.findUnique({
    where: { orderNumber },
    include: { items: { select: { quantity: true } } },
  });
  if (
    !order ||
    order.paymentMethod !== "SSLCOMMERZ" ||
    order.paymentStatus !== "UNPAID" ||
    order.status !== "PENDING"
  )
    return null;
  return order;
}

export async function retryPayment(orderNumber: string): Promise<ActionResult> {
  const order = await myPendingOrder(orderNumber);
  if (!order) return { ok: false, error: "এই অর্ডারে আর পেমেন্ট করা যাবে না — পেজ রিফ্রেশ করুন" };
  const r = await startOnlinePayment(order.id);
  if (!r.ok) return { ok: false, error: "পেমেন্ট পেজ খোলা যায়নি — একটু পরে চেষ্টা করুন" };
  redirect(r.url);
}

/** অনলাইনে না পারলে ক্যাশ অন ডেলিভারিতে বদল — তখনই মালিকের কাছে নতুন অর্ডার হিসেবে যায় */
export async function payOnDelivery(orderNumber: string): Promise<ActionResult> {
  const order = await myPendingOrder(orderNumber);
  if (!order) return { ok: false, error: "অর্ডারটি বদলানো যাচ্ছে না — পেজ রিফ্রেশ করুন" };
  const changed = await prisma.order.updateMany({
    where: {
      id: order.id,
      paymentStatus: "UNPAID",
      status: "PENDING",
      paymentMethod: "SSLCOMMERZ",
    },
    data: { paymentMethod: "COD" },
  });
  if (changed.count === 0) return { ok: false, error: "অর্ডারটি এর মধ্যে বদলে গেছে" };
  await prisma.orderActivity.create({
    data: {
      orderId: order.id,
      kind: "NOTE",
      message: "কাস্টমার অনলাইন পেমেন্টের বদলে ক্যাশ অন ডেলিভারি বেছে নিয়েছেন",
    },
  });
  await notifyOwnerNewOrder({
    id: order.id,
    orderNumber,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    total: Number(order.total),
    itemCount: order.items.reduce((s, i) => s + i.quantity, 0),
  });
  redirect(`/order/success/${orderNumber}`);
}
