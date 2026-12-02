// callbackUrl শুধু নিজের সাইটের ভেতরের পাথ হতে পারবে (open redirect ঠেকাতে)
export function safeCallbackUrl(url: unknown, fallback = "/account"): string {
  if (typeof url !== "string") return fallback;
  if (!url.startsWith("/") || url.startsWith("//") || url.startsWith("/\\")) return fallback;
  return url;
}
