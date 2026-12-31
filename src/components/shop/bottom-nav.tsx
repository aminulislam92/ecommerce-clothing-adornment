"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Heart, Home, LayoutGrid, ShoppingBag, User } from "lucide-react";
import { useWishlistCount } from "@/components/shop/wishlist-store";
import { toBnDigits } from "@/lib/format";
import { cn } from "@/lib/utils";

const items = [
  { href: "/", label: "হোম", icon: Home, match: (p: string) => p === "/" },
  {
    href: "/products",
    label: "সব পণ্য",
    icon: LayoutGrid,
    match: (p: string) => p.startsWith("/products") || p.startsWith("/category"),
  },
  {
    href: "/account/wishlist",
    label: "পছন্দ",
    icon: Heart,
    match: (p: string) => p.startsWith("/account/wishlist"),
  },
  {
    href: "/cart",
    label: "কার্ট",
    icon: ShoppingBag,
    match: (p: string) => p.startsWith("/cart") || p.startsWith("/checkout"),
  },
  {
    href: "/account",
    label: "অ্যাকাউন্ট",
    icon: User,
    match: (p: string) => p.startsWith("/account") && !p.startsWith("/account/wishlist"),
  },
];

// মোবাইলে নিচের নেভিগেশন — বুড়ো আঙুলের নাগালে
export function BottomNav({ cartCount = 0 }: { cartCount?: number }) {
  const pathname = usePathname();
  const wishCount = useWishlistCount();
  const badge = (href: string) =>
    href === "/cart" ? cartCount : href === "/account/wishlist" ? wishCount : 0;
  const named = (href: string, label: string, n: number) =>
    n > 0
      ? href === "/cart"
        ? `কার্ট, ${n}টি পণ্য`
        : `${label} — পছন্দের তালিকায় ${n}টি পণ্য`
      : undefined;
  return (
    <nav
      aria-label="প্রধান নেভিগেশন"
      className="bg-background/95 fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {items.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                aria-label={named(href, label, badge(href))}
                className={cn(
                  "flex flex-col items-center gap-0.5 py-2 text-[11px]",
                  active ? "text-brand" : "text-muted-foreground",
                )}
              >
                <span className="relative">
                  <Icon className="size-5" strokeWidth={active ? 2.4 : 1.8} />
                  {badge(href) > 0 ? (
                    <span className="bg-brand text-brand-ink absolute -top-1.5 -right-2.5 grid h-4 min-w-4 place-items-center rounded-full px-1 text-[10px] leading-none font-semibold">
                      {toBnDigits(badge(href))}
                    </span>
                  ) : null}
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
