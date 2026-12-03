import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Pencil, Plus } from "lucide-react";
import type { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { can } from "@/lib/permissions";
import { formatBDT } from "@/lib/format";
import { getPage, getParam, paginate, PAGE_SIZE } from "@/lib/admin-query";
import { getCatalogOptions } from "@/lib/catalog-options";
import { deleteProduct } from "@/actions/admin/products";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/admin/page-header";
import { SearchForm } from "@/components/admin/search-form";
import { NativeSelect } from "@/components/admin/native-select";
import { Pager } from "@/components/admin/pager";
import { ConfirmDelete } from "@/components/admin/confirm-delete";
import { ProductFlagSwitch } from "@/components/admin/product-flag-switch";

export const metadata: Metadata = { title: "পণ্য" };

const LOW_STOCK = 5;

export default function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  return (
    <Suspense fallback={<Skeleton className="h-[600px] w-full" />}>
      <Products searchParams={searchParams} />
    </Suspense>
  );
}

async function Products({ searchParams }: { searchParams: PageProps<"/admin/products">["searchParams"] }) {
  const user = await requirePermission("products:view");
  const canEdit = can(user.role, "products:edit");
  const sp = await searchParams;
  const q = getParam(sp, "q");
  const category = getParam(sp, "category");
  const status = getParam(sp, "status");
  const page = getPage(sp);

  const where: Prisma.ProductWhereInput = {
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { nameBn: { contains: q } },
            { slug: { contains: q.toLowerCase() } },
            { variants: { some: { sku: { contains: q.toUpperCase() } } } },
          ],
        }
      : {}),
    ...(category ? { categoryId: category } : {}),
    ...(status === "active" ? { isActive: true } : {}),
    ...(status === "inactive" ? { isActive: false } : {}),
    ...(status === "featured" ? { isFeatured: true } : {}),
    ...(status === "low" ? { variants: { some: { stock: { lte: LOW_STOCK } } } } : {}),
  };

  const [total, products, options] = await Promise.all([
    prisma.product.count({ where }),
    prisma.product.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      ...paginate(page),
      include: {
        category: { select: { name: true } },
        images: { orderBy: { position: "asc" }, take: 1, select: { url: true } },
        variants: { select: { stock: true } },
      },
    }),
    getCatalogOptions(),
  ]);

  return (
    <>
      <PageHeader
        title="পণ্য"
        description="সব পণ্য, দাম ও স্টক"
        actions={
          canEdit ? (
            <Button nativeButton={false} render={<Link href="/admin/products/new" />}>
              <Plus /> নতুন পণ্য
            </Button>
          ) : null
        }
      />

      <SearchForm placeholder="নাম বা SKU..." defaultValue={q}>
        <NativeSelect name="category" defaultValue={category} className="w-44" aria-label="ক্যাটাগরি">
          <option value="">সব ক্যাটাগরি</option>
          {options.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect name="status" defaultValue={status} className="w-40" aria-label="অবস্থা">
          <option value="">সব অবস্থা</option>
          <option value="active">চালু</option>
          <option value="inactive">লুকানো</option>
          <option value="featured">ফিচার্ড</option>
          <option value="low">কম স্টক (≤{LOW_STOCK})</option>
        </NativeSelect>
      </SearchForm>

      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">ছবি</TableHead>
              <TableHead>নাম</TableHead>
              <TableHead className="hidden md:table-cell">ক্যাটাগরি</TableHead>
              <TableHead className="text-right">দাম</TableHead>
              <TableHead className="text-right">স্টক</TableHead>
              <TableHead>চালু</TableHead>
              <TableHead className="hidden md:table-cell">ফিচার্ড</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.length === 0 ? (
              <TableRow>
                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                  {q || category || status ? "কোনো পণ্য মেলেনি" : "এখনো কোনো পণ্য নেই"}
                </TableCell>
              </TableRow>
            ) : (
              products.map((p) => {
                const stock = p.variants.reduce((s, v) => s + v.stock, 0);
                const low = p.variants.some((v) => v.stock <= LOW_STOCK);
                return (
                  <TableRow key={p.id}>
                    <TableCell>
                      {p.images[0] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={p.images[0].url} alt="" className="size-12 rounded border object-cover" />
                      ) : (
                        <div className="size-12 rounded border bg-muted" />
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="font-medium">{p.name}</div>
                      {p.nameBn ? <div className="text-xs text-muted-foreground">{p.nameBn}</div> : null}
                      <div className="text-xs text-muted-foreground">{p.variants.length}টি ভ্যারিয়েন্ট</div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{p.category.name}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      {p.salePrice ? (
                        <>
                          <div className="font-medium">{formatBDT(p.salePrice)}</div>
                          <div className="text-xs text-muted-foreground line-through">{formatBDT(p.basePrice)}</div>
                        </>
                      ) : (
                        formatBDT(p.basePrice)
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {low ? <Badge variant="destructive">{stock}</Badge> : stock}
                    </TableCell>
                    <TableCell>
                      {canEdit ? (
                        <ProductFlagSwitch id={p.id} flag="isActive" value={p.isActive} label="স্টোরে চালু" />
                      ) : p.isActive ? (
                        "হ্যাঁ"
                      ) : (
                        "না"
                      )}
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      {canEdit ? (
                        <ProductFlagSwitch id={p.id} flag="isFeatured" value={p.isFeatured} label="ফিচার্ড" />
                      ) : p.isFeatured ? (
                        "হ্যাঁ"
                      ) : (
                        "না"
                      )}
                    </TableCell>
                    <TableCell>
                      {canEdit ? (
                        <div className="flex justify-end">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label="এডিট"
                            nativeButton={false}
                            render={<Link href={`/admin/products/${p.id}`} />}
                          >
                            <Pencil />
                          </Button>
                          <ConfirmDelete
                            title={`"${p.name}" মুছবেন?`}
                            description="অর্ডার থাকলে পণ্যটি মুছে না দিয়ে নিষ্ক্রিয় করা হবে।"
                            action={deleteProduct.bind(null, p.id)}
                          />
                        </div>
                      ) : null}
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      <Pager
        page={page}
        total={total}
        pageSize={PAGE_SIZE}
        searchParams={Object.fromEntries(Object.entries({ q, category, status }).filter(([, v]) => v))}
      />
    </>
  );
}
