import Link from "next/link";
import { Suspense } from "react";
import { requireStaff } from "@/lib/dal";
import { can, type Permission } from "@/lib/permissions";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { LogoutButton } from "@/components/auth/logout-button";

const nav: { href: string; label: string; permission: Permission }[] = [
  { href: "/admin", label: "ড্যাশবোর্ড", permission: "dashboard:view" },
  { href: "/admin/products", label: "পণ্য", permission: "products:view" },
  { href: "/admin/categories", label: "ক্যাটাগরি", permission: "products:edit" },
  { href: "/admin/brands", label: "ব্র্যান্ড", permission: "products:edit" },
  { href: "/admin/orders", label: "অর্ডার", permission: "orders:view" },
  { href: "/admin/customers", label: "কাস্টমার", permission: "customers:view" },
  { href: "/admin/coupons", label: "কুপন", permission: "coupons:manage" },
  { href: "/admin/settings", label: "সেটিংস", permission: "settings:manage" },
];

const roleLabel = { STAFF: "স্টাফ", MANAGER: "ম্যানেজার", ADMIN: "অ্যাডমিন", CUSTOMER: "কাস্টমার" } as const;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

// সার্ভারে দ্বিতীয়বার যাচাই — proxy.ts বাইপাস হলেও স্টাফ ছাড়া কেউ ঢুকতে পারবে না
async function AdminShell({ children }: { children: React.ReactNode }) {
  const user = await requireStaff();
  const items = nav.filter((item) => can(user.role, item.permission));

  return (
    <div className="flex min-h-screen">
      <aside className="w-60 shrink-0 border-r bg-muted/40 p-4">
        <Link href="/admin" className="mb-6 block text-lg font-bold">
          Admin
        </Link>
        <nav className="flex flex-col gap-1">
          {items.map((item) => (
            <Link key={item.href} href={item.href} className="rounded-md px-3 py-2 text-sm hover:bg-muted">
              {item.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="flex flex-1 flex-col">
        <header className="flex h-14 items-center justify-end gap-3 border-b px-6">
          <span className="text-sm">{user.name}</span>
          <Badge variant="secondary">{roleLabel[user.role]}</Badge>
          <LogoutButton />
        </header>
        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}

function AdminSkeleton() {
  return (
    <div className="flex min-h-screen">
      <Skeleton className="w-60 rounded-none" />
      <div className="flex-1 p-6">
        <Skeleton className="h-8 w-48" />
      </div>
    </div>
  );
}
