import { headers } from "next/headers";

// সার্চ ইঞ্জিনের জন্য — পুরো ঠিকানা (https://দোকান.com) লাগে।
// NEXT_PUBLIC_SITE_URL দেওয়া থাকলে সেটা, না থাকলে অনুরোধের Host হেডার থেকে
// (cPanel/Passenger-এর পেছনে ভেতরের ঠিকানা নয়, আসল ডোমেইন)।
export async function siteOrigin() {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env) return env.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
  const proto = h.get("x-forwarded-proto")?.split(",")[0] ?? "https";
  return `${proto}://${host}`;
}

/** "/uploads/x.jpg" → "https://দোকান.com/uploads/x.jpg"; আগে থেকেই পুরো হলে যেমন আছে */
export function absUrl(origin: string, url: string) {
  return /^https?:\/\//.test(url) ? url : `${origin}${url.startsWith("/") ? "" : "/"}${url}`;
}

/** লেখা থেকে HTML/বাড়তি ফাঁকা সরিয়ে description-এর মাপে (১৬০ অক্ষর) */
export function plainText(s: string | null | undefined, max = 160) {
  const t = (s ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/[#*_>`]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

/** JSON-LD স্ক্রিপ্টে নিরাপদে বসানোর জন্য (</script> ভাঙতে না পারে) */
export function jsonLd(data: unknown) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function breadcrumbLd(origin: string, items: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: absUrl(origin, it.path),
    })),
  };
}

/** ডেমো সাইট সার্চে আসবে না */
export { isDemo } from "@/lib/demo";

type Params = Record<string, string | string[] | undefined>;

/**
 * পণ্য তালিকার canonical: শুধু পাতা নম্বর থাকলে সেটাসহ; ফিল্টার/সাজানো থাকলে
 * মূল পাতাটাই canonical আর ফিল্টার করা রূপটা সার্চে নয় (লিংকগুলো অনুসরণ চলবে) —
 * না হলে একই পণ্যের শত শত রূপ গুগলে যায়।
 */
export function listingSeo(base: string, sp: Params) {
  const keys = Object.keys(sp).filter((k) => sp[k] !== undefined && sp[k] !== "");
  const page = Number(Array.isArray(sp.page) ? sp.page[0] : sp.page);
  const onlyPage = keys.every((k) => k === "page");
  if (onlyPage)
    return { alternates: { canonical: page > 1 ? `${base}?page=${page}` : base } } as const;
  return {
    alternates: { canonical: base },
    robots: { index: false, follow: true },
  } as const;
}
