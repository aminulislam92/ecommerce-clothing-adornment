// নতুন অর্ডারের খবর মালিককে — SMS প্রোভাইডার যুক্ত হবে ফেজ ৪-এ (T4.8)।
// ততদিন সার্ভার লগে লেখা হয়; অ্যাডমিনের অর্ডার পেজে "নতুন" ব্যাজ তো আছেই।
export type NewOrderInfo = {
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  total: number;
  itemCount: number;
};

export async function notifyOwnerNewOrder(order: NewOrderInfo) {
  try {
    console.info(
      `[order] নতুন অর্ডার ${order.orderNumber} — ${order.customerName} (${order.customerPhone}), ${order.itemCount}টি পণ্য, ৳${order.total}`,
    );
    // TODO(T4.8): sendSms(ownerPhone, `নতুন অর্ডার ${order.orderNumber} ৳${order.total}`)
  } catch {
    // নোটিফিকেশন ব্যর্থ হলেও অর্ডার আটকাবে না
  }
}
