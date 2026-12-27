"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import type { ActionResult } from "@/lib/action-result";

export async function deleteIncomplete(id: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "orders:update") || !z.string().min(1).max(40).safeParse(id).success)
    return { ok: false, error: "অনুমতি নেই" };
  await prisma.incompleteCheckout.deleteMany({ where: { id } });
  refresh();
  return { ok: true, message: "তালিকা থেকে সরানো হয়েছে" };
}
