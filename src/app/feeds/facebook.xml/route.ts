import { connection, type NextRequest } from "next/server";
import { requestOrigin } from "@/lib/request-origin";
import { getMarketing } from "@/lib/marketing";
import { buildFacebookFeed } from "@/lib/catalog-feed";

// Commerce Manager প্রতিদিন এই লিংক থেকে পণ্য নেয় — গুগল মার্চেন্ট সেন্টারেও একই ফরম্যাট চলে
export async function GET(req: NextRequest) {
  await connection();
  const m = await getMarketing();
  if (!m.feed.enabled) return new Response("Feed is turned off", { status: 404 });
  const origin = (process.env.NEXT_PUBLIC_SITE_URL || requestOrigin(req)).replace(/\/$/, "");
  const xml = await buildFacebookFeed(origin);
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=900",
    },
  });
}
