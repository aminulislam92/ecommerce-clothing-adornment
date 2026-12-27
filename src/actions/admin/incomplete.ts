"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import type { ActionResult } from "@/lib/action-result";

const idSchema = z.string().min(1).max(40);

async function staff() {
  const user = await getCurrentUser();
  return user && can(user.role, "orders:update") ? user : null;
}

export async function deleteIncomplete(id: string): Promise<ActionResult> {
  const user = await staff();
  if (!user || !idSchema.safeParse(id).success) return { ok: false, error: "অনুমতি নেই" };
  await prisma.incompleteCheckout.deleteMany({ where: { id } });
  refresh();
  return { ok: true, message: "তালিকা থেকে সরানো হয়েছে" };
}

const followSchema = z.object({
  id: idSchema,
  status: z.enum(["NEW", "CALLED", "NO_ANSWER", "NOT_INTERESTED"]),
  note: z.string().trim().max(300).optional().default(""),
});

/** ফলো-আপ — কে কখন ফোন করলেন, কী বললেন */
export async function updateIncomplete(input: unknown): Promise<ActionResult> {
  const user = await staff();
  if (!user) return { ok: false, error: "অনুমতি নেই" };
  const p = followSchema.safeParse(input);
  if (!p.success) return { ok: false, error: "ভুল তথ্য" };
  const r = await prisma.incompleteCheckout.updateMany({
    where: { id: p.data.id, status: { not: "CONVERTED" } },
    data: {
      status: p.data.status,
      note: p.data.note || null,
      handledById: user.id,
      handledAt: new Date(),
    },
  });
  if (r.count === 0) return { ok: false, error: "এটা এর মধ্যে অর্ডার হয়ে গেছে বা সরানো হয়েছে" };
  refresh();
  return { ok: true, message: "সেভ হয়েছে" };
}
