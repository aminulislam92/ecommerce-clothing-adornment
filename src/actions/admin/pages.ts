"use server";

import { refresh, updateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { isPageSlug } from "@/lib/pages";
import { validationError, type ActionResult } from "@/lib/action-result";

const schema = z.object({
  title: z.string().trim().min(2, "শিরোনাম লিখুন").max(80),
  body: z.string().trim().min(10, "লেখা খুব ছোট").max(20000),
});

export async function savePage(
  slug: string,
  input: { title: string; body: string },
): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "settings:manage") || !isPageSlug(slug))
    return { ok: false, error: "অনুমতি নেই" };
  const parsed = schema.safeParse(input);
  if (!parsed.success) return validationError(parsed.error);
  const key = `page:${slug}`;
  await prisma.setting.upsert({
    where: { key },
    update: { value: parsed.data },
    create: { key, value: parsed.data },
  });
  updateTag("settings");
  refresh();
  return { ok: true, message: "পেজ সেভ হয়েছে" };
}

/** মালিকের লেখা মুছে আবার ডিফল্ট লেখায় */
export async function resetPage(slug: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user || !can(user.role, "settings:manage") || !isPageSlug(slug))
    return { ok: false, error: "অনুমতি নেই" };
  await prisma.setting.deleteMany({ where: { key: `page:${slug}` } });
  updateTag("settings");
  refresh();
  return { ok: true, message: "ডিফল্ট লেখায় ফেরানো হয়েছে" };
}
