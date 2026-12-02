import type { Metadata } from "next";
import { Suspense } from "react";
import { prisma } from "@/lib/prisma";
import { requirePermission } from "@/lib/dal";
import { deleteCategory } from "@/actions/admin/categories";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PageHeader } from "@/components/admin/page-header";
import { CategoryDialog } from "@/components/admin/category-dialog";
import { ConfirmDelete } from "@/components/admin/confirm-delete";

export const metadata: Metadata = { title: "ক্যাটাগরি" };

export default function CategoriesPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96 w-full" />}>
      <Categories />
    </Suspense>
  );
}

type Row = Awaited<ReturnType<typeof loadCategories>>[number];

async function loadCategories() {
  return prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
    include: { _count: { select: { products: true } } },
  });
}

// প্যারেন্টের নিচে সাব-ক্যাটাগরি সাজানো (গভীরতা সহ)
function flattenTree(rows: Row[]) {
  const byParent = new Map<string | null, Row[]>();
  for (const r of rows) byParent.set(r.parentId, [...(byParent.get(r.parentId) ?? []), r]);
  const out: (Row & { depth: number })[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const r of byParent.get(parentId) ?? []) {
      out.push({ ...r, depth });
      walk(r.id, depth + 1);
    }
  };
  walk(null, 0);
  return out;
}

async function Categories() {
  await requirePermission("products:edit");
  const tree = flattenTree(await loadCategories());
  const parents = tree.map((c) => ({ id: c.id, label: `${"— ".repeat(c.depth)}${c.name}` }));

  return (
    <>
      <PageHeader
        title="ক্যাটাগরি"
        description="পণ্যের ক্যাটাগরি ও সাব-ক্যাটাগরি"
        actions={<CategoryDialog parents={parents} />}
      />
      <div className="rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>নাম</TableHead>
              <TableHead>স্লাগ</TableHead>
              <TableHead className="text-right">পণ্য</TableHead>
              <TableHead>অবস্থা</TableHead>
              <TableHead className="w-24" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {tree.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-muted-foreground">
                  এখনো কোনো ক্যাটাগরি নেই
                </TableCell>
              </TableRow>
            ) : (
              tree.map((c) => (
                <TableRow key={c.id}>
                  <TableCell style={{ paddingLeft: `${0.5 + c.depth * 1.5}rem` }}>
                    <div className="font-medium">{c.name}</div>
                    {c.nameBn ? <div className="text-xs text-muted-foreground">{c.nameBn}</div> : null}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{c.slug}</TableCell>
                  <TableCell className="text-right">{c._count.products}</TableCell>
                  <TableCell>
                    {c.isActive ? <Badge variant="secondary">চালু</Badge> : <Badge variant="outline">লুকানো</Badge>}
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end">
                      <CategoryDialog
                        parents={parents}
                        category={{
                          id: c.id,
                          name: c.name,
                          nameBn: c.nameBn ?? "",
                          slug: c.slug,
                          parentId: c.parentId ?? "",
                          sortOrder: c.sortOrder,
                          isActive: c.isActive,
                        }}
                      />
                      <ConfirmDelete title={`"${c.name}" মুছবেন?`} action={deleteCategory.bind(null, c.id)} />
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </>
  );
}
