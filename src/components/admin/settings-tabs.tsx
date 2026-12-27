import Link from "next/link";
import { cn } from "@/lib/utils";

export function SettingsTabs({ active }: { active: "shop" | "integrations" }) {
  const tabs = [
    { key: "shop", href: "/admin/settings", label: "দোকান" },
    { key: "integrations", href: "/admin/settings/integrations", label: "পেমেন্ট, কুরিয়ার, SMS" },
  ] as const;
  return (
    <nav aria-label="সেটিংসের অংশ" className="mb-4 flex gap-2">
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
