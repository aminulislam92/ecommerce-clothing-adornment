import { NextResponse } from "next/server";
import { getSearchSuggestions } from "@/lib/catalog";

// সার্চ বক্সের সাজেশন: GET /api/search?q=পাঞ্জাবি
export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q") ?? "";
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
