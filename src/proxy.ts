import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isStaff } from "@/lib/permissions";

// প্রথম ধাপের সুরক্ষা: পেজ রেন্ডারের আগেই অননুমোদিত ইউজারকে সরিয়ে দেয়।
// আসল নিরাপত্তা যাচাই src/lib/dal.ts-এ — প্রতিটি পেজ ও Server Action সেখানে আবার চেক করে।
export default auth((req) => {
  const { pathname, search } = req.nextUrl;
  const user = req.auth?.user;

  const loginUrl = () => {
    const url = new URL("/login", req.nextUrl);
    url.searchParams.set("callbackUrl", pathname + search);
    return url;
  };

  // অ্যাডমিন প্যানেল: শুধু স্টাফ রোল
  if (pathname.startsWith("/admin")) {
    if (!user) return NextResponse.redirect(loginUrl());
    if (!isStaff(user.role)) return NextResponse.redirect(new URL("/", req.nextUrl));
  }

  // কাস্টমার অ্যাকাউন্ট: লগইন লাগবে
  if (pathname.startsWith("/account") && !user) {
    return NextResponse.redirect(loginUrl());
  }

  // লগইন করা ইউজার আবার লগইন/রেজিস্টার পেজে গেলে
  if ((pathname === "/login" || pathname === "/register") && user) {
    return NextResponse.redirect(new URL(isStaff(user.role) ? "/admin" : "/account", req.nextUrl));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/admin/:path*", "/account/:path*", "/login", "/register"],
};
