"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { findVariants, type VariantPick } from "@/lib/variant-search";
import { requirePermission } from "@/lib/dal";
import { logMovement, syncProductTotals } from "@/lib/order-stock";
import {
  generatePurchaseNumber,
  landedUnitCost,
  purchaseTotals,
  weightedCost,
} from "@/lib/purchases";
import { nestedValidationError, validationError, type ActionResult } from "@/lib/action-result";
import {
  paymentSchema,
  purchaseSchema,
  receiveSchema,
  supplierSchema,
} from "@/validations/purchase";

const id = z.string().min(1).max(40);
class PurchaseError extends Error {}

const done = (message: string, catalog = false) => {
  if (catalog) updateTag("catalog");
  refresh();
  return message;
};

// ───────── সাপ্লায়ার ─────────

export async function saveSupplier(
  supplierId: string | null,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  await requirePermission("purchases:manage");
  const p = supplierSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  const data = {
    name: p.data.name,
    phone: p.data.phone || null,
    address: p.data.address || null,
    note: p.data.note || null,
  };
  const dup = await prisma.supplier.findFirst({
    where: { name: { equals: data.name, mode: "insensitive" }, NOT: { id: supplierId ?? "" } },
    select: { id: true },
  });
  if (dup) return { ok: false, error: "", fieldErrors: { name: ["এই নামে সাপ্লায়ার আছে"] } };
  const row = supplierId
    ? await prisma.supplier.update({ where: { id: supplierId }, data, select: { id: true } })
    : await prisma.supplier.create({ data, select: { id: true } });
  return {
    ok: true,
    message: done(supplierId ? "সাপ্লায়ার সেভ হয়েছে" : "সাপ্লায়ার যোগ হয়েছে"),
    data: { id: row.id },
  };
}

export async function setSupplierActive(
  supplierId: string,
  active: boolean,
): Promise<ActionResult> {
  await requirePermission("purchases:manage");
  if (!id.safeParse(supplierId).success) return { ok: false, error: "ভুল তথ্য" };
  await prisma.supplier.update({ where: { id: supplierId }, data: { isActive: active } });
  return { ok: true, message: done(active ? "চালু করা হয়েছে" : "বন্ধ করা হয়েছে") };
}

// ───────── ক্রয়ের জন্য পণ্য খোঁজা ─────────

export type PurchasePick = VariantPick;

export async function searchPurchaseVariants(q: string): Promise<PurchasePick[]> {
  await requirePermission("purchases:manage");
  return findVariants(q);
}

// ───────── ক্রয় তৈরি / এডিট ─────────

export async function savePurchase(
  purchaseId: string | null,
  input: unknown,
  submit: "draft" | "order",
): Promise<ActionResult<{ id: string }>> {
  const user = await requirePermission("purchases:manage");
  const p = purchaseSchema.safeParse(input);
  if (!p.success) return nestedValidationError(p.error);
  const d = p.data;
  if (
    d.discount > 0 &&
    d.discount >= d.items.reduce((s, i) => s + i.quantity * i.unitCost, 0) + d.extraCost
  )
    return { ok: false, error: "", fieldErrors: { discount: ["ছাড় মোটের চেয়ে কম হতে হবে"] } };

  if (d.supplierId) {
    const s = await prisma.supplier.findUnique({
      where: { id: d.supplierId },
      select: { id: true },
    });
    if (!s) return { ok: false, error: "", fieldErrors: { supplierId: ["সাপ্লায়ার পাওয়া যায়নি"] } };
  } else if (submit === "order") {
    return { ok: false, error: "", fieldErrors: { supplierId: ["অর্ডার দিতে সাপ্লায়ার বাছাই করুন"] } };
  }

  const variants = await prisma.productVariant.findMany({
    where: { id: { in: d.items.map((i) => i.variantId) } },
    select: {
      id: true,
      sku: true,
      label: true,
      product: { select: { name: true, nameBn: true } },
    },
  });
  const byId = new Map(variants.map((v) => [v.id, v]));
  const missing = d.items.findIndex((i) => !byId.has(i.variantId));
  if (missing >= 0)
    return {
      ok: false,
      error: "একটি পণ্য পাওয়া যায়নি — হয়তো মুছে ফেলা হয়েছে",
      fieldErrors: { [`items.${missing}.variantId`]: ["পাওয়া যায়নি"] },
    };
  const seen = new Set<string>();
  for (const [i, it] of d.items.entries()) {
    if (seen.has(it.variantId))
      return { ok: false, error: "", fieldErrors: { [`items.${i}.variantId`]: ["একই পণ্য দুবার"] } };
    seen.add(it.variantId);
  }

  if (purchaseId) {
    const cur = await prisma.purchase.findUnique({
      where: { id: purchaseId },
      select: { status: true, items: { select: { received: true } } },
    });
    if (!cur) return { ok: false, error: "ক্রয় পাওয়া যায়নি" };
    if (!["DRAFT", "ORDERED"].includes(cur.status) || cur.items.some((i) => i.received > 0))
      return { ok: false, error: "মাল আসা শুরু হলে আর এডিট করা যায় না" };
  }

  const { subtotal, total } = purchaseTotals(d.items, d.extraCost, d.discount);
  const fields = {
    supplierId: d.supplierId || null,
    expectedAt: d.expectedAt ? new Date(d.expectedAt) : null,
    extraCost: d.extraCost.toFixed(2),
    discount: d.discount.toFixed(2),
    subtotal: subtotal.toFixed(2),
    total: total.toFixed(2),
    note: d.note || null,
  };
  const items = d.items.map((i) => {
    const v = byId.get(i.variantId)!;
    return {
      variantId: v.id,
      title: v.product.nameBn || v.product.name,
      label: v.label,
      sku: v.sku,
      quantity: i.quantity,
      unitCost: i.unitCost.toFixed(2),
    };
  });

  const savedId = await prisma.$transaction(async (tx) => {
    if (purchaseId) {
      const cur = await tx.purchase.findUniqueOrThrow({ where: { id: purchaseId } });
      await tx.purchaseItem.deleteMany({ where: { purchaseId } });
      await tx.purchase.update({
        where: { id: purchaseId },
        data: {
          ...fields,
          ...(submit === "order" && cur.status === "DRAFT"
            ? { status: "ORDERED", orderedAt: new Date() }
            : {}),
          items: { create: items },
        },
      });
      return purchaseId;
    }
    let number = generatePurchaseNumber();
    for (let i = 0; i < 5 && (await tx.purchase.findUnique({ where: { number } })); i++)
      number = generatePurchaseNumber();
    const created = await tx.purchase.create({
      data: {
        ...fields,
        number,
        status: submit === "order" ? "ORDERED" : "DRAFT",
        orderedAt: submit === "order" ? new Date() : null,
        createdById: user.id,
        items: { create: items },
      },
      select: { id: true },
    });
    return created.id;
  });

  return {
    ok: true,
    message: done(
      submit === "order" ? 'ক্রয় অর্ডার দেওয়া হয়েছে — মাল এলে "মাল বুঝে নিন" চাপুন' : "খসড়া সেভ হয়েছে",
    ),
    data: { id: savedId },
  };
}

/** মাল এসেছে — স্টক বাড়ে, গড় কেনা দাম হালনাগাদ, খাতায় "ক্রয়ের মাল" */
export async function receivePurchase(purchaseId: string, input: unknown): Promise<ActionResult> {
  const user = await requirePermission("purchases:manage");
  if (!id.safeParse(purchaseId).success) return { ok: false, error: "ভুল তথ্য" };
  const p = receiveSchema.safeParse(input);
  if (!p.success) return nestedValidationError(p.error);
  const want = p.data.items.filter((i) => i.quantity > 0);
  if (!want.length) return { ok: false, error: "কোন পণ্য কতগুলো এসেছে লিখুন" };

  try {
    const result = await prisma.$transaction(async (tx) => {
      const pur = await tx.purchase.findUnique({
        where: { id: purchaseId },
        include: { items: true },
      });
      if (!pur) throw new PurchaseError("ক্রয় পাওয়া যায়নি");
      if (!["ORDERED", "PARTIAL"].includes(pur.status))
        throw new PurchaseError("এই ক্রয়ে এখন মাল বুঝে নেওয়া যায় না");
      const subtotal = Number(pur.subtotal);
      const extra = Number(pur.extraCost);
      const discount = Number(pur.discount);
      const products = new Set<string>();
      let units = 0;
      for (const w of want) {
        const item = pur.items.find((i) => i.id === w.itemId);
        if (!item) throw new PurchaseError("একটি লাইন পাওয়া যায়নি — পেজ রিফ্রেশ করুন");
        const left = item.quantity - item.received;
        if (w.quantity > left)
          throw new PurchaseError(
            `"${item.title}" — বাকি আছে মাত্র ${left.toLocaleString("bn-BD")}টি`,
          );
        // একই সময়ে দুজন বুঝে নিলেও দুবার যোগ হবে না
        const claimed = await tx.purchaseItem.updateMany({
          where: { id: item.id, received: item.received },
          data: { received: { increment: w.quantity } },
        });
        if (claimed.count === 0)
          throw new PurchaseError("এর মধ্যে কেউ মাল বুঝে নিয়েছে — পেজ রিফ্রেশ করুন");
        if (!item.variantId) continue; // পণ্য মুছে গেছে — শুধু হিসাবে
        const v = await tx.productVariant.findUnique({
          where: { id: item.variantId },
          select: { stock: true, costPrice: true },
        });
        if (!v) continue;
        const landed = landedUnitCost(Number(item.unitCost), subtotal, extra, discount);
        const cost = weightedCost(
          v.stock,
          v.costPrice === null ? null : Number(v.costPrice),
          w.quantity,
          landed,
        );
        const after = await tx.productVariant.update({
          where: { id: item.variantId },
          data: { stock: { increment: w.quantity }, costPrice: cost.toFixed(2) },
          select: { id: true, productId: true, sku: true, label: true, stock: true },
        });
        await logMovement(tx, after, w.quantity, {
          reason: "PURCHASE",
          refId: pur.id,
          userId: user.id,
          note: pur.number,
        });
        products.add(after.productId);
        units += w.quantity;
      }
      for (const pid of products) await syncProductTotals(tx, pid);
      const fresh = await tx.purchaseItem.findMany({
        where: { purchaseId },
        select: { quantity: true, received: true },
      });
      const all = fresh.every((i) => i.received >= i.quantity);
      await tx.purchase.update({
        where: { id: purchaseId },
        data: {
          status: all ? "RECEIVED" : "PARTIAL",
          ...(all ? { receivedAt: new Date() } : {}),
          ...(p.data.note ? { note: [pur.note, p.data.note].filter(Boolean).join("\n") } : {}),
        },
      });
      return { units, all };
    });
    return {
      ok: true,
      message: done(
        `${result.units.toLocaleString("bn-BD")}টি পিস স্টকে উঠেছে${result.all ? " — সব মাল এসে গেছে" : ""}`,
        true,
      ),
    };
  } catch (e) {
    if (e instanceof PurchaseError) return { ok: false, error: e.message };
    console.error("[purchase] receive", e);
    return { ok: false, error: "সেভ হয়নি — আবার চেষ্টা করুন" };
  }
}

/** কিছু মাল এসেছে, বাকিটা আর আসবে না — যতটা এসেছে ততটার দাম ধরে বন্ধ */
export async function closePurchase(purchaseId: string): Promise<ActionResult> {
  await requirePermission("purchases:manage");
  if (!id.safeParse(purchaseId).success) return { ok: false, error: "ভুল তথ্য" };
  const pur = await prisma.purchase.findUnique({
    where: { id: purchaseId },
    include: { items: true },
  });
  if (!pur || pur.status !== "PARTIAL") return { ok: false, error: "শুধু আংশিক আসা ক্রয় বন্ধ করা যায়" };
  const { subtotal, total } = purchaseTotals(
    pur.items.map((i) => ({ quantity: i.received, unitCost: Number(i.unitCost) })),
    Number(pur.extraCost),
    Number(pur.discount),
  );
  await prisma.purchase.update({
    where: { id: purchaseId },
    data: {
      status: "RECEIVED",
      receivedAt: new Date(),
      subtotal: subtotal.toFixed(2),
      total: total.toFixed(2),
      note: [pur.note, "বাকি মাল আসেনি — যতটা এসেছে ততটার দাম ধরা হলো"].filter(Boolean).join("\n"),
    },
  });
  return { ok: true, message: done("ক্রয় বন্ধ হয়েছে — মোট টাকা এসে পৌঁছানো মাল অনুযায়ী") };
}

export async function cancelPurchase(purchaseId: string): Promise<ActionResult> {
  await requirePermission("purchases:manage");
  if (!id.safeParse(purchaseId).success) return { ok: false, error: "ভুল তথ্য" };
  const pur = await prisma.purchase.findUnique({
    where: { id: purchaseId },
    select: { status: true, items: { select: { received: true } } },
  });
  if (!pur) return { ok: false, error: "ক্রয় পাওয়া যায়নি" };
  if (pur.status === "DRAFT") {
    await prisma.purchase.delete({ where: { id: purchaseId } });
    return { ok: true, message: done("খসড়া মুছে ফেলা হয়েছে") };
  }
  if (pur.status !== "ORDERED" || pur.items.some((i) => i.received > 0))
    return { ok: false, error: 'মাল আসা শুরু হলে বাতিল করা যায় না — বাকিটা আর না এলে "বন্ধ করুন"' };
  await prisma.purchase.update({ where: { id: purchaseId }, data: { status: "CANCELLED" } });
  return { ok: true, message: done("ক্রয় বাতিল হয়েছে") };
}

// ───────── সাপ্লায়ারকে টাকা ─────────

export async function addSupplierPayment(
  supplierId: string,
  purchaseId: string | null,
  input: unknown,
): Promise<ActionResult> {
  const user = await requirePermission("purchases:manage");
  if (!id.safeParse(supplierId).success) return { ok: false, error: "ভুল তথ্য" };
  const p = paymentSchema.safeParse(input);
  if (!p.success) return validationError(p.error);
  const supplier = await prisma.supplier.findUnique({
    where: { id: supplierId },
    select: { id: true },
  });
  if (!supplier) return { ok: false, error: "সাপ্লায়ার পাওয়া যায়নি" };
  if (purchaseId) {
    const pur = await prisma.purchase.findUnique({
      where: { id: purchaseId },
      select: { supplierId: true },
    });
    if (!pur || pur.supplierId !== supplierId)
      return { ok: false, error: "ক্রয়টি এই সাপ্লায়ারের নয়" };
  }
  await prisma.supplierPayment.create({
    data: {
      supplierId,
      purchaseId,
      amount: p.data.amount.toFixed(2),
      method: p.data.method,
      paidAt: p.data.paidAt ? new Date(p.data.paidAt) : new Date(),
      note: p.data.note || null,
      userId: user.id,
    },
  });
  return { ok: true, message: done(`৳${p.data.amount.toLocaleString("bn-BD")} পরিশোধ লেখা হয়েছে`) };
}

export async function deleteSupplierPayment(paymentId: string): Promise<ActionResult> {
  await requirePermission("purchases:manage");
  if (!id.safeParse(paymentId).success) return { ok: false, error: "ভুল তথ্য" };
  await prisma.supplierPayment.delete({ where: { id: paymentId } }).catch(() => null);
  return { ok: true, message: done("পরিশোধ মুছে ফেলা হয়েছে") };
}
