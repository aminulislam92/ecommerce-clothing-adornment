// সহজ in-memory rate limiter — একটি Node প্রসেসে চলা cPanel অ্যাপের জন্য যথেষ্ট।
// সার্ভার রিস্টার্ট হলে গণনা শূন্য হয়ে যায়।
import { headers } from "next/headers";

/** অনুরোধকারীর IP — cPanel/Passenger-এর প্রক্সি x-forwarded-for দেয় */
export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

type Entry = { count: number; resetAt: number };
const store = new Map<string, Entry>();

export function rateLimit(key: string, limit = 5, windowMs = 15 * 60 * 1000) {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || entry.resetAt < now) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterMs: 0 };
  }
  if (entry.count >= limit) {
    return { ok: false, retryAfterMs: entry.resetAt - now };
  }
  entry.count += 1;
  return { ok: true, retryAfterMs: 0 };
}

export function resetRateLimit(key: string) {
  store.delete(key);
}

/** গণনা না বাড়িয়ে শুধু দেখা — যেমন ইউজার পেজে কতবার ভুল লগইন হয়েছে */
export function peekRateLimit(key: string) {
  const e = store.get(key);
  return e && e.resetAt >= Date.now() ? e.count : 0;
}
