// রিভার্স প্রক্সির (cPanel/Passenger) পেছনে req.nextUrl.origin ভেতরের ঠিকানা দেয় — তাই Host হেডার থেকে
export function requestOrigin(req: Request) {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const h = req.headers;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const proto = h.get("x-forwarded-proto")?.split(",")[0] ?? "https";
  return host ? `${proto}://${host}` : new URL(req.url).origin;
}
