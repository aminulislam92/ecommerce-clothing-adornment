"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { BD_PHONE_REGEX } from "@/lib/format";
import { toCustomerOrder, type CustomerOrder } from "@/lib/order-view";
import { normalizePhone } from "@/validations/checkout";

export type TrackState =
  | { status: "idle" }
  | { status: "found"; order: CustomerOrder; orderNumber: string; phone: string }
  | { status: "error"; error: string; orderNumber: string; phone: string };

const schema = z.object({
  orderNumber: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^ORD-\d{6}-\d{4}$/),
  phone: z.string().transform(normalizePhone).pipe(z.string().regex(BD_PHONE_REGEX)),
});

// ফোন নম্বর URL-এ না রেখে POST-এ — সার্ভার লগ/ব্রাউজার হিস্টোরিতে থাকে না
export async function trackOrder(_prev: TrackState, formData: FormData): Promise<TrackState> {
  const orderNumber = String(formData.get("orderNumber") ?? "");
  const phone = String(formData.get("phone") ?? "");
  const fail = (error: string): TrackState => ({ status: "error", error, orderNumber, phone });

  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`track:${ip}`, 15, 10 * 60 * 1000).ok)
    return fail("অনেকবার চেষ্টা হয়েছে — ১০ মিনিট পরে আবার দেখুন");

  const parsed = schema.safeParse({ orderNumber, phone });
  if (!parsed.success)
    return fail("অর্ডার নম্বর (যেমন ORD-261204-1247) আর ১১ সংখ্যার মোবাইল নম্বর ঠিকমতো লিখুন");

  const order = await prisma.order.findFirst({
    where: { orderNumber: parsed.data.orderNumber, customerPhone: parsed.data.phone },
    include: { items: true },
  });
  // কোনটা ভুল তা বলা হয় না — অন্যের অর্ডার নম্বর আন্দাজ করা কঠিন রাখতে
  if (!order) return fail("এই অর্ডার নম্বর ও মোবাইল নম্বরে কোনো অর্ডার পাওয়া যায়নি");
  return { status: "found", order: toCustomerOrder(order), orderNumber, phone };
}
