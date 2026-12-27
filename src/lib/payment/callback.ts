import { NextResponse } from "next/server";
import { siteOrigin } from "@/lib/payment/online";

// SSLCommerz কলব্যাক form-urlencoded POST পাঠায়
export async function readForm(req: Request): Promise<Record<string, string>> {
  try {
    const fd = await req.formData();
    return Object.fromEntries([...fd.entries()].map(([k, v]) => [k, String(v)]));
  } catch {
    return {};
  }
}

/** ব্রাউজারের POST থেকে GET পেজে — 303 */
export async function seeOther(path: string) {
  return NextResponse.redirect(`${await siteOrigin()}${path}`, 303);
}
