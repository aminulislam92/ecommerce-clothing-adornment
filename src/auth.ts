import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { loginSchema } from "@/validations/auth";
import { rateLimit, resetRateLimit } from "@/lib/rate-limit";

export const { handlers, auth, signIn, signOut, unstable_update } = NextAuth({
  // cPanel/প্রক্সির পেছনে চললে হোস্ট বিশ্বাস করতে হয়
  trustHost: true,
  // Credentials provider শুধু JWT সেশনের সাথে কাজ করে
  session: { strategy: "jwt", maxAge: 30 * 24 * 60 * 60 },
  pages: { signIn: "/login" },
  // Auth.js-এর ভেতরের ভুল সার্ভারের লগে (cPanel stderr.log) দেখা যায়
  logger: {
    error(error) {
      console.error("[auth]", error);
    },
  },
  providers: [
    Credentials({
      credentials: {
        identifier: { label: "ইমেইল বা মোবাইল" },
        password: { label: "পাসওয়ার্ড", type: "password" },
      },
      async authorize(raw) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;
        const { identifier, password } = parsed.data;
        const key = `login:${identifier.toLowerCase()}`;

        // ১৫ মিনিটে ৫ বার ভুল চেষ্টার পর লগইন আটকে যাবে
        if (!rateLimit(key).ok) return null;

        const user = await prisma.user.findFirst({
          where: identifier.includes("@")
            ? { email: identifier.toLowerCase() }
            : { phone: identifier },
        });
        if (!user?.passwordHash || user.isBlocked) return null;

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) return null;

        resetRateLimit(key);
        await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
        return {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          sk: user.sessionKey,
        };
      },
    }),
  ],
  callbacks: {
    jwt({ token, user, trigger, session }) {
      // লগইনের সময় একবার user আসে — তখন id ও role টোকেনে রাখা হয়
      if (user) {
        token.id = user.id!;
        token.role = user.role;
        token.phone = user.phone;
        token.sk = user.sk ?? null;
      }
      // নিজের পাসওয়ার্ড/নম্বর বদলের পর এই ডিভাইস লগইন থাকে — নতুন কী সার্ভার থেকেই আসে
      // (কী এলোমেলো লেখা, তাই পুরনো টোকেন দিয়ে কেউ অনুমান করে বসাতে পারবে না)
      if (trigger === "update" && session && typeof session === "object") {
        const s = ((session as { user?: unknown }).user ?? session) as {
          sk?: unknown;
          phone?: unknown;
        };
        if (typeof s.sk === "string") token.sk = s.sk;
        if (typeof s.phone === "string") token.phone = s.phone;
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id;
      session.user.sk = token.sk ?? null;
      session.user.role = token.role;
      session.user.phone = token.phone;
      return session;
    },
  },
});
