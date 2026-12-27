import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { decode } from "next-auth/jwt";
import { auth } from "@/auth";
import { prisma } from "@/lib/prisma";
import { can, isStaff, type Permission } from "@/lib/permissions";

// Data Access Layer — সার্ভারে ইউজার যাচাইয়ের একমাত্র জায়গা।
// proxy.ts শুধু প্রথম ধাপের ফিল্টার; প্রতিটি পেজ ও Server Action এখানকার ফাংশন দিয়ে আবার যাচাই করবে।

/** লগইন করা থাকলে ইউজার, না থাকলে null */
export async function getCurrentUser() {
  const session = await auth();
  if (!session?.user?.id) return null;

  // টোকেন থাকলেও ডাটাবেস থেকে আবার দেখা হয় — ব্লক বা রোল বদলালে সাথে সাথে কার্যকর হবে
  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      isBlocked: true,
      sessionKey: true,
    },
  });
  if (!user || user.isBlocked) return null;
  // পাসওয়ার্ড/নম্বর বদল বা "সব ডিভাইস থেকে লগআউট"-এর পর পুরনো লগইন আর চলে না
  if (
    (user.sessionKey ?? null) !== (session.user.sk ?? null) &&
    (user.sessionKey ?? null) !== (await freshSessionKey())
  )
    return null;
  const { sessionKey: _sk, ...rest } = user;
  void _sk;
  return rest;
}

/** লগইন বাধ্যতামূলক */
export async function requireUser(callbackUrl = "/account") {
  const user = await getCurrentUser();
  if (!user) {
    // কুকি আছে কিন্তু অ্যাকাউন্ট বন্ধ/মোছা — expired=1 দিলে proxy পুরনো কুকি মুছে দেয়, নইলে লুপ হতো
    const stale = !!(await auth())?.user;
    redirect(`/login?${stale ? "expired=1&" : ""}callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }
  return user;
}

/** অ্যাডমিন প্যানেলের জন্য: STAFF, MANAGER বা ADMIN */
export async function requireStaff(callbackUrl = "/admin") {
  const user = await requireUser(callbackUrl);
  if (!isStaff(user.role)) redirect("/");
  return user;
}

/** নির্দিষ্ট permission ছাড়া ঢোকা যাবে না */
export async function requirePermission(permission: Permission) {
  const user = await requireStaff();
  if (!can(user.role, permission)) redirect("/admin/no-access");
  return user;
}

/**
 * এইমাত্র নিজের পাসওয়ার্ড/নম্বর বদলালে নতুন কুকি সেট হয়, কিন্তু একই রিকোয়েস্টের রি-রেন্ডারে
 * auth() পুরনো কুকি পড়ে। তখন cookies() থেকে নতুন টোকেনটা দেখে নেওয়া — নইলে নিজেই লগআউট হয়ে যেত।
 */
async function freshSessionKey() {
  const jar = await cookies();
  for (const name of ["__Secure-authjs.session-token", "authjs.session-token"]) {
    const value = jar.get(name)?.value;
    if (!value) continue;
    try {
      const t = await decode({ token: value, secret: process.env.AUTH_SECRET!, salt: name });
      return (t?.sk as string | null | undefined) ?? null;
    } catch {
      return undefined;
    }
  }
  return undefined;
}
