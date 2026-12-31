import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getInfoPage, getSite } from "@/lib/catalog";
import { isPageSlug } from "@/lib/pages";
import { Skeleton } from "@/components/ui/skeleton";
import { InfoPageBody, pageVars } from "@/components/shop/info-page-body";

export async function generateMetadata({ params }: PageProps<"/page/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  if (!isPageSlug(slug)) return {};
  await connection();
  const page = await getInfoPage(slug);
  return { title: page.title, alternates: { canonical: `/page/${slug}` } };
}

export default function InfoPage({ params }: PageProps<"/page/[slug]">) {
  return (
    <article className="mx-auto max-w-2xl px-4 py-8">
      <Suspense fallback={<Skeleton className="h-96 w-full" />}>
        <Content params={params} />
      </Suspense>
    </article>
  );
}

async function Content({ params }: { params: PageProps<"/page/[slug]">["params"] }) {
  const { slug } = await params;
  if (!isPageSlug(slug)) notFound();
  await connection();
  const [page, site] = await Promise.all([getInfoPage(slug), getSite()]);
  return (
    <>
      <h1 className="font-display text-3xl font-bold">{page.title}</h1>
      <div className="mt-5">
        <InfoPageBody body={page.body} vars={pageVars(site)} />
      </div>
    </>
  );
}
