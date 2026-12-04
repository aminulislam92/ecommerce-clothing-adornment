import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ExternalLink, Pencil } from "lucide-react";
import { requirePermission } from "@/lib/dal";
import { getInfoPage } from "@/lib/catalog";
import { PAGE_SLUGS } from "@/lib/pages";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/admin/page-header";

export const metadata: Metadata = { title: "পেজ ও নীতি" };

export default function PagesPage() {
  return (
    <>
      <PageHeader
        title="পেজ ও নীতি"
        description="ডেলিভারি, রিটার্ন আর গোপনীয়তা নীতি — ফুটারে লিংক থাকে। শুরুর লেখা দেওয়া আছে, দরকারমতো বদলান।"
      />
      <Suspense fallback={<Skeleton className="h-80 w-full" />}>
        <List />
      </Suspense>
    </>
  );
}

async function List() {
  await requirePermission("settings:manage");
  const pages = await Promise.all(
    PAGE_SLUGS.map(async (slug) => ({ slug, ...(await getInfoPage(slug)) })),
  );
  return (
    <ul className="grid gap-2">
      {pages.map((p) => (
        <li key={p.slug} className="bg-background flex items-center gap-3 rounded-xl border p-3">
          <div className="min-w-0 flex-1">
            <p className="font-medium">{p.title}</p>
            <p className="text-muted-foreground text-xs">
              /page/{p.slug} · {p.customized ? "নিজের লেখা" : "ডিফল্ট লেখা"}
            </p>
          </div>
          <Link
            href={`/page/${p.slug}`}
            target="_blank"
            aria-label={`${p.title} দোকানে দেখুন`}
            className="grid size-9 place-items-center rounded-lg border"
          >
            <ExternalLink className="size-4" />
          </Link>
          <Link
            href={`/admin/pages/${p.slug}`}
            className="bg-primary text-primary-foreground inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium"
          >
            <Pencil className="size-4" /> এডিট
          </Link>
        </li>
      ))}
    </ul>
  );
}
