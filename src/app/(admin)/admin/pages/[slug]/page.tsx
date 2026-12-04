import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePermission } from "@/lib/dal";
import { getInfoPage, getSite } from "@/lib/catalog";
import { isPageSlug } from "@/lib/pages";
import { Skeleton } from "@/components/ui/skeleton";
import { PageEditor } from "@/components/admin/page-editor";
import { pageVars } from "@/components/shop/info-page-body";

export const metadata: Metadata = { title: "পেজ এডিট" };

export default function EditPagePage({ params }: PageProps<"/admin/pages/[slug]">) {
  return (
    <>
      <Link
        href="/admin/pages"
        className="text-muted-foreground mb-3 inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> সব পেজ
      </Link>
      <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
        <Editor params={params} />
      </Suspense>
    </>
  );
}

async function Editor({ params }: { params: PageProps<"/admin/pages/[slug]">["params"] }) {
  await requirePermission("settings:manage");
  const { slug } = await params;
  if (!isPageSlug(slug)) notFound();
  const [page, site] = await Promise.all([getInfoPage(slug), getSite()]);
  return (
    <PageEditor
      key={`${slug}-${page.customized}`}
      slug={slug}
      initial={{ title: page.title, body: page.body }}
      customized={page.customized}
      vars={pageVars(site)}
    />
  );
}
