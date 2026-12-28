import { getSite } from "@/lib/catalog";
import { getIntegrations } from "@/lib/integrations";
import { formatBDT } from "@/lib/format";
import { sendSms } from "@/lib/sms";
import { raiseAlert } from "@/lib/alerts";

// SMS নোটিফিকেশন — সেটিংসে চালু/বন্ধ করা যায়। ব্যর্থ হলেও অর্ডারের কাজ আটকায় না।

export type NewOrderInfo = {
  id?: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  total: number;
  itemCount: number;
};

export async function notifyOwnerNewOrder(order: NewOrderInfo) {
  try {
    console.info(
      `[order] নতুন অর্ডার ${order.orderNumber} — ${order.customerName} (${order.customerPhone}), ৳${order.total}`,
    );
    // অ্যাডমিনের ঘণ্টা আইকনে — SMS চালু থাকুক বা না থাকুক
    await raiseAlert({
      kind: "NEW_ORDER",
      title: `নতুন অর্ডার ${order.orderNumber}`,
      body: `${order.customerName}, ${order.itemCount}টি পণ্য, ${formatBDT(order.total)}`,
      href: order.id ? `/admin/orders/${order.id}` : "/admin/orders",
      refKey: `order:${order.orderNumber}`,
    });
    const { sms } = await getIntegrations();
    if (!sms.notifyOwnerNewOrder || !sms.ownerPhone) return;
    await sendSms({
      to: sms.ownerPhone,
      message: `নতুন অর্ডার ${order.orderNumber}: ${order.customerName} ${order.customerPhone}, ${order.itemCount}টি পণ্য, ${formatBDT(order.total)}`,
      purpose: "ORDER_NEW_OWNER",
      orderId: order.id,
    });
  } catch {}
}

export async function notifyCustomerConfirmed(o: {
  id: string;
  orderNumber: string;
  customerPhone: string;
  total: number;
  due: number;
}) {
  try {
    const [{ sms }, site] = await Promise.all([getIntegrations(), getSite()]);
    if (!sms.notifyCustomerConfirmed) return;
    await sendSms({
      to: o.customerPhone,
      message: `${site.name}: আপনার অর্ডার ${o.orderNumber} কনফার্ম হয়েছে। মোট ${formatBDT(o.total)}${o.due < o.total ? `, ডেলিভারিতে দেবেন ${formatBDT(o.due)}` : ""}। ধন্যবাদ!`,
      purpose: "ORDER_CONFIRMED",
      orderId: o.id,
    });
  } catch {}
}

export async function notifyCustomerShipped(o: {
  id: string;
  orderNumber: string;
  customerPhone: string;
  due: number;
  courier: string;
  trackingCode: string | null;
}) {
  try {
    const [{ sms }, site] = await Promise.all([getIntegrations(), getSite()]);
    if (!sms.notifyCustomerShipped) return;
    const courier =
      o.courier === "pathao" ? "পাঠাও" : o.courier === "steadfast" ? "স্টিডফাস্ট" : "কুরিয়ার";
    await sendSms({
      to: o.customerPhone,
      message: `${site.name}: অর্ডার ${o.orderNumber} ${courier}-এ দেওয়া হয়েছে${o.trackingCode ? `, ট্র্যাকিং ${o.trackingCode}` : ""}। ডেলিভারিতে দেবেন ${formatBDT(o.due)}।`,
      purpose: "ORDER_SHIPPED",
      orderId: o.id,
    });
  } catch {}
}
