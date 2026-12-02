// সহজ in-memory rate limiter — একটি Node প্রসেসে চলা cPanel অ্যাপের জন্য যথেষ্ট।
// সার্ভার রিস্টার্ট হলে গণনা শূন্য হয়ে যায়।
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
