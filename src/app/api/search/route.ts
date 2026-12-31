import { NextResponse } from "next/server";
import { getSearchSuggestions } from "@/lib/catalog";
import { rateLimit } from "@/lib/rate-limit";

// সার্চ বক্সের সাজেশন: GET /api/search?q=পাঞ্জাবি
export async function GET(request: Request) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!rateLimit(`search:${ip}`, 120, 5 * 60 * 1000).ok)
    return NextResponse.json([], { status: 429 });
  const q = (new URL(request.url).searchParams.get("q") ?? "").slice(0, 100);
  const items = await getSearchSuggestions(q);
  return NextResponse.json(
    items.map(({ slug, name, nameBn, price, image }) => ({
      slug,
      name: nameBn || name,
      price,
      image,
    })),
    { headers: { "Cache-Control": "public, max-age=60" } },
  );
}
