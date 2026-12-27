import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { saveImage } from "@/lib/uploads";

// POST multipart/form-data, ফিল্ড "file" → { url }
export async function POST(request: Request) {
  const user = await getCurrentUser();
  // পণ্যের ছবি, আর খরচের রসিদ
  if (!user || !(can(user.role, "products:edit") || can(user.role, "expenses:manage"))) {
    return NextResponse.json({ error: "অনুমতি নেই" }, { status: 403 });
  }

  const form = await request.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "ফাইল পাওয়া যায়নি" }, { status: 400 });
  }

  const result = await saveImage(file);
  if ("error" in result) return NextResponse.json(result, { status: 400 });
  return NextResponse.json(result, { status: 201 });
}
