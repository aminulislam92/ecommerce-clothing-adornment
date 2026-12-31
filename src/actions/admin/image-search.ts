"use server";

import { refresh, updateTag } from "next/cache";
import type { ActionResult } from "@/lib/action-result";
import { requirePermission } from "@/lib/dal";
import { prisma } from "@/lib/prisma";
import { DEMO_SAVE_MSG, isDemoAccount } from "@/lib/demo";
import { IMAGE_MODEL } from "@/lib/image-vec";
import {
  embedProduct,
  pendingProducts,
  setImageSearchEnabled,
  validVectors,
} from "@/lib/image-search";

export async function setImageSearchAction(enabled: boolean): Promise<ActionResult> {
  const user = await requirePermission("settings:manage");
  if (isDemoAccount(user)) return { ok: false, error: DEMO_SAVE_MSG };
  await setImageSearchEnabled(enabled === true);
  updateTag("settings");
  return { ok: true, message: enabled ? "ছবি দিয়ে খোঁজা চালু" : "ছবি দিয়ে খোঁজা বন্ধ" };
}

/** সার্ভারে কয়েকটা করে ছাপ বানানো — বোতাম চাপলে বারবার ডাকা হয় যতক্ষণ বাকি থাকে */
export async function embedPendingBatch(): Promise<{
  done: number;
  remaining: number;
  serverOk: boolean;
}> {
  await requirePermission("settings:manage");
  const { pending } = await pendingProducts(8);
  let done = 0;
  let serverOk = true;
  for (const p of pending) {
    const r = await embedProduct(p.id).catch(() => "fail" as const);
    if (r === "fail") {
      serverOk = false;
      break;
    }
    if (r === "done") done++;
  }
  if (done) updateTag("catalog");
  const { count } = await pendingProducts(0);
  return { done, remaining: count, serverOk };
}

/** সার্ভারে না চললে — ব্রাউজারে বানানোর তালিকা */
export async function pendingForBrowser(): Promise<{ id: string; url: string }[]> {
  await requirePermission("settings:manage");
  return (await pendingProducts(500)).pending;
}

/** ব্রাউজারে বানানো ছাপ জমা — ছবি তখনো একই আছে কিনা মিলিয়ে */
export async function saveBrowserVectors(
  items: { id: string; url: string; vec: number[] }[],
): Promise<ActionResult> {
  await requirePermission("settings:manage");
  if (!Array.isArray(items) || items.length > 20) return { ok: false, error: "ভুল অনুরোধ" };
  let saved = 0;
  for (const it of items) {
    if (typeof it?.id !== "string" || typeof it.url !== "string") continue;
    const v = validVectors([it.vec], 1);
    if (!v) continue;
    const first = await prisma.productImage.findFirst({
      where: { productId: it.id },
      orderBy: { position: "asc" },
      select: { url: true },
    });
    if (first?.url !== it.url) continue;
    await prisma.product.update({
      where: { id: it.id },
      data: { imageVec: v[0], imageVecUrl: it.url, imageVecModel: IMAGE_MODEL },
    });
    saved++;
  }
  if (saved) updateTag("catalog");
  return { ok: true, message: `${saved}টি সেভ হয়েছে` };
}

export async function refreshImageSearchPage() {
  await requirePermission("settings:manage");
  refresh();
}
