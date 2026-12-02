import Link from "next/link";
import { Button } from "@/components/ui/button";

// আগের/পরের পেজ — বর্তমান ফিল্টার ঠিক রেখে
export function Pager({
  page,
  total,
  pageSize,
  searchParams,
}: {
  page: number;
  total: number;
  pageSize: number;
  searchParams: Record<string, string>;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const href = (p: number) => "?" + new URLSearchParams({ ...searchParams, page: String(p) }).toString();

  return (
    <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
      <span>
        মোট {total}টি · পেজ {page}/{pages}
      </span>
      <div className="flex gap-2">
        {page > 1 ? (
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href={href(page - 1)} />}>
            আগের
          </Button>
        ) : null}
        {page < pages ? (
          <Button variant="outline" size="sm" nativeButton={false} render={<Link href={href(page + 1)} />}>
            পরের
          </Button>
        ) : null}
      </div>
    </div>
  );
}
