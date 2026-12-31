"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  ClipboardList,
  Factory,
  Wallet,
  Warehouse,
  CircleUserRound,
  Boxes,
  ExternalLink,
  FileText,
  FolderTree,
  LayoutDashboard,
  Menu,
  Settings,
  ShoppingBag,
  SlidersHorizontal,
  Tag,
  Tags,
  Undo2,
  Truck,
  Megaphone,
  UserCog,
  Users,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";

const ICONS = {
  "/admin": LayoutDashboard,
  "/admin/orders": ShoppingBag,
  "/admin/returns": Undo2,
  "/admin/couriers": Truck,
  "/admin/notifications": Megaphone,
  "/admin/products": Boxes,
  "/admin/categories": FolderTree,
  "/admin/attributes": SlidersHorizontal,
  "/admin/brands": Tags,
  "/admin/stock": Warehouse,
  "/admin/purchases": ClipboardList,
  "/admin/suppliers": Factory,
  "/admin/expenses": Wallet,
  "/admin/customers": Users,
  "/admin/coupons": Tag,
  "/admin/offers": Zap,
  "/admin/reports": BarChart3,
  "/admin/users": UserCog,
  "/admin/profile": CircleUserRound,
  "/admin/pages": FileText,
  "/admin/settings": Settings,
} as const;

export type NavItem = { href: string; label: string };

function isActive(pathname: string, href: string) {
  return href === "/admin"
    ? pathname === "/admin"
    : pathname === href || pathname.startsWith(href + "/");
}

function NavLinks({ items, onNavigate }: { items: NavItem[]; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {items.map((item) => {
        const Icon = ICONS[item.href as keyof typeof ICONS] ?? LayoutDashboard;
        const active = isActive(pathname, item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm",
              active ? "bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            <Icon className="size-4" />
            {item.label}
          </Link>
        );
      })}
      <Link
        href="/"
        target="_blank"
        className="text-muted-foreground hover:bg-muted mt-4 flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm"
      >
        <ExternalLink className="size-4" />
        স্টোর দেখুন
      </Link>
    </nav>
  );
}

/** ডেস্কটপ: বাঁ পাশের সাইডবার */
export function AdminSidebar({ items, shopName }: { items: NavItem[]; shopName: string }) {
  return (
    <aside className="bg-muted/40 sticky top-0 hidden h-screen w-60 shrink-0 overflow-y-auto border-r p-4 md:block">
      <Link href="/admin" className="mb-6 block truncate text-lg font-bold">
        {shopName}
      </Link>
      <NavLinks items={items} />
    </aside>
  );
}

/** মোবাইল: মেনু বাটন + বাঁ দিক থেকে খোলা মেনু (মালিক বেশিরভাগ সময় ফোন থেকে চালান) */
export function AdminMobileMenu({ items, shopName }: { items: NavItem[]; shopName: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-label="মেনু খুলুন"
        onClick={() => setOpen(true)}
        className="hover:bg-muted grid size-10 place-items-center rounded-lg md:hidden"
      >
        <Menu className="size-5" />
      </button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="left" className="w-72">
          <SheetHeader>
            <SheetTitle>{shopName}</SheetTitle>
          </SheetHeader>
          <div className="px-3">
            <NavLinks items={items} onNavigate={() => setOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>
    </>
  );
}
