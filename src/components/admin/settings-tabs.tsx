import Link from "next/link";
import { cn } from "@/lib/utils";

export function SettingsTabs({
  active,
}: {
  active: "shop" | "integrations" | "marketing" | "alerts" | "image";
}) {
  const tabs = [
    { key: "shop", href: "/admin/settings", label: "দোকান" },
    { key: "integrations", href: "/admin/settings/integrations", label: "পেমেন্ট, কুরিয়ার, SMS" },
    { key: "marketing", href: "/admin/settings/marketing", label: "মার্কেটিং" },
    { key: "alerts", href: "/admin/settings/alerts", label: "নোটিফিকেশন" },
    { key: "image", href: "/admin/settings/image-search", label: "ছবি দিয়ে খোঁজা" },
  ] as const;
  return (
    <nav aria-label="সেটিংসের অংশ" className="mb-4 flex flex-wrap gap-2">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={t.href}
          aria-current={active === t.key ? "page" : undefined}
          className={cn(
            "rounded-full border px-4 py-1.5 text-sm",
            active === t.key
              ? "bg-primary text-primary-foreground border-transparent"
              : "bg-background",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
