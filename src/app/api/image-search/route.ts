import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rate-limit";
import { cardSelect, toCard } from "@/lib/catalog";
import { detectImageType } from "@/lib/uploads";
import { embedImage, imageSearchEnabled, rankProducts, validVectors } from "@/lib/image-search";

// ছবি দিয়ে খোঁজা: POST /api/image-search
// - multipart `image` (ব্রাউজারে ছোট করা, ≤ ৫০০ KB) → সার্ভারে ছাপ বানিয়ে খোঁজা
// - সার্ভারে মডেল না চললে { fallback: true } — তখন ব্রাউজার নিজে ছাপ বানিয়ে JSON `{ vecs }` পাঠায়
// ছবি কোথাও রাখা হয় না, শুধু মেমরিতে।
const MAX_BYTES = 500 * 1024;

export async function POST(request: Request) {
  if (!(await imageSearchEnabled()))
    return NextResponse.json({ error: "ছবি দিয়ে খোঁজা বন্ধ আছে" }, { status: 404 });
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`imgsearch:${ip}`, 30, 10 * 60 * 1000).ok)
    return NextResponse.json(
      { error: "অনেকবার খোঁজা হয়েছে — কয়েক মিনিট পরে আবার চেষ্টা করুন" },
      { status: 429 },
    );

  let query: number[][] | null = null;
  const type = request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    const body = (await request.json().catch(() => null)) as { vecs?: unknown } | null;
    query = validVectors(body?.vecs);
    if (!query) return NextResponse.json({ error: "ভুল অনুরোধ" }, { status: 400 });
  } else {
    const form = await request.formData().catch(() => null);
    const file = form?.get("image");
    if (!(file instanceof File) || file.size === 0)
      return NextResponse.json({ error: "ছবি দিন" }, { status: 400 });
    if (file.size > MAX_BYTES) return NextResponse.json({ error: "ছবি অনেক বড়" }, { status: 413 });
    const buf = Buffer.from(await file.arrayBuffer());
    if (!detectImageType(buf))
      return NextResponse.json({ error: "শুধু JPG, PNG বা WebP ছবি" }, { status: 400 });
    try {
      query = await embedImage(buf, true);
    } catch {
      return NextResponse.json({ error: "ছবিটা পড়া গেল না" }, { status: 400 });
    }
    if (!query) return NextResponse.json({ fallback: true });
  }

  const { hits, best, indexed } = await rankProducts(query);
  if (!indexed) return NextResponse.json({ products: [], best: 0, notReady: true });
  const rows = hits.length
    ? await prisma.product.findMany({
        where: { id: { in: hits.map((h) => h.id) }, isActive: true },
        select: cardSelect,
      })
    : [];
  const byId = new Map(rows.map((r) => [r.id, toCard(r)]));
  // মিলের ক্রমে, তবে স্টক শেষগুলো শেষে
  const products = hits
    .map((h) => byId.get(h.id))
    .filter((p) => !!p)
    .sort((a, b) => Number(b.inStock) - Number(a.inStock));
  return NextResponse.json(
    { products, best: Math.round(best * 100) / 100 },
    { headers: { "Cache-Control": "no-store" } },
  );
}
