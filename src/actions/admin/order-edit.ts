"use server";

import { redirect } from "next/navigation";
import { updateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { formatBDT } from "@/lib/format";
import { variantLabel } from "@/lib/cart";
import { linkOrderStock, returnStock, StockError, takeStock } from "@/lib/order-stock";
import { validationError, type ActionResult } from "@/lib/action-result";
import { DIVISIONS, findDistrict, zoneFor } from "@/data/bd-districts";
import { orderEditSchema, type OrderEditInput } from "@/validations/manual-order";
import { EDITABLE } from "@/lib/order-status";

class EditError extends Error {}

export async function updateOrder(id: string, input: OrderEditInput): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "orders:update")) return { ok: false, error: "অনুমতি নেই" };
  const parsed = orderEditSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const d = parsed.data;

  const order = await prisma.order.findUnique({
    where: { id: String(id).slice(0, 40) },
    include: { items: true },
  });
  if (!order) return { ok: false, error: "অর্ডার পাওয়া যায়নি" };
  if (!EDITABLE.includes(order.status))
    return { ok: false, error: "কুরিয়ারে দেওয়া বা শেষ হওয়া অর্ডার বদলানো যায় না" };

  const variants = await prisma.productVariant.findMany({
    where: { id: { in: d.items.map((i) => i.variantId) } },
    include: { product: { select: { name: true, nameBn: true } } },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  if (byId.size !== d.items.length)
    return { ok: false, error: "একটি পণ্য আর পাওয়া যাচ্ছে না — সরিয়ে আবার যোগ করুন" };
  const lines = d.items.map((i) => {
    const v = byId.get(i.variantId)!;
    return {
      variantId: v.id,
      title: v.product.nameBn || v.product.name,
      variantInfo: variantLabel(v),
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    };
  });
  const district = findDistrict(d.district)!;
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const total = subtotal - d.discount + d.deliveryCharge;
  // ওয়েবসাইটের অর্ডারের উৎস বদলায় না
  const source =
    order.source === "WEBSITE" ? "WEBSITE" : d.source === "WEBSITE" ? order.source : d.source;

  try {
    await prisma.$transaction(async (tx) => {
      // শর্তসহ — এর মধ্যে কেউ কুরিয়ারে দিয়ে থাকলে এডিট বাতিল
      const locked = await tx.order.updateMany({
        where: { id: order.id, status: { in: EDITABLE }, updatedAt: order.updatedAt },
        data: { updatedAt: new Date() },
      });
      if (locked.count === 0)
        throw new EditError("অর্ডারটি এর মধ্যে বদলে গেছে — পেজ রিফ্রেশ করে আবার চেষ্টা করুন");
      // পুরনো পণ্য স্টকে ফেরত, নতুন পণ্য স্টক থেকে — পরিমাণ বাড়লে/কমলে ঠিক হিসাব
      const ref = { reason: "ORDER_EDIT" as const, orderId: order.id, userId: user.id };
      await returnStock(tx, order.items, ref);
      await takeStock(tx, lines, ref);
      await tx.orderItem.deleteMany({ where: { orderId: order.id } });
      await tx.order.update({
        where: { id: order.id },
        data: {
          source,
          customerName: d.name,
          customerPhone: d.phone,
          deliveryZone: zoneFor(district.name, d.dhakaArea),
          shippingAddress: {
            division: DIVISIONS[district.division],
            district: district.nameBn,
            districtEn: district.name,
            area: d.area || "",
            address: d.address,
          },
          note: d.note || null,
          subtotal,
          deliveryCharge: d.deliveryCharge,
          discount: d.discount,
          total,
          advancePaid: d.advancePaid,
          paymentStatus:
            order.paymentMethod === "COD"
              ? d.advancePaid >= total
                ? "PAID"
                : "UNPAID"
              : order.paymentStatus,
          items: {
            create: lines.map((l) => ({
              variantId: l.variantId,
              productName: l.title,
              variantInfo: l.variantInfo,
              unitPrice: l.unitPrice,
              quantity: l.quantity,
            })),
          },
          activity: {
            create: {
              kind: "EDITED",
              message: `অর্ডার এডিট: মোট ${formatBDT(order.total)} → ${formatBDT(total)}, ${lines.reduce((s, l) => s + l.quantity, 0)}টি পণ্য`,
              userId: user.id,
            },
          },
        },
      });
      // আগের কেনা দাম রাখা (একই ভ্যারিয়েন্ট), নতুনগুলোতে এখনকার কেনা দাম
      for (const old of order.items) {
        if (old.variantId && old.unitCost !== null)
          await tx.orderItem.updateMany({
            where: { orderId: order.id, variantId: old.variantId },
            data: { unitCost: old.unitCost },
          });
      }
      await linkOrderStock(tx, [], order.id);
    });
  } catch (e) {
    if (e instanceof EditError || e instanceof StockError) return { ok: false, error: e.message };
    console.error("[order] updateOrder failed", e);
    return { ok: false, error: "অর্ডার সেভ করা যায়নি — আবার চেষ্টা করুন" };
  }
  updateTag("catalog");
  redirect(`/admin/orders/${order.id}`);
}
