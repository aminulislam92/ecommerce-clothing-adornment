"use server";

import { redirect } from "next/navigation";
import { notifyCustomerConfirmed } from "@/lib/notify";
import { updateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { generateOrderNumber } from "@/lib/format";
import { findPickableVariants, type PickableVariant } from "@/lib/order-variants";
import { variantLabel } from "@/lib/cart";
import { linkOrderStock, StockError, takeStock, uniqueOrderNumber } from "@/lib/order-stock";
import { validationError, type ActionResult } from "@/lib/action-result";
import { DIVISIONS, findDistrict, zoneFor } from "@/data/bd-districts";
import { manualOrderSchema, type ManualOrderInput } from "@/validations/manual-order";
import { normalizePhone } from "@/validations/checkout";
import { checkStockAlerts } from "@/lib/alerts";

async function staff() {
  const user = await getCurrentUser();
  return user && can(user.role, "orders:update") ? user : null;
}

export type CustomerLookup = {
  name: string;
  district: string | null; // ইংরেজি নাম — সিলেক্টের মান
  area: string;
  address: string;
  orders: number;
  delivered: number;
  cancelled: number; // বাতিল + ফেরত
  blocked: boolean;
};

/** ফোন নম্বর দিলে আগের অর্ডার থেকে নাম-ঠিকানা আর ইতিহাস — পুরনো কাস্টমার চেনা ও ফেক অর্ডার আঁচ করা */
export async function lookupCustomer(phoneInput: string): Promise<CustomerLookup | null> {
  if (!(await staff())) return null;
  const phone = normalizePhone(phoneInput);
  if (!/^01[3-9]\d{8}$/.test(phone)) return null;
  const orders = await prisma.order.findMany({
    where: { customerPhone: phone },
    orderBy: { createdAt: "desc" },
    select: { customerName: true, shippingAddress: true, status: true },
    take: 50,
  });
  const blocked = !!(await prisma.blockedPhone.findUnique({ where: { phone } }));
  if (orders.length === 0)
    return blocked
      ? {
          name: "",
          district: null,
          area: "",
          address: "",
          orders: 0,
          delivered: 0,
          cancelled: 0,
          blocked,
        }
      : null;
  const last = orders[0];
  const addr = last.shippingAddress as { districtEn?: string; area?: string; address?: string };
  return {
    name: last.customerName,
    district: addr.districtEn ?? null,
    area: addr.area ?? "",
    address: addr.address ?? "",
    orders: orders.length,
    delivered: orders.filter((o) => o.status === "DELIVERED").length,
    cancelled: orders.filter((o) => ["CANCELLED", "RETURN_PENDING", "RETURNED"].includes(o.status))
      .length,
    blocked,
  };
}

export type { PickableVariant };

/** পণ্যের নাম বা SKU দিয়ে খোঁজা — অর্ডারে যোগ করার জন্য */
export async function searchOrderProducts(q: string): Promise<PickableVariant[]> {
  if (!(await staff())) return [];
  const term = q.trim().slice(0, 60);
  if (term.length < 2) return [];
  return findPickableVariants({
    product: { isActive: true },
    OR: [
      { sku: { contains: term, mode: "insensitive" } },
      { product: { name: { contains: term, mode: "insensitive" } } },
      { product: { nameBn: { contains: term, mode: "insensitive" } } },
    ],
  });
}

export async function createManualOrder(input: ManualOrderInput): Promise<ActionResult> {
  const user = await staff();
  if (!user) return { ok: false, error: "অনুমতি নেই" };
  const parsed = manualOrderSchema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const data = parsed.data;

  const variants = await prisma.productVariant.findMany({
    where: { id: { in: data.items.map((i) => i.variantId) } },
    include: { product: { select: { name: true, nameBn: true } } },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  if (byId.size !== data.items.length)
    return { ok: false, error: "একটি পণ্য আর পাওয়া যাচ্ছে না — তালিকা থেকে সরিয়ে আবার যোগ করুন" };

  const lines = data.items.map((i) => {
    const v = byId.get(i.variantId)!;
    return {
      variantId: v.id,
      title: v.product.nameBn || v.product.name,
      variantInfo: variantLabel(v),
      quantity: i.quantity,
      unitPrice: i.unitPrice,
    };
  });
  const district = findDistrict(data.district)!;
  const zone = zoneFor(district.name, data.dhakaArea);
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const total = subtotal - data.discount + data.deliveryCharge;

  let id = "";
  try {
    id = await prisma.$transaction(async (tx) => {
      const moved = await takeStock(tx, lines, { reason: "SALE", userId: user.id });
      const orderNumber = await uniqueOrderNumber(tx, generateOrderNumber);
      const activity: { kind: "CREATED" | "NOTE"; message: string; userId: string }[] = [
        {
          kind: "CREATED",
          message: `হাতে তোলা অর্ডার${data.confirm ? " (কনফার্ম)" : ""}`,
          userId: user.id,
        },
      ];
      if (data.internalNote)
        activity.push({ kind: "NOTE", message: data.internalNote, userId: user.id });
      const order = await tx.order.create({
        data: {
          orderNumber,
          source: data.source,
          status: data.confirm ? "CONFIRMED" : "PENDING",
          paymentMethod: "COD",
          paymentStatus: data.advancePaid >= total ? "PAID" : "UNPAID",
          deliveryZone: zone,
          customerName: data.name,
          customerPhone: data.phone,
          shippingAddress: {
            division: DIVISIONS[district.division],
            district: district.nameBn,
            districtEn: district.name,
            area: data.area || "",
            address: data.address,
          },
          note: data.note || null,
          subtotal,
          deliveryCharge: data.deliveryCharge,
          discount: data.discount,
          total,
          advancePaid: data.advancePaid,
          createdById: user.id,
          items: {
            create: lines.map((l) => ({
              variantId: l.variantId,
              productName: l.title,
              variantInfo: l.variantInfo,
              unitPrice: l.unitPrice,
              quantity: l.quantity,
            })),
          },
          activity: { create: activity },
        },
      });
      // এই নম্বরের অসম্পূর্ণ চেকআউট থাকলে তা এখন অর্ডার হয়ে গেছে
      await tx.incompleteCheckout.updateMany({
        where: { phone: data.phone, status: { not: "CONVERTED" } },
        data: {
          status: "CONVERTED",
          convertedOrderId: order.id,
          handledById: user.id,
          handledAt: new Date(),
        },
      });
      await linkOrderStock(tx, moved, order.id);
      if (data.exchangeFor) {
        // বদলের অর্ডার — ফেরতের সাথে জোড়া; পণ্য আগেই হাতে এসে থাকলে ফেরতটা শেষ
        const ret = await tx.orderReturn.findFirst({
          where: { id: data.exchangeFor, type: "EXCHANGE", exchangeOrderId: null },
          select: { id: true, status: true, number: true },
        });
        if (ret) {
          await tx.orderReturn.update({
            where: { id: ret.id },
            data: {
              exchangeOrderId: order.id,
              ...(ret.status === "RECEIVED" ? { status: "CLOSED" } : {}),
            },
          });
          await tx.orderActivity.create({
            data: {
              orderId: order.id,
              kind: "NOTE",
              message: `বদলের অর্ডার — ${ret.number}`,
              userId: user.id,
            },
          });
        }
      }
      return order.id;
    });
  } catch (e) {
    if (e instanceof StockError) return { ok: false, error: e.message };
    console.error("[order] createManualOrder failed", e);
    return { ok: false, error: "অর্ডার সেভ করা যায়নি — আবার চেষ্টা করুন" };
  }
  updateTag("catalog");
  await checkStockAlerts(lines.map((l) => l.variantId));
  if (data.confirm) {
    const o = await prisma.order.findUnique({ where: { id }, select: { orderNumber: true } });
    if (o)
      await notifyCustomerConfirmed({
        id,
        orderNumber: o.orderNumber,
        customerPhone: data.phone,
        total,
        due: Math.max(0, total - data.advancePaid),
      });
  }
  redirect(`/admin/orders/${id}?created=1`);
}
