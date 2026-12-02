"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, LayoutGrid, Search, User } from "lucide-react";
import { cn } from "@/lib/utils";

const items = [
  { href: "/", label: "হোম", icon: Home, match: (p: string) => p === "/" },
  {
    href: "/products",
    label: "সব পণ্য",
    icon: LayoutGrid,
    match: (p: string) => p.startsWith("/products") || p.startsWith("/category"),
  },
  { href: "/search", label: "খুঁজুন", icon: Search, match: (p: string) => p.startsWith("/search") },
  {
    href: "/account",
    label: "অ্যাকাউন্ট",
    icon: User,
    match: (p: string) => p.startsWith("/account"),
  },
];

// মোবাইলে নিচের নেভিগেশন — বুড়ো আঙুলের নাগালে
export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="প্রধান নেভিগেশন"
      className="bg-background/95 fixed inset-x-0 bottom-0 z-40 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-4">
        {items.map(({ href, label, icon: Icon, match }) => {
          const active = match(pathname);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex flex-col items-center gap-0.5 py-2 text-[11px]",
                  active ? "text-brand" : "text-muted-foreground",
                )}
              >
                <Icon className="size-5" strokeWidth={active ? 2.4 : 1.8} />
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
