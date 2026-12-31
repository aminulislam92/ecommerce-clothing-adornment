import { DemoBanner } from "@/components/demo-banner";
import Link from "next/link";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { requireStaff } from "@/lib/dal";
import { can, type Permission } from "@/lib/permissions";
import { getSite } from "@/lib/catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { LogoutButton } from "@/components/auth/logout-button";
import { AdminMobileMenu, AdminSidebar } from "@/components/admin/admin-nav";
import { AlertBell } from "@/components/admin/alert-bell";
import { unreadAlertCount } from "@/lib/alerts";

// ক্রম: এক-মালিকানা দোকানে সবচেয়ে বেশি লাগে অর্ডার ও পণ্য
const nav: { href: string; label: string; permission: Permission }[] = [
  { href: "/admin", label: "ড্যাশবোর্ড", permission: "dashboard:view" },
  { href: "/admin/orders", label: "অর্ডার", permission: "orders:view" },
  { href: "/admin/returns", label: "রিটার্ন", permission: "orders:view" },
  { href: "/admin/couriers", label: "কুরিয়ার", permission: "couriers:manage" },
  { href: "/admin/notifications", label: "কাস্টমার নোটিফিকেশন", permission: "notifications:send" },
  { href: "/admin/products", label: "পণ্য", permission: "products:view" },
  { href: "/admin/categories", label: "ক্যাটাগরি", permission: "products:edit" },
  { href: "/admin/attributes", label: "অ্যাট্রিবিউট", permission: "products:edit" },
  { href: "/admin/brands", label: "ব্র্যান্ড", permission: "products:edit" },
  { href: "/admin/stock", label: "স্টক", permission: "inventory:manage" },
  { href: "/admin/purchases", label: "ক্রয়", permission: "purchases:manage" },
  { href: "/admin/suppliers", label: "সাপ্লায়ার", permission: "purchases:manage" },
  { href: "/admin/expenses", label: "খরচ", permission: "expenses:manage" },
  { href: "/admin/customers", label: "কাস্টমার", permission: "customers:view" },
  { href: "/admin/coupons", label: "কুপন", permission: "coupons:manage" },
  { href: "/admin/offers", label: "অফার ও ফ্ল্যাশ সেল", permission: "coupons:manage" },
  { href: "/admin/reports", label: "রিপোর্ট", permission: "reports:view" },
  { href: "/admin/pages", label: "পেজ ও নীতি", permission: "settings:manage" },
  { href: "/admin/users", label: "ইউজার", permission: "users:view" },
  { href: "/admin/settings", label: "সেটিংস", permission: "settings:manage" },
  { href: "/admin/profile", label: "আমার প্রোফাইল", permission: "dashboard:view" },
];

const roleLabel = {
  STAFF: "স্টাফ",
  MANAGER: "ম্যানেজার",
  ADMIN: "অ্যাডমিন",
  CUSTOMER: "কাস্টমার",
} as const;

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <Suspense fallback={<AdminSkeleton />}>
      <AdminShell>{children}</AdminShell>
    </Suspense>
  );
}

// সার্ভারে দ্বিতীয়বার যাচাই — proxy.ts বাইপাস হলেও স্টাফ ছাড়া কেউ ঢুকতে পারবে না
async function AdminShell({ children }: { children: React.ReactNode }) {
  // ক্রম জরুরি: আগে requireStaff (কুকি পড়ে, তাই রিকোয়েস্ট-টাইম), তারপর DB — একসাথে চালালে বিল্ডের সময় DB-তে যেত
  const user = await requireStaff();
  const [site, unread] = await Promise.all([getSite(), unreadAlertCount(user)]);
  const items = nav
    .filter((item) => can(user.role, item.permission))
    .map(({ href, label }) => ({ href, label }));

  return (
    <div className="flex min-h-screen">
      <AdminSidebar items={items} shopName={site.name} />
      <div className="flex min-w-0 flex-1 flex-col">
        <DemoBanner admin />
        <header className="bg-background/95 sticky top-0 z-30 flex h-14 items-center gap-2 border-b px-3 backdrop-blur md:px-6">
          <AdminMobileMenu items={items} shopName={site.name} />
          <span className="truncate font-semibold md:hidden">{site.name}</span>
          <div className="ml-auto flex items-center gap-2">
            <AlertBell initialCount={unread} />
            {can(user.role, "orders:update") ? (
              <Button
                size="sm"
                variant="outline"
                nativeButton={false}
                render={<Link href="/admin/orders/new" />}
              >
                <Plus /> <span className="hidden sm:inline">নতুন অর্ডার</span>
                <span className="sm:hidden">অর্ডার</span>
              </Button>
            ) : null}
            {can(user.role, "products:edit") ? (
              <Button size="sm" nativeButton={false} render={<Link href="/admin/products/new" />}>
                <Plus /> <span className="hidden sm:inline">নতুন পণ্য</span>
              </Button>
            ) : null}
            <Link
              href="/admin/profile"
              className="hover:text-foreground text-muted-foreground hidden text-sm hover:underline sm:inline"
            >
              {user.name ?? "আমার প্রোফাইল"}
            </Link>
            {/* এক-মালিকানা দোকানে সবাই অ্যাডমিন — রোল ব্যাজ শুধু স্টাফ/ম্যানেজারের জন্য */}
            {user.role !== "ADMIN" ? (
              <Badge variant="secondary">{roleLabel[user.role]}</Badge>
            ) : null}
            <LogoutButton />
          </div>
        </header>
        <main className="min-w-0 flex-1 p-4 md:p-6">{children}</main>
      </div>
    </div>
  );
}

function AdminSkeleton() {
  return (
    <div className="flex min-h-screen">
      <Skeleton className="hidden w-60 rounded-none md:block" />
      <div className="flex-1 p-6">
        <Skeleton className="h-8 w-48" />
      </div>
    </div>
  );
}
