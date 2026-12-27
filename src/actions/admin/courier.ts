"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { BD_PHONE_REGEX } from "@/lib/format";
import { bookOrder, syncCourierStatus } from "@/lib/courier";
import { steadfastFraudScore } from "@/lib/courier/steadfast";
import { getIntegrations, isSteadfastReady } from "@/lib/integrations";
import { transitionOrder } from "@/lib/order-transition";
import type { ActionResult } from "@/lib/action-result";

const id = z.string().min(1).max(40);
const ids = z.array(id).min(1, "অর্ডার বাছাই করুন").max(100, "একবারে সর্বোচ্চ ১০০টি");
const provider = z.enum(["steadfast", "pathao"]);

async function staff() {
  const user = await getCurrentUser();
  return user && can(user.role, "orders:update") ? user : null;
}

export async function bookCourier(orderId: string, courier: string): Promise<ActionResult> {
  const user = await staff();
  if (!user) return { ok: false, error: "অনুমতি নেই" };
  const p = provider.safeParse(courier);
  if (!id.safeParse(orderId).success || !p.success) return { ok: false, error: "ভুল অনুরোধ" };
  const res = await bookOrder(orderId, p.data, user.id);
  refresh();
  if (!res.ok) return res;
  return {
    ok: true,
    message: `কুরিয়ারে বুক হয়েছে${res.trackingCode ? ` — ট্র্যাকিং ${res.trackingCode}` : ""}`,
  };
}

/** বাছাই করা অর্ডার একসাথে বুক — একটার পর একটা, কোনটা হলো না তা আলাদা করে জানায় */
export async function bookCourierBulk(
  orderIds: string[],
  courier: string,
): Promise<ActionResult<{ failed: string[] }>> {
  const user = await staff();
  if (!user) return { ok: false, error: "অনুমতি নেই" };
  const list = ids.safeParse(orderIds);
  const p = provider.safeParse(courier);
  if (!list.success || !p.success)
    return { ok: false, error: list.success ? "ভুল কুরিয়ার" : list.error.issues[0].message };
  let done = 0;
  const failed: string[] = [];
  for (const oid of list.data) {
    const res = await bookOrder(oid, p.data, user.id);
    if (res.ok) done++;
    else failed.push(res.error);
  }
  refresh();
  if (done === 0) return { ok: false, error: failed[0] ?? "কোনো অর্ডার বুক হয়নি" };
  return {
    ok: true,
    message: `${done}টি অর্ডার কুরিয়ারে বুক হয়েছে${failed.length ? `, ${failed.length}টি হয়নি` : ""}`,
    data: { failed },
  };
}

export async function bulkConfirm(orderIds: string[]): Promise<ActionResult> {
  const user = await staff();
  if (!user) return { ok: false, error: "অনুমতি নেই" };
  const list = ids.safeParse(orderIds);
  if (!list.success) return { ok: false, error: list.error.issues[0].message };
  let done = 0;
  for (const oid of list.data) {
    const res = await transitionOrder({ orderId: oid, next: "CONFIRMED", userId: user.id });
    if (res.ok) done++;
  }
  refresh();
  return done
    ? {
        ok: true,
        message: `${done}টি অর্ডার কনফার্ম হয়েছে${done < list.data.length ? ` (${list.data.length - done}টি আগেই অন্য অবস্থায় ছিল)` : ""}`,
      }
    : { ok: false, error: "বাছাই করা অর্ডারগুলো কনফার্ম করার অবস্থায় নেই" };
}

export async function refreshCourier(orderId: string): Promise<ActionResult> {
  const user = await staff();
  if (!user || !id.safeParse(orderId).success) return { ok: false, error: "অনুমতি নেই" };
  const res = await syncCourierStatus(orderId);
  refresh();
  return res.ok ? { ok: true, message: `কুরিয়ারের অবস্থা: ${res.status}` } : res;
}

/** কুরিয়ার নেটওয়ার্কে নম্বরটির রেকর্ড — দৈনিক কোটা আছে, তাই ফল কয়েক দিন রাখা হয় */
export async function checkCourierFraud(phone: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "orders:view") || !BD_PHONE_REGEX.test(phone))
    return { ok: false, error: "অনুমতি নেই" };
  const integ = await getIntegrations();
  if (!isSteadfastReady(integ))
    return { ok: false, error: "কুরিয়ার রেকর্ড দেখতে সেটিংসে Steadfast-এর চাবি বসান" };
  const res = await steadfastFraudScore(integ.steadfast, phone);
  if (!res.ok) return res;
  await prisma.fraudCheck.upsert({
    where: { phone },
    create: { phone, provider: "steadfast", data: res.data },
    update: { provider: "steadfast", data: res.data, checkedAt: new Date() },
  });
  refresh();
  return { ok: true, message: "কুরিয়ার রেকর্ড আনা হয়েছে" };
}
