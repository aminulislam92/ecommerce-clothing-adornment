import { cookies, headers } from "next/headers";
import type { Tracking } from "@/lib/server-events";

// কাস্টমার কোন বিজ্ঞাপন/লিংক থেকে এসেছেন — ব্রাউজার "mk_src" কুকিতে রাখে (tracking.tsx),
// সাথে পিক্সেলগুলোর নিজস্ব কুকি (_fbp, _fbc, _ttp, _ga)। অর্ডারের সময় এখান থেকে পড়ে সেভ হয়।

export const SRC_COOKIE = "mk_src";

export type Attribution = {
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  tracking: Tracking;
};

const clip = (v: unknown, n = 120) =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null;

export async function readAttribution(): Promise<Attribution> {
  const [jar, h] = await Promise.all([cookies(), headers()]);
  let src: Record<string, unknown> = {};
  try {
    src = JSON.parse(decodeURIComponent(jar.get(SRC_COOKIE)?.value ?? "{}")) as Record<
      string,
      unknown
    >;
  } catch {
    src = {};
  }
  const fbclid = clip(src.fbclid, 500);
  // পিক্সেল না থাকলেও Meta-র নিয়মে fbc বানানো যায়: fb.1.<সময়>.<fbclid>
  const fbc =
    clip(jar.get("_fbc")?.value, 600) ??
    (fbclid ? `fb.1.${Number(src.ts) || Date.now()}.${fbclid}` : null);
  // _ga = GA1.1.<client_id দুই অংশ>
  const ga = jar.get("_ga")?.value?.split(".");
  const ip = h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || null;
  return {
    utmSource: clip(src.s, 80),
    utmMedium: clip(src.m, 80),
    utmCampaign: clip(src.c, 120),
    tracking: {
      fbp: clip(jar.get("_fbp")?.value, 200),
      fbc,
      ttp: clip(jar.get("_ttp")?.value, 200),
      ttclid: clip(src.ttclid, 500),
      gclid: clip(src.gclid, 500),
      gaCid: ga && ga.length >= 4 ? `${ga[2]}.${ga[3]}` : null,
      ip,
      ua: clip(h.get("user-agent"), 400),
      utmContent: clip(src.ct, 120),
      utmTerm: clip(src.t, 120),
      landing: clip(src.l, 300),
    },
  };
}
